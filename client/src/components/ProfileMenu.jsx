import { useState, useRef, useEffect } from 'react';
import Avatar from './Avatar';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { authApi } from '../api/client';

const STATUSES = [
  { key: 'online', label: 'Online' },
  { key: 'away', label: 'Away' },
  { key: 'busy', label: 'Busy' },
];

export default function ProfileMenu() {
  const { user, logout, updateUser } = useAuth();
  const { emit, presence } = useSocket();
  const [open, setOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState(user?.status_message || '');
  const ref = useRef(null);

  useEffect(() => {
    function handleClick(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const myStatus = presence[user.id]?.status || 'online';

  function setStatus(status) {
    emit('presence:set', { status });
  }

  async function saveStatusMessage() {
    await authApi.updateProfile({ status_message: statusMsg });
    updateUser({ status_message: statusMsg });
  }

  return (
    <div className="relative border-t border-rule p-3" ref={ref}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-ink/5 transition-colors">
        <Avatar src={user.avatar_url} name={user.username} status={myStatus} size="sm" />
        <div className="flex-1 min-w-0 text-left">
          <p className="text-sm font-medium text-ink truncate">{user.username}</p>
          <p className="text-xs text-inkmuted truncate">{user.status_message || 'Set a status'}</p>
        </div>
      </button>

      {open && (
        <div className="absolute bottom-full left-3 right-3 mb-2 bg-bubble border border-rule rounded-xl shadow-lg p-3 animate-slide_in z-20">
          <p className="text-xs font-mono uppercase tracking-wide text-inkmuted mb-2">Status</p>
          <div className="flex gap-1.5 mb-3">
            {STATUSES.map(s => (
              <button
                key={s.key}
                onClick={() => setStatus(s.key)}
                className={`flex-1 text-xs font-medium rounded-lg py-1.5 border transition-colors ${myStatus === s.key ? 'bg-ink text-paper border-ink' : 'border-rule text-inkmuted hover:bg-ink/5'}`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <input
            value={statusMsg}
            onChange={e => setStatusMsg(e.target.value)}
            onBlur={saveStatusMessage}
            onKeyDown={e => e.key === 'Enter' && saveStatusMessage()}
            placeholder="What's happening?"
            className="w-full px-3 py-1.5 rounded-lg border border-rule bg-paper text-xs mb-3 focus:outline-none focus:ring-2 focus:ring-signal/30"
          />
          <button onClick={logout} className="w-full text-xs font-medium text-signal border border-signal/30 rounded-lg py-2 hover:bg-signal/8 transition-colors">
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
