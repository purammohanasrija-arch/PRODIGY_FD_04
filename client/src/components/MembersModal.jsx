import { useEffect, useState, useRef } from 'react';
import Modal from './Modal';
import Avatar from './Avatar';
import { roomsApi, authApi } from '../api/client';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';

export default function MembersModal({ room, onClose }) {
  const { user } = useAuth();
  const { presence, on } = useSocket();
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [addingId, setAddingId] = useState(null);
  const [error, setError] = useState('');
  const debounceRef = useRef(null);

  const myRole = members.find(m => m.id === user.id)?.role;
  const canManage = myRole === 'owner' || myRole === 'admin';
  const memberIds = new Set(members.map(m => m.id));

  function loadMembers() {
    return roomsApi.members(room.id).then(({ members }) => { setMembers(members); setLoading(false); });
  }

  useEffect(() => {
    loadMembers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id]);

  // Keep the member list live if someone else adds/removes a member while this is open
  useEffect(() => {
    const off = on('room:members-changed', ({ roomId }) => {
      if (roomId === room.id) loadMembers();
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id, on]);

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

  async function handleAdd(u) {
    setAddingId(u.id);
    setError('');
    try {
      await roomsApi.addMember(room.id, u.id);
      await loadMembers();
      setResults(prev => prev.filter(r => r.id !== u.id));
    } catch (err) {
      setError(err.response?.data?.error || `Couldn't add ${u.username}`);
    } finally {
      setAddingId(null);
    }
  }

  async function handleRemove(u) {
    if (!window.confirm(`Remove ${u.username} from ${room.displayName}?`)) return;
    try {
      await roomsApi.removeMember(room.id, u.id);
      await loadMembers();
    } catch (err) {
      setError(err.response?.data?.error || `Couldn't remove ${u.username}`);
    }
  }

  return (
    <Modal title={`${room.displayName} · Members`} onClose={onClose}>
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-mono text-inkmuted uppercase tracking-wide">{members.length} {members.length === 1 ? 'member' : 'members'}</p>
        <button
          onClick={() => setShowAddPanel(s => !s)}
          className="text-xs font-medium border border-rule rounded-full px-3 py-1.5 hover:bg-ink/5 transition-colors"
        >
          {showAddPanel ? 'Cancel' : '+ Add friends'}
        </button>
      </div>

      {showAddPanel && (
        <div className="mb-4 border border-rule rounded-lg p-3 bg-bubble">
          <input
            autoFocus
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by username"
            className="w-full px-3 py-2 rounded-lg border border-rule bg-paper text-sm placeholder:text-inkmuted/50 focus:outline-none focus:ring-2 focus:ring-signal/30 mb-2"
          />
          {searching && <p className="text-xs text-inkmuted font-mono">Searching…</p>}
          {!searching && query.trim() && results.length === 0 && (
            <p className="text-xs text-inkmuted text-center py-3">No users found for "{query}"</p>
          )}
          <div className="space-y-1 max-h-48 overflow-y-auto">
            {results.map(u => {
              const already = memberIds.has(u.id);
              return (
                <div key={u.id} className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg">
                  <Avatar src={u.avatar_url} name={u.username} status={presence[u.id]?.status || u.status} size="xs" />
                  <span className="text-sm text-ink flex-1 truncate">{u.username}</span>
                  {already ? (
                    <span className="text-[11px] font-mono text-inkmuted">In room</span>
                  ) : (
                    <button
                      onClick={() => handleAdd(u)}
                      disabled={addingId === u.id}
                      className="text-xs font-medium bg-ink text-paper rounded-full px-2.5 py-1 hover:bg-ink/90 disabled:opacity-50"
                    >
                      {addingId === u.id ? 'Adding…' : 'Add'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <p className="text-sm text-signal bg-signal/8 border border-signal/20 rounded-lg px-3 py-2 mb-3">{error}</p>
      )}

      {loading ? (
        <p className="text-xs text-inkmuted font-mono">Loading…</p>
      ) : (
        <div className="space-y-1">
          {members.map(m => (
            <div key={m.id} className="flex items-center gap-3 px-2 py-2 rounded-lg group">
              <Avatar src={m.avatar_url} name={m.username} status={presence[m.id]?.status || m.status} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-ink truncate">{m.username}{m.id === user.id ? ' (you)' : ''}</p>
                <p className="text-xs text-inkmuted truncate">{m.status_message || (presence[m.id]?.status || m.status)}</p>
              </div>
              {m.role !== 'member' && (
                <span className="text-[10px] font-mono uppercase text-inkmuted border border-rule rounded-full px-2 py-0.5">{m.role}</span>
              )}
              {canManage && m.id !== user.id && m.role !== 'owner' && (
                <button
                  onClick={() => handleRemove(m)}
                  className="opacity-0 group-hover:opacity-100 text-inkmuted hover:text-signal text-xs transition-opacity"
                  title="Remove from room"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
