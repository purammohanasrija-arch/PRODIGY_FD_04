export default function TypingIndicator({ usernames }) {
  if (!usernames || usernames.length === 0) return null;

  const label = usernames.length === 1
    ? `${usernames[0]} is typing`
    : usernames.length === 2
      ? `${usernames[0]} and ${usernames[1]} are typing`
      : `${usernames.length} people are typing`;

  return (
    <div className="px-4 py-1.5 flex items-center gap-2 text-xs text-inkmuted font-mono">
      <span className="flex gap-0.5">
        <span className="w-1 h-1 rounded-full bg-inkmuted animate-pulse_dot" style={{ animationDelay: '0ms' }} />
        <span className="w-1 h-1 rounded-full bg-inkmuted animate-pulse_dot" style={{ animationDelay: '200ms' }} />
        <span className="w-1 h-1 rounded-full bg-inkmuted animate-pulse_dot" style={{ animationDelay: '400ms' }} />
      </span>
      {label}
    </div>
  );
}
