/**
 * Native local notifications for iOS and Android via `@capacitor/local-notifications`.
 *
 * - Creates 3 Android channels once with locked-in importance levels:
 *     * `teimali_safety`      (importance 4 / HIGH)    — post-exposure allergen checks
 *     * `teimali_supplements` (importance 3 / DEFAULT) — iron & vitamin D reminders
 *     * `teimali_routine`     (importance 3 / DEFAULT) — daily tastes & test notifications
 * - Reconciles rolling managed notifications strictly inside `10_000..89_999` (plus
 *   cancelling legacy `1001`), NEVER cancelling any active allergen watch ID.
 * - Serializes reconcile calls to prevent cancel/schedule races during rapid edits.
 */
import type { Profile } from '../types';
import { isNativeApp, nativePlatform } from './platform';
import {
  buildManagedNotificationSchedule,
  LEGACY_DAILY_REMINDER_ID,
  MANAGED_ID_MAX,
  MANAGED_ID_MIN,
  type NotificationChannelId,
} from '../utils/notificationScheduler';

const TEST_NOTIFICATION_ID = 9_999;

export type NativePermission = 'granted' | 'denied' | 'prompt';

interface AndroidChannelSpec {
  id: NotificationChannelId;
  name: string;
  description: string;
  importance: 3 | 4;
}

export const ANDROID_NOTIFICATION_CHANNELS: readonly AndroidChannelSpec[] = [
  {
    id: 'teimali_safety',
    name: 'מעקב אלרגנים ובטיחות',
    description: 'התראות השגחה לאחר חשיפה לאלרגן חדש',
    importance: 4, // HIGH — heads-up + sound; cannot be changed once created on Android 8+
  },
  {
    id: 'teimali_supplements',
    name: 'תזכורות תוספים (ברזל וויטמין D)',
    description: 'תזכורות יומיות לבדיקת מתן ברזל וויטמין D',
    importance: 3, // DEFAULT
  },
  {
    id: 'teimali_routine',
    name: 'תזכורות טעימות ושגרה',
    description: 'תזכורות יומיות לטעימות ולתיעוד ביומן',
    importance: 3, // DEFAULT
  },
];

let channelsInitialized = false;
let reconcileQueue: Promise<unknown> = Promise.resolve();

export const ensureNativeNotificationChannels = async (): Promise<void> => {
  if (!isNativeApp() || nativePlatform() !== 'android' || channelsInitialized) return;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    for (const ch of ANDROID_NOTIFICATION_CHANNELS) {
      await LocalNotifications.createChannel({
        id: ch.id,
        name: ch.name,
        description: ch.description,
        importance: ch.importance,
        visibility: 0, // PRIVATE on lock screen by default on Android
        vibration: true,
      });
    }
    channelsInitialized = true;
  } catch (err) {
    console.warn('Failed to create Android notification channels', err);
  }
};

export const nativeNotificationPermission = async (): Promise<NativePermission> => {
  if (!isNativeApp()) return 'denied';
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { display } = await LocalNotifications.checkPermissions();
  return display === 'granted' ? 'granted' : display === 'denied' ? 'denied' : 'prompt';
};

export const requestNativeNotificationPermission = async (): Promise<boolean> => {
  if (!isNativeApp()) return false;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  const { display } = await LocalNotifications.requestPermissions();
  return display === 'granted';
};

/**
 * Reconciles all rolling managed notifications (supplements + daily feeding) across
 * every profile on this device. Preserves any active allergen watch notification IDs.
 */
