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
