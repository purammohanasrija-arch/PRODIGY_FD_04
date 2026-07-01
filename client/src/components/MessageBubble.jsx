import { useState } from 'react';
import { format } from 'date-fns';
import Avatar from './Avatar';
import { API_BASE } from '../api/client';

const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

function fileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MessageBubble({ message, isOwn, showAvatar, onReact, onEdit, onDelete, currentUserId }) {
  const [hovered, setHovered] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(message.content || '');

  if (message.deleted) {
    return (
      <div className={`flex ${isOwn ? 'justify-end' : 'justify-start'} px-4 py-0.5`}>
        <p className="text-xs text-inkmuted italic font-mono px-3 py-2">Message deleted</p>
      </div>
    );
  }

  function submitEdit() {
    if (editText.trim() && editText !== message.content) {
      onEdit(message.id, editText.trim());
    }
    setEditing(false);
  }

  const fullUrl = message.attachment_url?.startsWith('http') ? message.attachment_url : `${API_BASE}${message.attachment_url}`;

  return (
    <div
      className={`group flex gap-2 px-4 py-1 ${isOwn ? 'justify-end' : 'justify-start'}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setShowReactionPicker(false); }}
    >
      {!isOwn && (
        <div className="w-8 flex-shrink-0">
          {showAvatar && <Avatar src={message.sender_avatar} name={message.sender_username} size="sm" showStatus={false} />}
        </div>
      )}

      <div className={`max-w-md flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        {showAvatar && !isOwn && (
          <span className="text-xs font-medium text-inkmuted mb-1 ml-1">{message.sender_username}</span>
        )}

        <div className="relative flex items-end gap-1.5">
          {isOwn && hovered && (
            <div className="flex gap-1 mb-1">
              <button onClick={() => setShowReactionPicker(s => !s)} className="text-inkmuted hover:text-ink p-1" title="React">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
              </button>
              {message.message_type === 'text' && (
                <button onClick={() => setEditing(true)} className="text-inkmuted hover:text-ink p-1" title="Edit">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                </button>
              )}
              <button onClick={() => onDelete(message.id)} className="text-inkmuted hover:text-signal p-1" title="Delete">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
                </button>
            </div>
          )}

          <div
            className={`rounded-2xl px-3.5 py-2 shadow-bubble ${isOwn ? 'bg-bubbleSelf text-paper rounded-br-md' : 'bg-bubble text-ink border border-rule rounded-bl-md'}`}
          >
            {message.reply_to_id && (
              <div className={`text-xs mb-1.5 pb-1.5 border-b ${isOwn ? 'border-paper/20 text-paper/60' : 'border-rule text-inkmuted'}`}>
                Replying to a message
              </div>
            )}

            {message.message_type === 'image' && message.attachment_url && (
              <img src={fullUrl} alt={message.attachment_name} className="rounded-lg max-w-xs mb-1.5 max-h-72 object-cover" />
            )}

            {message.message_type === 'file' && message.attachment_url && (
              <a
                href={fullUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 mb-1.5 ${isOwn ? 'bg-paper/10' : 'bg-paper border border-rule'}`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="flex-shrink-0"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{message.attachment_name}</p>
                  <p className={`text-xs ${isOwn ? 'text-paper/60' : 'text-inkmuted'}`}>{fileSize(message.attachment_size)}</p>
                </div>
              </a>
            )}

            {editing ? (
              <div className="flex flex-col gap-1.5">
                <input
                  autoFocus
                  value={editText}
                  onChange={e => setEditText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') submitEdit(); if (e.key === 'Escape') setEditing(false); }}
                  className="bg-paper text-ink rounded px-2 py-1 text-sm w-full"
                />
                <div className="flex gap-2 text-xs font-mono">
                  <button onClick={submitEdit} className={isOwn ? 'text-paper/80' : 'text-moss'}>Save</button>
                  <button onClick={() => setEditing(false)} className={isOwn ? 'text-paper/50' : 'text-inkmuted'}>Cancel</button>
                </div>
              </div>
            ) : (
              message.content && <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>
            )}

            <div className={`flex items-center gap-1 mt-1 ${isOwn ? 'justify-end' : 'justify-start'}`}>
              <span className={`text-[10px] font-mono ${isOwn ? 'text-paper/50' : 'text-inkmuted'}`}>
                {format(new Date(message.created_at), 'h:mm a')}
              </span>
              {message.edited_at && <span className={`text-[10px] font-mono ${isOwn ? 'text-paper/50' : 'text-inkmuted'}`}>· edited</span>}
            </div>
          </div>

          {!isOwn && hovered && (
            <button onClick={() => setShowReactionPicker(s => !s)} className="text-inkmuted hover:text-ink p-1 mb-1" title="React">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
            </button>
          )}

          {showReactionPicker && (
            <div className={`absolute ${isOwn ? 'right-0' : 'left-8'} top-full mt-1 bg-bubble border border-rule rounded-full shadow-bubble px-2 py-1 flex gap-1 z-20`}>
              {REACTION_EMOJIS.map(emoji => (
                <button
                  key={emoji}
                  onClick={() => { onReact(message.id, emoji); setShowReactionPicker(false); }}
                  className="hover:scale-125 transition-transform text-base"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {message.reactions && message.reactions.length > 0 && (
          <div className={`flex gap-1 mt-1 flex-wrap ${isOwn ? 'justify-end' : 'justify-start'}`}>
            {message.reactions.map(r => (
              <button
                key={r.emoji}
                onClick={() => onReact(message.id, r.emoji)}
                className={`text-xs rounded-full px-2 py-0.5 border flex items-center gap-1 ${r.userIds.includes(currentUserId) ? 'bg-signal/10 border-signal/40' : 'bg-bubble border-rule'}`}
              >
                <span>{r.emoji}</span>
                <span className="font-mono text-inkmuted">{r.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
