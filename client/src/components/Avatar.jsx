import PresenceDot from './PresenceDot';

const PALETTE = ['#2F5D4A', '#D6451E', '#3D5A80', '#7A4F8C', '#A6743A', '#4A6C6F', '#8C4B4B'];

function colorForName(name) {
  if (!name) return PALETTE[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}

export default function Avatar({ src, name, status, size = 'md', showStatus = true }) {
  const sizeClasses = {
    xs: 'w-6 h-6',
    sm: 'w-8 h-8',
    md: 'w-10 h-10',
    lg: 'w-14 h-14',
  };
  const dotSize = size === 'lg' ? 'md' : 'sm';

  return (
    <div className={`relative ${sizeClasses[size]} flex-shrink-0`}>
      {src ? (
        <img src={src} alt={name} className="w-full h-full rounded-full object-cover border border-rule" />
      ) : (
        <div
          className="w-full h-full rounded-full text-paper flex items-center justify-center font-display text-sm"
          style={{ backgroundColor: colorForName(name) }}
        >
          {(name || '?')[0]?.toUpperCase()}
        </div>
      )}
      {showStatus && status && (
        <span className="absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-paper">
          <PresenceDot status={status} size={dotSize} pulse={status === 'online'} />
        </span>
      )}
    </div>
  );
}
