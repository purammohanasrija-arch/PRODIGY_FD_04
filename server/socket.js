const { v4: uuidv4 } = require('uuid');
const db = require('./db');
const { socketAuthMiddleware } = require('./auth');

// userId -> Set of socket ids (supports multiple devices/tabs)
const onlineUsers = new Map();
// userId -> { roomId, timeout } for typing indicators cleanup
const typingTimers = new Map();

function getRoomIds(userId) {
  return db.prepare('SELECT room_id FROM room_members WHERE user_id = ?').all(userId).map(r => r.room_id);
}

function setUserStatus(userId, status, io) {
  db.prepare('UPDATE users SET status = ?, last_seen = ? WHERE id = ?').run(status, Date.now(), userId);
  // Notify everyone sharing a room with this user
  const roomIds = getRoomIds(userId);
  for (const roomId of roomIds) {
    io.to(`room:${roomId}`).emit('presence:update', { userId, status, lastSeen: Date.now() });
  }
}

function createNotification(io, { userId, type, title, body, roomId, messageId }) {
  const id = uuidv4();
  const now = Date.now();
  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, body, room_id, message_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, userId, type, title, body, roomId || null, messageId || null, now);

  const notification = { id, user_id: userId, type, title, body, room_id: roomId, message_id: messageId, read: 0, created_at: now };

  // Push to all of that user's connected sockets
  const sockets = onlineUsers.get(userId);
  if (sockets) {
    for (const sid of sockets) {
      io.to(sid).emit('notification:new', notification);
    }
  }
  return notification;
}

// Called from the REST layer (routes/rooms.js) when someone is added to a
// group, so the change takes effect live: the new member's existing
// connections join the room channel immediately (no reconnect needed),
// everyone already in the room gets a system message, and the new member's
// own clients are told to add the room to their sidebar.
function notifyMemberAdded(io, { roomId, room, addedUser, addedBy }) {
  const addedSockets = onlineUsers.get(addedUser.id);
  if (addedSockets) {
    for (const sid of addedSockets) {
      io.sockets.sockets.get(sid)?.join(`room:${roomId}`);
    }
  }

  const adder = db.prepare('SELECT username FROM users WHERE id = ?').get(addedBy);
  const systemId = uuidv4();
  const now = Date.now();
  const systemContent = `${adder?.username || 'Someone'} added ${addedUser.username} to the group`;
  db.prepare(`
    INSERT INTO messages (id, room_id, sender_id, content, message_type, created_at)
    VALUES (?, ?, ?, ?, 'system', ?)
  `).run(systemId, roomId, addedBy, systemContent, now);

  const systemMessage = {
    id: systemId, room_id: roomId, sender_id: addedBy, content: systemContent,
    message_type: 'system', created_at: now, reactions: [],
  };
  io.to(`room:${roomId}`).emit('message:new', systemMessage);
  io.to(`room:${roomId}`).emit('room:members-changed', { roomId });

  // Tell the new member's clients they now have this room so the sidebar
  // updates without a manual refresh.
  io.to(`user:${addedUser.id}`).emit('room:added', { room: { ...room, displayName: room.name } });

  createNotification(io, {
    userId: addedUser.id, type: 'invite',
    title: `Added to ${room.name}`,
    body: `${adder?.username || 'Someone'} added you to ${room.name}`,
    roomId,
  });
}

function notifyMemberRemoved(io, { roomId, removedUserId }) {
  const removedSockets = onlineUsers.get(removedUserId);
  if (removedSockets) {
    for (const sid of removedSockets) {
      io.sockets.sockets.get(sid)?.leave(`room:${roomId}`);
    }
  }
  io.to(`room:${roomId}`).emit('room:members-changed', { roomId });
  io.to(`user:${removedUserId}`).emit('room:removed', { roomId });
}

