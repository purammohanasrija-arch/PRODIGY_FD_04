import { useEffect, useRef, useState, useCallback } from 'react';
import { formatDistanceToNowStrict } from 'date-fns';
import Avatar from './Avatar';
import MessageBubble from './MessageBubble';
import Composer from './Composer';
import TypingIndicator from './TypingIndicator';
import { roomsApi } from '../api/client';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';

export default function ChatWindow({ room, onOpenMembers }) {
  const { user } = useAuth();
  const { emit, on, presence } = useSocket();
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [typingUsers, setTypingUsers] = useState({}); // userId -> username
  const scrollRef = useRef(null);
  const bottomRef = useRef(null);
  const isNearBottomRef = useRef(true);

  // Load message history when room changes
  useEffect(() => {
    if (!room) return;
    setLoading(true);
    setMessages([]);
    setTypingUsers({});
    emit('room:join', { roomId: room.id });

    roomsApi.messages(room.id).then(({ messages, hasMore }) => {
      setMessages(messages);
      setHasMore(hasMore);
      setLoading(false);
      requestAnimationFrame(() => bottomRef.current?.scrollIntoView());
    });
  }, [room?.id, emit]);

  // Real-time event subscriptions
  useEffect(() => {
    if (!room) return;

    const offNew = on('message:new', (msg) => {
      if (msg.room_id !== room.id) return;
      setMessages(prev => {
        // Replace optimistic placeholder (same sender, matching tempId via pending flag) or avoid duplicate by id
        const tempIdx = prev.findIndex(m => m.pending && m.sender_id === msg.sender_id && m.content === msg.content && m.message_type === msg.message_type);
        if (tempIdx !== -1) {
          const next = [...prev];
          next[tempIdx] = msg;
          return next;
        }
        if (prev.some(m => m.id === msg.id)) return prev; // already present, avoid duplicate
        return [...prev, msg];
      });
      if (msg.sender_id !== user.id) {
        roomsApi.markRead(room.id, msg.id).catch(() => {});
      }
      if (isNearBottomRef.current) {
        requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }));
      }
    });

    const offEdited = on('message:edited', ({ id, content, edited_at }) => {
      setMessages(prev => prev.map(m => m.id === id ? { ...m, content, edited_at } : m));
    });

    const offDeleted = on('message:deleted', ({ id, room_id }) => {
      if (room_id !== room.id) return;
      setMessages(prev => prev.map(m => m.id === id ? { ...m, deleted: true } : m));
    });

    const offReaction = on('message:reaction', ({ messageId, reactions }) => {
      setMessages(prev => prev.map(m => m.id === messageId ? { ...m, reactions } : m));
    });

    const offTyping = on('typing:update', ({ roomId, userId, username, isTyping }) => {
      if (roomId !== room.id || userId === user.id) return;
      setTypingUsers(prev => {
        const next = { ...prev };
        if (isTyping) next[userId] = username; else delete next[userId];
        return next;
      });
    });

    return () => { offNew(); offEdited(); offDeleted(); offReaction(); offTyping(); };
  }, [room?.id, on, user.id]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 150;
  }

  const sendMessage = useCallback((payload) => {
    const tempId = `temp-${Date.now()}`;
    const optimistic = {
      id: tempId,
      room_id: room.id,
      sender_id: user.id,
      sender_username: user.username,
      sender_avatar: user.avatar_url,
      content: payload.content || null,
      message_type: payload.messageType,
      attachment_url: payload.attachment?.url || null,
      attachment_name: payload.attachment?.name || null,
      attachment_size: payload.attachment?.size || null,
      attachment_mime: payload.attachment?.mime || null,
      created_at: Date.now(),
      reactions: [],
      pending: true,
    };
    setMessages(prev => [...prev, optimistic]);
    requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }));

    emit('message:send', { roomId: room.id, ...payload, tempId }, (ack) => {
      if (!ack?.ok) {
        setMessages(prev => prev.map(m => m.id === tempId ? { ...m, failed: true, pending: false } : m));
      }
      // On success we intentionally do nothing here — the 'message:new' broadcast
      // (which the sender's own socket also receives) replaces the optimistic
      // placeholder. Handling it twice (here + there) caused duplicate entries.
    });
  }, [room?.id, emit, user]);

  const handleReact = useCallback((messageId, emoji) => {
    emit('message:react', { messageId, emoji });
  }, [emit]);

  const handleEdit = useCallback((messageId, content) => {
    emit('message:edit', { messageId, content });
  }, [emit]);

  const handleDelete = useCallback((messageId) => {
    if (window.confirm('Delete this message?')) {
      emit('message:delete', { messageId });
    }
  }, [emit]);

  const handleTypingStart = useCallback(() => emit('typing:start', { roomId: room.id }), [emit, room?.id]);
  const handleTypingStop = useCallback(() => emit('typing:stop', { roomId: room.id }), [emit, room?.id]);

  if (!room) {
    return (
      <div className="flex-1 flex items-center justify-center bg-paper">
        <div className="text-center">
          <p className="font-display text-2xl text-ink mb-2">Choose a conversation</p>
          <p className="text-inkmuted text-sm">Pick a room or person from the left to start chatting.</p>
        </div>
      </div>
    );
  }

  const otherStatus = room.type === 'dm' && room.otherUser
    ? (presence[room.otherUser.id]?.status || room.otherUser.status)
    : null;

  const headerSubtitle = room.type === 'dm'
    ? (otherStatus === 'online' ? 'Online now' : otherStatus === 'away' ? 'Away' : 'Offline')
    : room.description || `${room.memberCount || ''} members`;

  return (
    <div className="flex-1 flex flex-col h-full bg-paper">
      <div className="border-b border-rule px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar
            src={room.type === 'dm' ? room.otherUser?.avatar_url : null}
            name={room.displayName}
            status={room.type === 'dm' ? otherStatus : null}
            size="sm"
          />
          <div>
            <h2 className="font-medium text-ink text-sm">{room.displayName}</h2>
            <p className="text-xs text-inkmuted">{headerSubtitle}</p>
          </div>
        </div>
        {room.type === 'group' && (
          <button onClick={onOpenMembers} className="text-xs font-mono text-inkmuted hover:text-ink border border-rule rounded-full px-3 py-1.5">
            Members
          </button>
        )}
      </div>

      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto py-3">
        {loading ? (
          <div className="flex items-center justify-center h-full text-inkmuted text-sm font-mono">Loading messages…</div>
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-8">
            <p className="font-display text-xl text-ink mb-1">No messages yet</p>
            <p className="text-sm text-inkmuted">Send the first message to {room.displayName}.</p>
          </div>
        ) : (
          messages.map((msg, i) => {
            if (msg.message_type === 'system') {
              return (
                <div key={msg.id} className="flex justify-center px-4 py-2">
                  <span className="text-xs font-mono text-inkmuted bg-rule/40 rounded-full px-3 py-1">{msg.content}</span>
                </div>
              );
            }
            const prev = messages[i - 1];
            const showAvatar = !prev || prev.sender_id !== msg.sender_id || (msg.created_at - prev.created_at) > 5 * 60 * 1000;
            return (
              <MessageBubble
                key={msg.id}
                message={msg}
                isOwn={msg.sender_id === user.id}
                showAvatar={showAvatar}
                onReact={handleReact}
                onEdit={handleEdit}
                onDelete={handleDelete}
                currentUserId={user.id}
              />
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <TypingIndicator usernames={Object.values(typingUsers)} />

      <Composer
        onSend={sendMessage}
        onTypingStart={handleTypingStart}
        onTypingStop={handleTypingStop}
        roomName={room.displayName}
      />
    </div>
  );
}
