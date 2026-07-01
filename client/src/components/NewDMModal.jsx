import { useState, useEffect, useRef } from 'react';
import Modal from './Modal';
import Avatar from './Avatar';
import { authApi, roomsApi } from '../api/client';

export default function NewDMModal({ onClose, onRoomReady }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) { setResults([]); return; }
    setSearching(true);
    debounceRef.current = setTimeout(() => {
      authApi.search(query.trim()).then(({ users }) => {
        setResults(users);
        setSearching(false);
      }).catch(() => setSearching(false));
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  async function startDM(otherUser) {
    const { room } = await roomsApi.createDM(otherUser.id);
    onRoomReady({ ...room, otherUser, displayName: otherUser.username });
    onClose();
  }

  return (
    <Modal title="New message" onClose={onClose}>
      <input
        autoFocus
        value={query}
        onChange={e => setQuery(e.target.value)}
        placeholder="Search by username"
        className="w-full px-3 py-2.5 rounded-lg border border-rule bg-bubble text-sm placeholder:text-inkmuted/50 focus:outline-none focus:ring-2 focus:ring-signal/30 mb-3"
      />

      {searching && <p className="text-xs text-inkmuted font-mono">Searching…</p>}

      {!searching && query.trim() && results.length === 0 && (
        <p className="text-sm text-inkmuted text-center py-6">No users found for "{query}"</p>
      )}

      <div className="space-y-1">
        {results.map(u => (
          <button
            key={u.id}
            onClick={() => startDM(u)}
            className="w-full flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-ink/5 text-left transition-colors"
          >
            <Avatar src={u.avatar_url} name={u.username} status={u.status} size="sm" />
            <div>
              <p className="text-sm font-medium text-ink">{u.username}</p>
              {u.status_message && <p className="text-xs text-inkmuted">{u.status_message}</p>}
            </div>
          </button>
        ))}
      </div>
    </Modal>
  );
}
