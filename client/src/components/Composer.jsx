import { useRef, useState, useCallback } from 'react';
import { uploadApi } from '../api/client';

export default function Composer({ onSend, onTypingStart, onTypingStop, roomName }) {
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const handleChange = useCallback((e) => {
    setText(e.target.value);
    onTypingStart();
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => onTypingStop(), 2000);

    // auto-grow textarea
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px';
    }
  }, [onTypingStart, onTypingStop]);

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend({ content: trimmed, messageType: 'text' });
    setText('');
    onTypingStop();
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  }

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    try {
      const result = await uploadApi.upload(file, setUploadProgress);
      onSend({
        messageType: result.type,
        attachment: { url: result.url, name: result.name, size: result.size, mime: result.mime, type: result.type },
      });
    } catch (err) {
      alert(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
      setUploadProgress(0);
      e.target.value = '';
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  return (
    <div className="border-t border-rule bg-paper px-4 py-3">
      {uploading && (
        <div className="mb-2 flex items-center gap-2 text-xs font-mono text-inkmuted">
          <div className="flex-1 h-1 bg-rule rounded-full overflow-hidden">
            <div className="h-full bg-signal transition-all" style={{ width: `${uploadProgress}%` }} />
          </div>
          <span>{uploadProgress}%</span>
        </div>
      )}
      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <input ref={fileInputRef} type="file" hidden onChange={handleFileSelect} />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex-shrink-0 w-9 h-9 rounded-full border border-rule hover:bg-ink/5 flex items-center justify-center text-inkmuted transition-colors disabled:opacity-40"
          title="Attach a file"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
        </button>

        <textarea
          ref={textareaRef}
          value={text}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          rows={1}
          placeholder={`Message ${roomName || ''}`}
          className="flex-1 resize-none rounded-2xl border border-rule bg-bubble px-4 py-2.5 text-sm placeholder:text-inkmuted/50 focus:outline-none focus:ring-2 focus:ring-signal/30 max-h-32"
        />

        <button
          type="submit"
          disabled={!text.trim()}
          className="flex-shrink-0 w-9 h-9 rounded-full bg-ink text-paper flex items-center justify-center disabled:opacity-30 hover:bg-ink/90 transition-colors"
          title="Send"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
        </button>
      </form>
    </div>
  );
}