function initSocket(io) {
  io.use(socketAuthMiddleware);

  io.on('connection', (socket) => {
    const userId = socket.user.id;
    const username = socket.user.username;

    // Track connection
    if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
    onlineUsers.get(userId).add(socket.id);

    // Join all rooms the user belongs to
    const roomIds = getRoomIds(userId);
    for (const roomId of roomIds) {
      socket.join(`room:${roomId}`);
    }
    socket.join(`user:${userId}`); // personal channel for notifications/DM invites

    // Mark online if first connection for this user
    if (onlineUsers.get(userId).size === 1) {
      setUserStatus(userId, 'online', io);
    }

    // Send current online users for the user's rooms
    const presenceData = {};
    for (const roomId of roomIds) {
      const members = db.prepare(`
        SELECT u.id, u.status, u.last_seen FROM room_members rm JOIN users u ON u.id = rm.user_id WHERE rm.room_id = ?
      `).all(roomId);
      presenceData[roomId] = members.map(m => ({ userId: m.id, status: onlineUsers.has(m.id) ? 'online' : m.status, lastSeen: m.last_seen }));
    }
    socket.emit('presence:bulk', presenceData);

    // --- Send a message ---
    socket.on('message:send', (data, ack) => {
      try {
        const { roomId, content, messageType, attachment, replyToId, tempId } = data;

        const isMember = db.prepare('SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?').get(roomId, userId);
        if (!isMember) return ack && ack({ error: 'Not a member of this room' });

        if (!content && !attachment) return ack && ack({ error: 'Empty message' });

        const id = uuidv4();
        const now = Date.now();
        const type = messageType || (attachment ? attachment.type : 'text');

        db.prepare(`
          INSERT INTO messages (id, room_id, sender_id, content, message_type, attachment_url, attachment_name, attachment_size, attachment_mime, reply_to_id, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          id, roomId, userId, content || null, type,
          attachment ? attachment.url : null,
          attachment ? attachment.name : null,
          attachment ? attachment.size : null,
          attachment ? attachment.mime : null,
          replyToId || null, now
        );

        const user = db.prepare('SELECT username, avatar_url FROM users WHERE id = ?').get(userId);
        const message = {
          id, room_id: roomId, sender_id: userId, sender_username: user.username, sender_avatar: user.avatar_url,
          content: content || null, message_type: type,
          attachment_url: attachment?.url || null, attachment_name: attachment?.name || null,
          attachment_size: attachment?.size || null, attachment_mime: attachment?.mime || null,
          reply_to_id: replyToId || null, created_at: now, reactions: []
        };

        // Broadcast to room
        io.to(`room:${roomId}`).emit('message:new', message);

        // Create notifications for offline/other members + @mentions
        const members = db.prepare('SELECT user_id FROM room_members WHERE room_id = ? AND user_id != ?').all(roomId, userId);
        const room = db.prepare('SELECT name, type FROM rooms WHERE id = ?').get(roomId);
        const mentioned = content ? (content.match(/@(\w+)/g) || []).map(m => m.slice(1).toLowerCase()) : [];

        for (const member of members) {
          const memberUser = db.prepare('SELECT username FROM users WHERE id = ?').get(member.user_id);
          const isMentioned = mentioned.includes((memberUser.username || '').toLowerCase());
          const isOnline = onlineUsers.has(member.user_id);

          if (isMentioned) {
            createNotification(io, {
              userId: member.user_id, type: 'mention',
              title: `${user.username} mentioned you`,
              body: content?.slice(0, 100), roomId, messageId: id
            });
          } else if (!isOnline || room.type === 'dm') {
            createNotification(io, {
              userId: member.user_id, type: 'message',
              title: room.type === 'dm' ? user.username : `${user.username} in ${room.name}`,
              body: content ? content.slice(0, 100) : `Sent ${type === 'image' ? 'an image' : 'a file'}`,
              roomId, messageId: id
            });
          }
        }

        ack && ack({ ok: true, message, tempId });
      } catch (err) {
        console.error('message:send error', err);
        ack && ack({ error: 'Failed to send message' });
      }
    });

    // --- Edit message ---
    socket.on('message:edit', (data, ack) => {
      try {
        const { messageId, content } = data;
        const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId);
        if (!msg) return ack && ack({ error: 'Message not found' });
        if (msg.sender_id !== userId) return ack && ack({ error: 'Not authorized' });

        const now = Date.now();
        db.prepare('UPDATE messages SET content = ?, edited_at = ? WHERE id = ?').run(content, now, messageId);
        io.to(`room:${msg.room_id}`).emit('message:edited', { id: messageId, content, edited_at: now });
        ack && ack({ ok: true });
      } catch (err) {
        ack && ack({ error: 'Failed to edit message' });
      }
    });

    // --- Delete message ---
    socket.on('message:delete', (data, ack) => {
      try {
        const { messageId } = data;
        const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId);
        if (!msg) return ack && ack({ error: 'Message not found' });
        const member = db.prepare('SELECT role FROM room_members WHERE room_id = ? AND user_id = ?').get(msg.room_id, userId);
        if (msg.sender_id !== userId && !['owner', 'admin'].includes(member?.role)) {
          return ack && ack({ error: 'Not authorized' });
        }

        db.prepare('UPDATE messages SET deleted = 1, content = NULL WHERE id = ?').run(messageId);
        io.to(`room:${msg.room_id}`).emit('message:deleted', { id: messageId, room_id: msg.room_id });
        ack && ack({ ok: true });
      } catch (err) {
        ack && ack({ error: 'Failed to delete message' });
      }
    });

    // --- Reactions ---
    socket.on('message:react', (data, ack) => {
      try {
        const { messageId, emoji } = data;
        const msg = db.prepare('SELECT room_id FROM messages WHERE id = ?').get(messageId);
        if (!msg) return ack && ack({ error: 'Message not found' });

        const existing = db.prepare('SELECT id FROM message_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?')
          .get(messageId, userId, emoji);

        if (existing) {
          db.prepare('DELETE FROM message_reactions WHERE id = ?').run(existing.id);
        } else {
          db.prepare('INSERT INTO message_reactions (id, message_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?, ?)')
            .run(uuidv4(), messageId, userId, emoji, Date.now());
        }

        const reactions = db.prepare(`
          SELECT emoji, COUNT(*) as count, GROUP_CONCAT(user_id) as userIds
          FROM message_reactions WHERE message_id = ? GROUP BY emoji
        `).all(messageId).map(r => ({ ...r, userIds: r.userIds.split(',') }));

        io.to(`room:${msg.room_id}`).emit('message:reaction', { messageId, reactions });
        ack && ack({ ok: true, reactions });
      } catch (err) {
        ack && ack({ error: 'Failed to react' });
      }
    });

    // --- Typing indicators ---
    socket.on('typing:start', ({ roomId }) => {
      const key = `${userId}:${roomId}`;
      socket.to(`room:${roomId}`).emit('typing:update', { roomId, userId, username, isTyping: true });

      if (typingTimers.has(key)) clearTimeout(typingTimers.get(key));
      const timeout = setTimeout(() => {
        socket.to(`room:${roomId}`).emit('typing:update', { roomId, userId, username, isTyping: false });
        typingTimers.delete(key);
      }, 4000);
      typingTimers.set(key, timeout);
    });

    socket.on('typing:stop', ({ roomId }) => {
      const key = `${userId}:${roomId}`;
      if (typingTimers.has(key)) {
        clearTimeout(typingTimers.get(key));
        typingTimers.delete(key);
      }
      socket.to(`room:${roomId}`).emit('typing:update', { roomId, userId, username, isTyping: false });
    });

    // --- Join a newly created/joined room dynamically ---
    socket.on('room:join', ({ roomId }) => {
      const isMember = db.prepare('SELECT 1 FROM room_members WHERE room_id = ? AND user_id = ?').get(roomId, userId);
      if (isMember) socket.join(`room:${roomId}`);
    });

    socket.on('room:leave', ({ roomId }) => {
      socket.leave(`room:${roomId}`);
    });

    // --- Manual presence (away/busy etc) ---
    socket.on('presence:set', ({ status }) => {
      if (!['online', 'away', 'busy', 'offline'].includes(status)) return;
      setUserStatus(userId, status, io);
    });

    // --- Read receipts broadcast ---
    socket.on('message:read', ({ roomId, messageId }) => {
      db.prepare('UPDATE room_members SET last_read_message_id = ? WHERE room_id = ? AND user_id = ?')
        .run(messageId, roomId, userId);
      socket.to(`room:${roomId}`).emit('message:read-receipt', { roomId, userId, messageId });
    });

    // --- Disconnect handling ---
    socket.on('disconnect', () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
          setUserStatus(userId, 'offline', io);
        }
      }
    });
  });
}

module.exports = { initSocket, onlineUsers, notifyMemberAdded, notifyMemberRemoved };
