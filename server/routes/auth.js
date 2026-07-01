const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { generateToken, authMiddleware } = require('../auth');

const router = express.Router();

// Register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ error: 'username, email, and password are required' });
    }
    if (username.length < 3 || username.length > 20) {
      return res.status(400).json({ error: 'Username must be 3-20 characters' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      return res.status(400).json({ error: 'Username can only contain letters, numbers, and underscores' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
    if (existing) {
      return res.status(409).json({ error: 'Username or email already taken' });
    }

    const id = uuidv4();
    const passwordHash = await bcrypt.hash(password, 10);
    const now = Date.now();

    db.prepare(`
      INSERT INTO users (id, username, email, password_hash, avatar_url, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'offline', ?)
    `).run(id, username, email, passwordHash, null, now);

    // Add user to default public room
    let general = db.prepare("SELECT id FROM rooms WHERE name = 'General' AND type = 'group'").get();
    if (!general) {
      const generalId = uuidv4();
      db.prepare(`INSERT INTO rooms (id, name, description, type, created_by, is_private, created_at) VALUES (?, 'General', 'Welcome to the General chat room', 'group', ?, 0, ?)`)
        .run(generalId, id, now);
      general = { id: generalId };
    }
    db.prepare('INSERT INTO room_members (room_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)')
      .run(general.id, id, 'member', now);

    const user = { id, username, email };
    const token = generateToken(user);

    res.status(201).json({
      token,
      user: { id, username, email, avatar_url: null }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'username and password are required' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ? OR email = ?').get(username, username);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = generateToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar_url: user.avatar_url,
        status_message: user.status_message
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get current user profile
router.get('/me', authMiddleware, (req, res) => {
  const user = db.prepare('SELECT id, username, email, avatar_url, status, status_message, created_at FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

// Update profile
router.patch('/me', authMiddleware, (req, res) => {
  const { status_message, avatar_url } = req.body;
  const updates = [];
  const params = [];
  if (status_message !== undefined) { updates.push('status_message = ?'); params.push(status_message); }
  if (avatar_url !== undefined) { updates.push('avatar_url = ?'); params.push(avatar_url); }
  if (updates.length === 0) return res.status(400).json({ error: 'Nothing to update' });
  params.push(req.user.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  const user = db.prepare('SELECT id, username, email, avatar_url, status, status_message FROM users WHERE id = ?').get(req.user.id);
  res.json({ user });
});

// Search users (for starting DMs / adding friends)
router.get('/search', authMiddleware, (req, res) => {
  const q = (req.query.q || '').trim();
  if (q.length < 1) return res.json({ users: [] });
  const users = db.prepare(`
    SELECT id, username, avatar_url, status, status_message FROM users
    WHERE username LIKE ? AND id != ? LIMIT 20
  `).all(`%${q}%`, req.user.id);
  res.json({ users });
});

module.exports = router;
