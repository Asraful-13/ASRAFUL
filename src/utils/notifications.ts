const NOTIFIED_KEY = 'itika-parvin-period-notified-v1';
const BANNER_DISMISSED_KEY = 'itika-parvin-period-banner-dismissed-v1';

export type NotificationStatus = NotificationPermission | 'unsupported';

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationStatus {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationStatus> {
  if (!isNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return getNotificationPermission();
  }
}

export async function sendDeviceNotification(
  title: string,
  body: string,
  tag = 'period-reminder'
): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    tag,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
  };

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    } catch {
      // Fall through to window.Notification fallback
    }
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

function getNotifiedToken(nextPeriodDate: string, daysUntilNext: number): string {
  return `${nextPeriodDate}:${daysUntilNext}`;
}

export function wasPeriodNotificationSent(nextPeriodDate: string, daysUntilNext: number): boolean {
  try {
    return localStorage.getItem(NOTIFIED_KEY) === getNotifiedToken(nextPeriodDate, daysUntilNext);
  } catch {
    return false;
  }
}

export function markPeriodNotificationSent(nextPeriodDate: string, daysUntilNext: number): void {
  try {
    localStorage.setItem(NOTIFIED_KEY, getNotifiedToken(nextPeriodDate, daysUntilNext));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function getDismissToken(todayIso: string, nextPeriodDate: string): string {
  return `${todayIso}:${nextPeriodDate}`;
}

export function isPeriodBannerDismissed(todayIso: string, nextPeriodDate: string): boolean {
  try {
    return localStorage.getItem(BANNER_DISMISSED_KEY) === getDismissToken(todayIso, nextPeriodDate);
  } catch {
    return false;
  }
}

export function dismissPeriodBanner(todayIso: string, nextPeriodDate: string): void {
  try {
    localStorage.setItem(BANNER_DISMISSED_KEY, getDismissToken(todayIso, nextPeriodDate));
  } catch {
    // Ignore storage errors in restricted environments
  }
}
