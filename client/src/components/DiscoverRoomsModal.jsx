import { useState, useEffect, useRef } from 'react';
import Modal from './Modal';
import Avatar from './Avatar';
import { roomsApi, authApi } from '../api/client';

export default function DiscoverRoomsModal({ onClose, onRoomReady }) {
  const [tab, setTab] = useState('browse');
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [creating, setCreating] = useState(false);

  // friend-picker state for "create new"
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState([]); // [{id, username, avatar_url}]
  const debounceRef = useRef(null);

  useEffect(() => {
    if (tab !== 'browse') return;
    setLoading(true);
    roomsApi.discover().then(({ rooms }) => { setRooms(rooms); setLoading(false); });
  }, [tab]);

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

  async function handleJoin(room) {
    const { room: joined } = await roomsApi.join(room.id);
    onRoomReady({ ...joined, displayName: joined.name });
    onClose();
  }

  function toggleSelect(u) {
    setSelected(prev => prev.some(p => p.id === u.id) ? prev.filter(p => p.id !== u.id) : [...prev, u]);
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const { room } = await roomsApi.create({
        name: newName.trim(),
        description: newDesc.trim(),
        is_private: isPrivate,
        memberIds: selected.map(u => u.id),
      });
      onRoomReady({ ...room, displayName: room.name });
      onClose();
    } finally {
      setCreating(false);
    }
  }

  return (
    <Modal title="Rooms" onClose={onClose}>
      <div className="flex gap-1 mb-4 bg-bubble rounded-lg p-1 border border-rule">
        <button
          onClick={() => setTab('browse')}
          className={`flex-1 py-1.5 rounded-md text-sm font-medium transition-colors ${tab === 'browse' ? 'bg-ink text-paper' : 'text-inkmuted hover:text-ink'}`}
        >
          Browse
        </button>
        <button
          onClick={() => setTab('create')}
          className={`flex-1 py-1.5 rounded-md text-sm font-medium transition-colors ${tab === 'create' ? 'bg-ink text-paper' : 'text-inkmuted hover:text-ink'}`}
        >
          Create new
        </button>
      </div>

      {tab === 'browse' ? (
        loading ? (
          <p className="text-xs text-inkmuted font-mono">Loading…</p>
        ) : rooms.length === 0 ? (
          <p className="text-sm text-inkmuted text-center py-6">No public rooms yet. Create one!</p>
        ) : (
          <div className="space-y-2">
            {rooms.map(room => (
              <div key={room.id} className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-rule">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink truncate">{room.name}</p>
                  <p className="text-xs text-inkmuted truncate">{room.description || `${room.memberCount} members`}</p>
                </div>
                {room.isMember ? (
                  <span className="text-xs font-mono text-moss flex-shrink-0">Joined</span>
                ) : (
                  <button onClick={() => handleJoin(room)} className="text-xs font-medium border border-rule rounded-full px-3 py-1.5 hover:bg-ink/5 flex-shrink-0">
                    Join
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-inkmuted mb-1.5">Room name</label>
            <input
              required
              value={newName}
              onChange={e => setNewName(e.target.value)}
              placeholder="design-team"
              className="w-full px-3 py-2 rounded-lg border border-rule bg-bubble text-sm focus:outline-none focus:ring-2 focus:ring-signal/30"
            />
          </div>
          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-inkmuted mb-1.5">Description (optional)</label>
            <input
              value={newDesc}
              onChange={e => setNewDesc(e.target.value)}
              placeholder="What's this room for?"
              className="w-full px-3 py-2 rounded-lg border border-rule bg-bubble text-sm focus:outline-none focus:ring-2 focus:ring-signal/30"
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-wide text-inkmuted mb-1.5">Add friends (optional)</label>
            {selected.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-2">
                {selected.map(u => (
                  <span key={u.id} className="inline-flex items-center gap-1.5 bg-ink text-paper text-xs rounded-full pl-1 pr-2 py-1">
                    <Avatar src={u.avatar_url} name={u.username} showStatus={false} size="xs" />
                    {u.username}
                    <button type="button" onClick={() => toggleSelect(u)} className="hover:text-signal ml-0.5">×</button>
                  </span>
                ))}
              </div>
            )}
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by username"
              className="w-full px-3 py-2 rounded-lg border border-rule bg-bubble text-sm focus:outline-none focus:ring-2 focus:ring-signal/30"
            />
            {searching && <p className="text-xs text-inkmuted font-mono mt-1.5">Searching…</p>}
            {results.length > 0 && (
              <div className="mt-1.5 border border-rule rounded-lg max-h-36 overflow-y-auto">
                {results.map(u => {
                  const isSelected = selected.some(s => s.id === u.id);
                  return (
                    <button
                      type="button"
                      key={u.id}
                      onClick={() => toggleSelect(u)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-left hover:bg-ink/5 transition-colors ${isSelected ? 'bg-signal/8' : ''}`}
                    >
                      <Avatar src={u.avatar_url} name={u.username} status={u.status} size="xs" />
                      <span className="text-sm text-ink flex-1 truncate">{u.username}</span>
                      {isSelected && <span className="text-xs text-signal font-mono">Added</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm text-inkmuted">
            <input type="checkbox" checked={isPrivate} onChange={e => setIsPrivate(e.target.checked)} className="rounded" />
            Private room (invite only, hidden from Browse)
          </label>
          <button
            type="submit"
            disabled={creating || !newName.trim()}
            className="w-full bg-ink text-paper rounded-lg py-2.5 font-medium hover:bg-ink/90 transition-colors disabled:opacity-50"
          >
            {creating ? 'Creating…' : selected.length > 0 ? `Create room with ${selected.length} friend${selected.length > 1 ? 's' : ''}` : 'Create room'}
          </button>
        </form>
      )}
    </Modal>
  );
}
