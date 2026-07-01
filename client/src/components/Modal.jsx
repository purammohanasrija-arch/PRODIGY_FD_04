export default function Modal({ title, onClose, children, width = 'max-w-md' }) {
  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 px-4" onClick={onClose}>
      <div
        className={`bg-paper rounded-xl border border-rule shadow-lg w-full ${width} max-h-[80vh] flex flex-col animate-slide_in`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-rule flex-shrink-0">
          <h3 className="font-display text-lg text-ink">{title}</h3>
          <button onClick={onClose} className="text-inkmuted hover:text-ink w-7 h-7 flex items-center justify-center rounded-full hover:bg-ink/5">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <div className="overflow-y-auto flex-1 p-5">{children}</div>
      </div>
    </div>
  );
}
