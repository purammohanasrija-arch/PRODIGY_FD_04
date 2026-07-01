# Wire — Real-Time Chat Application

A full-stack real-time chat application built with WebSockets (Socket.IO), React, and Express. Supports user accounts, group rooms, private 1:1 conversations, persistent chat history, live presence, typing indicators, push-style notifications, emoji reactions, and multimedia file sharing.

## Features

**Accounts & Identity**
- Register/login with username + email + password (bcrypt-hashed, JWT sessions)
- Per-user status (online / away / busy / offline) and a free-text status message
- Deterministic colored initials avatars (no external image dependency)

**Conversations**
- Group rooms — public (discoverable/joinable) or private (invite-only)
- Direct messages (1:1), created/found automatically per user pair
- A default "General" room every new user is auto-joined to

**Real-time messaging (Socket.IO)**
- Instant delivery, optimistic send with rollback on failure
- Typing indicators (per-room, multi-user, auto-expiring)
- Edit and delete your own messages (admins/owners can delete in rooms they moderate)
- Emoji reactions with live aggregate counts
- Live presence indicators broadcast to everyone sharing a room with you
- Read receipts / unread counters per conversation

**Notifications**
- In-app notification center (mentions, DMs, unread badge)
- Browser desktop notifications when the tab isn't focused
- @mention detection that notifies the mentioned user specifically

**Multimedia**
- Drag-free file picker attaches images, documents, audio, video, archives (25MB cap)
- Inline image previews; other file types show as a download card with name/size

**Persistence**
- All messages, reactions, rooms, memberships, and notifications are stored server-side (SQLite) and reloaded on login — nothing lives only in memory.

## Architecture

```
chat-app/
├── server/      Express + Socket.IO API (Node 22, node:sqlite, JWT auth)
└── client/      React 19 + Vite + Tailwind CSS frontend
```

The server exposes a REST API for everything that benefits from request/response semantics (auth, room/message history with pagination, file upload, notification lists) and a Socket.IO namespace for everything that's inherently a live event (sending a message, typing, reactions, presence, edits/deletes). The client keeps both in sync: REST loads initial state, sockets keep it current.

### Server
- `index.js` — app bootstrap, mounts REST routes and the Socket.IO server
- `db.js` — schema + a tiny wrapper around Node's built-in `node:sqlite` (no native build step required)
- `auth.js` — JWT issuing/verification, Express + Socket.IO auth middleware
- `socket.js` — every real-time event handler (message send/edit/delete/react, typing, presence, room join/leave)
- `routes/` — `auth`, `rooms`, `notifications`, `upload` REST endpoints

### Client
- `context/AuthContext.jsx` — session state, login/register/logout
- `context/SocketContext.jsx` — one Socket.IO connection per session; listener registry that survives reconnects
- `components/` — Sidebar, ChatWindow, MessageBubble, Composer, modals, presence dot, avatar
- `pages/` — AuthPage, ChatLayout (the orchestrator)

## Setup

### Requirements
- Node.js **22.5+** (the server uses the built-in `node:sqlite` module — no native compilation, no separate database install)

### 1. Server

```bash
cd server
cp .env.example .env   # edit JWT_SECRET for anything beyond local dev
npm install
npm start               # or: npm run dev (nodemon)
```

Runs on `http://localhost:4000` by default. The SQLite file (`chat.db`) and any uploaded files (`uploads/`) are created automatically on first run.

### 2. Client

```bash
cd client
npm install
npm run dev
```

Runs on `http://localhost:5173`. It talks to the server at the URL in `client/.env` (`VITE_API_URL`, defaults to `http://localhost:4000`).

### 3. Try it
Open two browser windows (or one normal + one incognito) at `http://localhost:5173`, register two different accounts, and message between them — you'll see real-time delivery, typing indicators, and presence updates live.

## Notes on fonts/avatars
The UI intentionally avoids hard dependencies on third-party CDNs (Google Fonts, avatar-generation APIs) for both reliability and so it runs the same in network-restricted environments — it falls back to refined system font stacks and computes avatar colors locally. If you want custom fonts, add a `@font-face`/import to `client/src/index.css` and reference it in `client/tailwind.config.js`.

## Extending it
A few natural next steps if you want to keep building:
- Swap SQLite for Postgres/MySQL for multi-instance deployments (the `db.js` wrapper's `.prepare/.get/.all/.run` shape makes this a fairly mechanical swap)
- Add Redis as a Socket.IO adapter if you need to run more than one server process
- Add message search, threads/replies, or voice/video calling
- Add rate limiting on the REST routes and the `message:send` socket event before exposing this publicly
