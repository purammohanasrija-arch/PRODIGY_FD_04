import { useEffect, useState } from 'react';
import { formatDistanceToNowStrict } from 'date-fns';
import Modal from './Modal';
import { notificationsApi } from '../api/client';

export default function NotificationsModal({ onClose, onSelectRoom, rooms, refreshUnread }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    notificationsApi.list().then(({ notifications }) => {
      setNotifications(notifications);
      setLoading(false);
    });
  }, []);

  async function handleMarkAllRead() {
    await notificationsApi.markAllRead();
    setNotifications(prev => prev.map(n => ({ ...n, read: 1 })));
    refreshUnread();
  }

  async function handleClick(notif) {
    if (!notif.read) {
      await notificationsApi.markRead(notif.id);
      setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, read: 1 } : n));
      refreshUnread();
    }
    if (notif.room_id) {
      const room = rooms.find(r => r.id === notif.room_id);
      if (room) { onSelectRoom(room); onClose(); }
    }
  }

  const ICONS = {
    mention: '@',
    message: '✉',
    invite: '+',
    system: '!',
  };

  return (
    <Modal title="Notifications" onClose={onClose}>
      <div className="flex justify-end mb-3">
        <button onClick={handleMarkAllRead} className="text-xs font-mono text-inkmuted hover:text-ink">
          Mark all as read
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-inkmuted font-mono">Loading…</p>
      ) : notifications.length === 0 ? (
        <p className="text-sm text-inkmuted text-center py-8">You're all caught up.</p>
      ) : (
        <div className="space-y-1">
          {notifications.map(n => (
            <button
              key={n.id}
              onClick={() => handleClick(n)}
              className={`w-full text-left flex items-start gap-3 px-3 py-2.5 rounded-lg transition-colors ${n.read ? 'hover:bg-ink/5' : 'bg-signal/8 hover:bg-signal/12'}`}
            >
              <span className="w-6 h-6 rounded-full bg-ink text-paper text-xs flex items-center justify-center flex-shrink-0 font-mono">
                {ICONS[n.type] || '•'}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink truncate">{n.title}</p>
                {n.body && <p className="text-xs text-inkmuted truncate">{n.body}</p>}
                <p className="text-[11px] text-inkmuted font-mono mt-0.5">{formatDistanceToNowStrict(new Date(n.created_at), { addSuffix: true })}</p>
              </div>
              {!n.read && <span className="w-2 h-2 rounded-full bg-signal flex-shrink-0 mt-1.5" />}
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
