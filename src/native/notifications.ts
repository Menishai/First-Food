/**
 * Daily reminder as a real phone notification in the app (fires even when the
 * app is closed). The web version keeps its browser notification and the
 * calendar (.ics) fallback.
 */
import { isNativeApp } from './platform';

const DAILY_REMINDER_ID = 1001;

export type NativePermission = 'granted' | 'denied' | 'prompt';

export const nativeNotificationPermission = async (): Promise<NativePermission> => {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { display } = await LocalNotifications.checkPermissions();
  return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';
};

export const requestNativeNotificationPermission = async (): Promise<boolean> => {
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { display } = await LocalNotifications.requestPermissions();
  return display === 'granted';
};

/** Schedules (or replaces) the repeating daily reminder at HH:MM local time. */
export const scheduleNativeDailyReminder = async (time: string, title: string, body: string): Promise<boolean> => {
  if (!isNativeApp()) return false;
  const [hour, minute] = time.split(':').map(Number);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return false;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] }).catch(() => undefined);
  await LocalNotifications.schedule({
    notifications: [
      {
        id: DAILY_REMINDER_ID,
        title,
        body,
        schedule: { on: { hour, minute }, allowWhileIdle: true },
        // A feeding reminder does not need to-the-minute timing. Without this, Android 12+
        // sends the parent to the system "Alarms & reminders" screen the first time.
        isExactNotification: false,
      },
    ],
  });
  return true;
};

export const cancelNativeDailyReminder = async (): Promise<void> => {
  if (!isNativeApp()) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.cancel({ notifications: [{ id: DAILY_REMINDER_ID }] }).catch(() => undefined);
};

/**
 * Schedules a one-shot phone notification 2 hours after an early allergen exposure.
 * Fires even if the native iOS/Android app is closed. On the web PWA this is a no-op
 * and the in-app banner informs the parent transparently.
 */
export const scheduleNativeAllergenWatch = async (
  notificationId: number,
  atMs: number,
  foodName: string,
  babyName?: string
): Promise<boolean> => {
  if (!isNativeApp()) return false;
  if (!Number.isFinite(atMs) || atMs <= Date.now() + 5_000) return false;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const perm = await LocalNotifications.checkPermissions();
    let granted = perm.display === 'granted';
    if (!granted && perm.display === 'prompt') {
      const requested = await LocalNotifications.requestPermissions();
      granted = requested.display === 'granted';
    }
    if (!granted) return false;

    await LocalNotifications.cancel({ notifications: [{ id: notificationId }] }).catch(() => undefined);
    const subject = babyName?.trim() ? `אצל ${babyName.trim()}` : 'אצל התינוק/ת';
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notificationId,
          title: `בדיקת מעקב אלרגן: ${foodName}`,
          body: `עברו שעתיים מהחשיפה ל${foodName} — הכל בסדר ${subject}? פתחו את טעימלי לאישור או תיעוד תגובה.`,
          schedule: { at: new Date(atMs), allowWhileIdle: true },
          isExactNotification: false,
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
};

export const cancelNativeAllergenWatch = async (notificationId: number): Promise<void> => {
  if (!isNativeApp()) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.cancel({ notifications: [{ id: notificationId }] }).catch(() => undefined);
  } catch {
    // Ignore cancellation failures
  }
};
