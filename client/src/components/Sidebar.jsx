import { useState } from 'react';
import { formatDistanceToNowStrict } from 'date-fns';
import Avatar from './Avatar';
import ProfileMenu from './ProfileMenu';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';

function timeAgo(ts) {
  if (!ts) return '';
  try {
    return formatDistanceToNowStrict(new Date(ts), { addSuffix: false })
      .replace('seconds', 's').replace('second', 's')
      .replace('minutes', 'm').replace('minute', 'm')
      .replace('hours', 'h').replace('hour', 'h')
      .replace('days', 'd').replace('day', 'd')
      .replace(/^(\d+)\s/, '$1');
  } catch {
    return '';
  }
}

export default function Sidebar({ rooms, activeRoomId, onSelectRoom, onOpenDiscover, onOpenNewDM, currentUser, unreadNotifications, onOpenNotifications }) {
  const { presence } = useSocket();
  const [filter, setFilter] = useState('');

  const filtered = rooms.filter(r => r.displayName.toLowerCase().includes(filter.toLowerCase()));

  return (
    <div className="w-80 flex-shrink-0 bg-paper border-r border-rule flex flex-col h-full">
      <div className="px-5 pt-5 pb-4 border-b border-rule">
        <div className="flex items-center justify-between mb-4">
          <h1 className="font-display text-2xl text-ink tracking-tight">Wire</h1>
          <button
            onClick={onOpenNotifications}
            className="relative w-9 h-9 rounded-full border border-rule hover:bg-ink/5 flex items-center justify-center transition-colors"
            title="Notifications"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
            {unreadNotifications > 0 && (
              <span className="absolute -top-1 -right-1 bg-signal text-paper text-[10px] font-mono w-4.5 h-4.5 min-w-[18px] min-h-[18px] rounded-full flex items-center justify-center">
                {unreadNotifications > 9 ? '9+' : unreadNotifications}
              </span>
            )}
          </button>
        </div>
        <input
          value={filter}
          onChange={e => setFilter(e.target.value)}
          placeholder="Find a conversation"
          className="w-full px-3 py-2 rounded-lg border border-rule bg-bubble text-sm placeholder:text-inkmuted/50 focus:outline-none focus:ring-2 focus:ring-signal/30"
        />
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {filtered.length === 0 && (
          <p className="text-center text-sm text-inkmuted px-4 py-8">No conversations match "{filter}"</p>
        )}
        {filtered.map(room => {
          const otherStatus = room.type === 'dm' && room.otherUser ? (presence[room.otherUser.id]?.status || room.otherUser.status) : null;
          const isActive = room.id === activeRoomId;
          return (
            <button
              key={room.id}
              onClick={() => onSelectRoom(room)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg mb-0.5 text-left transition-colors relative ${isActive ? 'bg-ink text-paper' : 'hover:bg-ink/5 text-ink'}`}
            >
              {/* live pulse rail tick */}
              <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-full ${isActive ? 'bg-signal' : 'bg-transparent'}`} />
              <Avatar
                src={room.type === 'dm' ? room.otherUser?.avatar_url : null}
                name={room.displayName}
                status={room.type === 'dm' ? otherStatus : null}
                size="sm"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className={`text-sm font-medium truncate ${isActive ? 'text-paper' : 'text-ink'}`}>{room.displayName}</span>
                  {room.lastMessage && (
                    <span className={`text-[11px] font-mono flex-shrink-0 ${isActive ? 'text-paper/60' : 'text-inkmuted'}`}>
                      {timeAgo(room.lastMessage.created_at)}
                    </span>
                  )}
                </div>
                <p className={`text-xs truncate mt-0.5 ${isActive ? 'text-paper/70' : 'text-inkmuted'}`}>
                  {room.lastMessage
                    ? `${room.lastMessage.sender_id === currentUser.id ? 'You: ' : ''}${room.lastMessage.content || (room.lastMessage.message_type === 'image' ? '📷 Photo' : '📎 File')}`
                    : room.type === 'group' ? room.description || 'No messages yet' : 'Say hello'}
                </p>
              </div>
              {room.unreadCount > 0 && (
                <span className="bg-signal text-paper text-[10px] font-mono min-w-[18px] h-[18px] rounded-full flex items-center justify-center px-1 flex-shrink-0">
                  {room.unreadCount > 9 ? '9+' : room.unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="border-t border-rule p-3 flex gap-2">
        <button
          onClick={onOpenNewDM}
          className="flex-1 text-sm font-medium border border-rule rounded-lg py-2 hover:bg-ink/5 transition-colors"
        >
          + Message
        </button>
        <button
          onClick={onOpenDiscover}
          className="flex-1 text-sm font-medium border border-rule rounded-lg py-2 hover:bg-ink/5 transition-colors"
        >
          Browse rooms
        </button>
      </div>
      <ProfileMenu />
    </div>
  );
}
