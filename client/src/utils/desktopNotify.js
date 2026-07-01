let permissionRequested = false;

export function ensureNotificationPermission() {
  if (typeof Notification === 'undefined') return;
  if (permissionRequested) return;
  permissionRequested = true;
  if (Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

export function showDesktopNotification(title, body, onClick) {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  if (document.hasFocus()) return; // only notify when tab isn't focused
  try {
    const notif = new Notification(title, { body, icon: '/favicon.svg' });
    if (onClick) notif.onclick = onClick;
  } catch {
    // ignore — some environments block Notification construction
  }
}
