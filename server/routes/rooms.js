const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { authMiddleware } = require('../auth');
const { notifyMemberAdded, notifyMemberRemoved } = require('../socket');

const router = express.Router();
router.use(authMiddleware);

// List rooms/DMs the user belongs to, with last message + unread count
router.get('/', (req, res) => {
  const userId = req.user.id;

  const rooms = db.prepare(`
    SELECT r.id, r.name, r.description, r.type, r.is_private, r.created_at, rm.role, rm.muted, rm.last_read_message_id
    FROM rooms r
    JOIN room_members rm ON rm.room_id = r.id
    WHERE rm.user_id = ?
    ORDER BY r.created_at DESC
  `).all(userId);

  const result = rooms.map(room => {
    const lastMsg = db.prepare(`
      SELECT m.id, m.content, m.message_type, m.sender_id, m.created_at, u.username as sender_username
      FROM messages m JOIN users u ON u.id = m.sender_id
      WHERE m.room_id = ? AND m.deleted = 0
      ORDER BY m.created_at DESC LIMIT 1
    `).get(room.id);

    let unreadCount = 0;
    if (lastMsg) {
      const lastRead = room.last_read_message_id
        ? db.prepare('SELECT created_at FROM messages WHERE id = ?').get(room.last_read_message_id)
        : null;
      const since = lastRead ? lastRead.created_at : 0;
      unreadCount = db.prepare(`
        SELECT COUNT(*) as c FROM messages WHERE room_id = ? AND created_at > ? AND sender_id != ? AND deleted = 0
      `).get(room.id, since, userId).c;
    }

    let displayName = room.name;
    let otherUser = null;
    if (room.type === 'dm') {
      otherUser = db.prepare(`
        SELECT u.id, u.username, u.avatar_url, u.status, u.status_message FROM users u
        JOIN room_members rm ON rm.user_id = u.id
        WHERE rm.room_id = ? AND u.id != ?
      `).get(room.id, userId);
      displayName = otherUser ? otherUser.username : room.name;
    }

    return {
      ...room,
      displayName,
      otherUser,
      lastMessage: lastMsg || null,
      unreadCount
    };
  });

  res.json({ rooms: result });
});

// Create a group room
router.post('/', (req, res) => {
  const { name, description, is_private, memberIds } = req.body;
  if (!name || name.trim().length === 0) return res.status(400).json({ error: 'Room name is required' });

  const id = uuidv4();
  const now = Date.now();

  db.prepare(`INSERT INTO rooms (id, name, description, type, created_by, is_private, created_at) VALUES (?, ?, ?, 'group', ?, ?, ?)`)
    .run(id, name.trim(), description || '', req.user.id, is_private ? 1 : 0, now);

  db.prepare('INSERT INTO room_members (room_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)')
    .run(id, req.user.id, 'owner', now);

  if (Array.isArray(memberIds)) {
    for (const uid of memberIds) {
      if (uid === req.user.id) continue;
      const exists = db.prepare('SELECT 1 FROM users WHERE id = ?').get(uid);
      if (exists) {
        db.prepare('INSERT OR IGNORE INTO room_members (room_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)')
          .run(id, uid, 'member', now);
      }
    }
  }

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);
  res.status(201).json({ room });
});

// Get or create a DM with another user
router.post('/dm/:userId', (req, res) => {
  const otherId = req.params.userId;
  if (otherId === req.user.id) return res.status(400).json({ error: 'Cannot DM yourself' });

  const otherUser = db.prepare('SELECT id, username, avatar_url, status, status_message FROM users WHERE id = ?').get(otherId);
  if (!otherUser) return res.status(404).json({ error: 'User not found' });

  // Check for existing DM
  const existing = db.prepare(`
    SELECT r.id FROM rooms r
    JOIN room_members rm1 ON rm1.room_id = r.id AND rm1.user_id = ?
    JOIN room_members rm2 ON rm2.room_id = r.id AND rm2.user_id = ?
    WHERE r.type = 'dm'
  `).get(req.user.id, otherId);

  if (existing) {
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(existing.id);
    return res.json({ room: { ...room, otherUser } });
  }

  const id = uuidv4();
  const now = Date.now();
  db.prepare(`INSERT INTO rooms (id, name, type, created_by, is_private, created_at) VALUES (?, 'Direct Message', 'dm', ?, 1, ?)`)
    .run(id, req.user.id, now);
  db.prepare('INSERT INTO room_members (room_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)').run(id, req.user.id, 'member', now);
  db.prepare('INSERT INTO room_members (room_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)').run(id, otherId, 'member', now);

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id);
  res.status(201).json({ room: { ...room, otherUser } });
});

// Browse public group rooms (to join)
router.get('/discover', (req, res) => {
  const rooms = db.prepare(`
    SELECT r.id, r.name, r.description, r.created_at,
      (SELECT COUNT(*) FROM room_members WHERE room_id = r.id) as memberCount,
      EXISTS(SELECT 1 FROM room_members WHERE room_id = r.id AND user_id = ?) as isMember
    FROM rooms r
    WHERE r.type = 'group' AND r.is_private = 0
    ORDER BY r.created_at DESC
  `).all(req.user.id);
  res.json({ rooms });
});