export const reconcileNativeNotifications = (
  profiles: Profile[],
  activeWatchNotificationIds: ReadonlySet<number> = new Set()
): Promise<{ scheduled: number; skippedPermission: boolean }> => {
  const run = async (): Promise<{ scheduled: number; skippedPermission: boolean }> => {
    if (!isNativeApp()) return { scheduled: 0, skippedPermission: false };
    try {
      const perm = await nativeNotificationPermission();
      const { LocalNotifications } = await import('@capacitor/local-notifications');

      // Cancel stale managed IDs (10_000..89_999) + legacy 1001, NEVER touching active allergen watches.
      const pending = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
      const toCancel = new Set<number>([LEGACY_DAILY_REMINDER_ID]);
      for (const n of pending.notifications ?? []) {
        if (
          n.id >= MANAGED_ID_MIN &&
          n.id <= MANAGED_ID_MAX &&
          !activeWatchNotificationIds.has(n.id)
        ) {
          toCancel.add(n.id);
        }
      }
      if (toCancel.size > 0) {
        await LocalNotifications.cancel({
          notifications: [...toCancel].map(id => ({ id })),
        }).catch(() => undefined);
      }

      const plan = buildManagedNotificationSchedule(profiles).filter(
        item => !activeWatchNotificationIds.has(item.id)
      );
      if (plan.length === 0) {
        return { scheduled: 0, skippedPermission: false };
      }

      if (perm !== 'granted') {
        return { scheduled: 0, skippedPermission: true };
      }

      await ensureNativeNotificationChannels();

      await LocalNotifications.schedule({
        notifications: plan.map(item => ({
          id: item.id,
          title: item.title,
          body: item.body,
          channelId: item.channelId,
          schedule: { at: new Date(item.atMs), allowWhileIdle: true },
          isExactNotification: false,
          extra: {
            kind: item.kind,
            profileId: item.profileId,
          },
        })),
      });

      return { scheduled: plan.length, skippedPermission: false };
    } catch (err) {
      console.warn('Reconciling native notifications failed', err);
      return { scheduled: 0, skippedPermission: false };
    }
  };

  const next = reconcileQueue.then(run, run);
  reconcileQueue = next;
  return next;
};

/** Fires a 3-second test notification on iOS/Android so the parent can confirm alerts work. */
export const scheduleNativeTestNotification = async (privateLockScreen = false): Promise<boolean> => {
  if (!isNativeApp()) return false;
  try {
    let granted = (await nativeNotificationPermission()) === 'granted';
    if (!granted) granted = await requestNativeNotificationPermission();
    if (!granted) return false;

    await ensureNativeNotificationChannels();
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.cancel({ notifications: [{ id: TEST_NOTIFICATION_ID }] }).catch(() => undefined);
    await LocalNotifications.schedule({
      notifications: [
        {
          id: TEST_NOTIFICATION_ID,
          title: privateLockScreen ? 'בדיקת התראה — טעימלי ✓' : 'טעימלי — ההתראות עובדות מצוין! 🔔',
          body: privateLockScreen
            ? 'ההתראות פעילות במכשיר זה בנוסח כללי לשמירה על פרטיות.'
            : 'מעולה! התזכורות ומעקב האלרגנים יופיעו אצלך בטלפון בזמן.',
          channelId: 'teimali_routine',
          schedule: { at: new Date(Date.now() + 3_000), allowWhileIdle: true },
          isExactNotification: false,
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
};

/**
 * Schedules a one-shot phone notification after an early allergen exposure (2h or 3h).
 * Fires even if the native iOS/Android app is closed. On the web PWA this is a no-op
 * and the in-app banner informs the parent transparently.
 */
export const scheduleNativeAllergenWatch = async (
  notificationId: number,
  atMs: number,
  foodName: string,
  babyName?: string,
  options: { privateLockScreen?: boolean; durationMinutes?: number } = {}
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

    await ensureNativeNotificationChannels();
    await LocalNotifications.cancel({ notifications: [{ id: notificationId }] }).catch(() => undefined);

    const hoursText = options.durationMinutes === 180 ? '3 שעות' : 'שעתיים';
    const title = options.privateLockScreen
      ? 'בדיקת מעקב בטעימלי ⏱️'
      : `בדיקת מעקב אלרגן: ${foodName}`;
    const subject = babyName?.trim() ? `אצל ${babyName.trim()}` : 'אצל התינוק/ת';
    const body = options.privateLockScreen
      ? `עברו ${hoursText} מהטעימה — פתחו את טעימלי לאישור שהכל תקין או לתיעוד תגובה.`
      : `עברו ${hoursText} מהחשיפה ל${foodName} — הכל בסדר ${subject}? פתחו את טעימלי לאישור או תיעוד תגובה.`;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notificationId,
          title,
          body,
          channelId: 'teimali_safety',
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
