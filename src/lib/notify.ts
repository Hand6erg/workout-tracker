// Browser notifications for the lock-screen rest alert (#884). Thin wrappers so the UI and tests can mock `Notification`.

import type { NotifyPermission, RestNotification } from './logic';

/** Current notification permission, or 'unsupported' when the browser has no notifications */
export function notifyPermission(): NotifyPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission as NotifyPermission;
}

/** Asks for permission (only prompts while it is still 'default') */
export async function requestNotifyPermission(): Promise<NotifyPermission> {
  const now = notifyPermission();
  if (now !== 'default') return now;
  try {
    return (await Notification.requestPermission()) as NotifyPermission;
  } catch {
    return notifyPermission();
  }
}

/** Shows a notification through the service worker when there is one, otherwise with `new Notification`. */
export async function showNotification(n: RestNotification): Promise<boolean> {
  if (notifyPermission() !== 'granted') return false;
  const options: NotificationOptions = { body: n.body, tag: n.tag, icon: './icon-192.png' };
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.();
    if (reg) {
      await reg.showNotification(n.title, options);
      return true;
    }
  } catch {
    // fall through to the plain notification
  }
  try {
    const shown = new Notification(n.title, options);
    // Et tryk på beskeden bringer appen (og træningen) frem
    shown.onclick = () => {
      window.focus();
      shown.close?.();
    };
    return true;
  } catch {
    return false;
  }
}