// Join a public room
router.post('/:roomId/join', (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.roomId);
  if (!room) return res.status(404).json({ error: 'Room not found' });
  if (room.type !== 'group' || room.is_private) return res.status(403).json({ error: 'Cannot join this room' });

  db.prepare('INSERT OR IGNORE INTO room_members (room_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)')
    .run(room.id, req.user.id, 'member', Date.now());

  res.json({ room });
});

// Leave a room
router.post('/:roomId/leave', (req, res) => {
  db.prepare('DELETE FROM room_members WHERE room_id = ? AND user_id = ?').run(req.params.roomId, req.user.id);
  res.json({ ok: true });
});

// Get room members
router.get('/:roomId/members', (req, res) => {
  const isMember = db.prepare('SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?').get(req.params.roomId, req.user.id);
  if (!isMember) return res.status(403).json({ error: 'Not a member of this room' });

  const members = db.prepare(`
    SELECT u.id, u.username, u.avatar_url, u.status, u.status_message, rm.role, rm.joined_at
    FROM room_members rm JOIN users u ON u.id = rm.user_id
    WHERE rm.room_id = ? ORDER BY rm.role, u.username
  `).all(req.params.roomId);
  res.json({ members });
});

// Add a member to an existing group room
router.post('/:roomId/members', (req, res) => {
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId is required' });

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.roomId);
  if (!room) return res.status(404).json({ error: 'Room not found' });
  if (room.type !== 'group') return res.status(400).json({ error: 'Can only add members to group rooms' });

  const requester = db.prepare('SELECT role FROM room_members WHERE room_id = ? AND user_id = ?').get(req.params.roomId, req.user.id);
  if (!requester) return res.status(403).json({ error: 'Not a member of this room' });

  const userToAdd = db.prepare('SELECT id, username, avatar_url, status, status_message FROM users WHERE id = ?').get(userId);
  if (!userToAdd) return res.status(404).json({ error: 'User not found' });

  const alreadyMember = db.prepare('SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?').get(req.params.roomId, userId);
  if (alreadyMember) return res.status(409).json({ error: `${userToAdd.username} is already in this room` });

  db.prepare('INSERT INTO room_members (room_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)')
    .run(req.params.roomId, userId, 'member', Date.now());

  // Let the rest of the app (socket layer) know a member joined, so it can
  // push the room into the new member's live session and announce it.
  const io = req.app.get('io');
  if (io) notifyMemberAdded(io, { roomId: req.params.roomId, room, addedUser: userToAdd, addedBy: req.user.id });

  res.status(201).json({ ok: true, user: userToAdd });
});

// Remove a member from a group room (self-leave covered by /leave; this is for owners/admins removing others)
router.delete('/:roomId/members/:userId', (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.roomId);
  if (!room) return res.status(404).json({ error: 'Room not found' });

  const requester = db.prepare('SELECT role FROM room_members WHERE room_id = ? AND user_id = ?').get(req.params.roomId, req.user.id);
  if (!requester || !['owner', 'admin'].includes(requester.role)) {
    return res.status(403).json({ error: 'Only the owner or an admin can remove members' });
  }

  db.prepare('DELETE FROM room_members WHERE room_id = ? AND user_id = ?').run(req.params.roomId, req.params.userId);
  const io = req.app.get('io');
  if (io) notifyMemberRemoved(io, { roomId: req.params.roomId, removedUserId: req.params.userId });
  res.json({ ok: true });
});

// Get message history for a room (paginated)
router.get('/:roomId/messages', (req, res) => {
  const isMember = db.prepare('SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?').get(req.params.roomId, req.user.id);
  if (!isMember) return res.status(403).json({ error: 'Not a member of this room' });

  const limit = Math.min(parseInt(req.query.limit) || 50, 100);
  const before = req.query.before ? parseInt(req.query.before) : Date.now() + 1;

  const messages = db.prepare(`
    SELECT m.*, u.username as sender_username, u.avatar_url as sender_avatar
    FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.room_id = ? AND m.created_at < ?
    ORDER BY m.created_at DESC LIMIT ?
  `).all(req.params.roomId, before, limit);

  // Attach reactions
  for (const msg of messages) {
    msg.reactions = db.prepare(`
      SELECT emoji, COUNT(*) as count, GROUP_CONCAT(user_id) as userIds
      FROM message_reactions WHERE message_id = ? GROUP BY emoji
    `).all(msg.id).map(r => ({ ...r, userIds: r.userIds.split(',') }));
  }

  res.json({ messages: messages.reverse(), hasMore: messages.length === limit });
});

// Mark room as read
router.post('/:roomId/read', (req, res) => {
  const { messageId } = req.body;
  db.prepare('UPDATE room_members SET last_read_message_id = ? WHERE room_id = ? AND user_id = ?')
    .run(messageId, req.params.roomId, req.user.id);
  res.json({ ok: true });
});

module.exports = router;
