const STATUS_COLOR = {
  online: 'bg-moss',
  away: 'bg-signal/70',
  busy: 'bg-signal',
  offline: 'bg-line',
};

export default function PresenceDot({ status = 'offline', pulse = false, size = 'sm', className = '' }) {
  const sizeClass = size === 'sm' ? 'w-2 h-2' : size === 'md' ? 'w-2.5 h-2.5' : 'w-3 h-3';
  return (
    <span
      className={`inline-block rounded-full ${sizeClass} ${STATUS_COLOR[status] || STATUS_COLOR.offline} ${pulse && status === 'online' ? 'animate-pulse_dot' : ''} ${className}`}
      aria-label={`Status: ${status}`}
      title={status}
    />
  );
}
