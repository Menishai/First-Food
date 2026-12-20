import type { Profile } from '../types';
import { getLocalDateString } from './babyUtils';
import {
  getDailyFeedingNotificationCopy,
  getSupplementNotificationCopy,
  getSupplementReminderAgeStatus,
  resolveNotificationPrefs,
} from './notificationScheduler';
import { sanitizeFilename } from './security';

const WEB_FIRED_STORAGE_KEY = 'teimaliWebNotifiedV2';

export type ReminderType = 'both' | 'tastes' | 'log';

export const getReminderCopy = (
  babyName: string,
  reminderType: string = 'both',
  privateLockScreen = false
): { title: string; body: string } => {
  const safeType: ReminderType =
    reminderType === 'tastes' || reminderType === 'log' ? reminderType : 'both';
  return getDailyFeedingNotificationCopy(babyName, safeType, privateLockScreen);
};

export const supportsWebNotifications = (): boolean => {
  return typeof window !== 'undefined' && 'Notification' in window;
};

export const getNotificationPermissionStatus = (): NotificationPermission | 'unsupported' => {
  if (!supportsWebNotifications()) return 'unsupported';
  return Notification.permission;
};

export const fireWebNotification = (
  title: string,
  body: string,
  tag = 'teimali-daily-reminder'
): boolean => {
  if (!supportsWebNotifications() || Notification.permission !== 'granted') {
    return false;
  }
  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'he',
    tag,
  };
  const showDirect = (): boolean => {
    try {
      new Notification(title, options);
      return true;
    } catch {
      return false;
    }
  };
  // Android Chrome forbids `new Notification()`, and iOS shows notifications only
  // from an installed app — both need the service worker's showNotification.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistration()
      .then((registration) => {
        if (registration) return registration.showNotification(title, options);
        showDirect();
      })
      .catch(() => {
        showDirect();
      });
    return true;
  }
  return showDirect();
};

const loadFiredMap = (): Record<string, string> => {
  try {
    const raw = localStorage.getItem(WEB_FIRED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
};

const markFiredToday = (slotKey: string, today: string): void => {
  try {
    const map = loadFiredMap();
    // Prune stale dates so the map never grows indefinitely.
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(map)) {
      if (v === today) next[k] = v;
    }
    next[slotKey] = today;
    localStorage.setItem(WEB_FIRED_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
};

const hasReachedTime = (hhmm: string, now: Date): boolean => {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isInteger(h) || !Number.isInteger(m)) return false;
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
};

/**
 * Checks all enabled web reminders (supplements + daily feeding) for the active profile
 * while the PWA is open, honoring Smart Skip (skips already-logged items today) and
 * per-profile/per-category daily deduplication.
 */
export const checkAndTriggerWebReminders = (profile: Profile, now = new Date()): number => {
  if (!supportsWebNotifications() || Notification.permission !== 'granted') return 0;
  const prefs = resolveNotificationPrefs(profile);
  const today = getLocalDateString(now);
  const firedMap = loadFiredMap();
  let firedCount = 0;

  const tryFire = (slotKey: string, time: string, title: string, body: string, tag: string) => {
    if (firedMap[slotKey] === today) return;
    if (!hasReachedTime(time, now)) return;
    if (fireWebNotification(title, body, tag)) {
      markFiredToday(slotKey, today);
      firedMap[slotKey] = today;
      firedCount++;
    }
  };

  // 1. Supplements (Iron / Vitamin D)
  if (prefs.supplements.enabled) {
    const age = getSupplementReminderAgeStatus(profile, now);
    const todaySupp = profile.supplementLog?.[today];

    if (age.iron && age.vitaminD && prefs.supplements.split) {
      if (!(prefs.supplements.skipIfLoggedToday && todaySupp?.iron)) {
        const copy = getSupplementNotificationCopy(profile.name, 'iron', prefs.privateLockScreen);
        tryFire(`${profile.id}:iron`, prefs.supplements.time, copy.title, copy.body, `teimali-iron-${profile.id}`);
      }
      if (!(prefs.supplements.skipIfLoggedToday && todaySupp?.vitaminD)) {
        const copy = getSupplementNotificationCopy(profile.name, 'vitaminD', prefs.privateLockScreen);
        tryFire(`${profile.id}:vitd`, prefs.supplements.vitaminDTime, copy.title, copy.body, `teimali-vitd-${profile.id}`);
      }
    } else if (age.iron || age.vitaminD) {
      const ironDone = !age.iron || Boolean(todaySupp?.iron);
      const vitDDone = !age.vitaminD || Boolean(todaySupp?.vitaminD);
      const allDone = ironDone && vitDDone;

      if (!(prefs.supplements.skipIfLoggedToday && allDone)) {
        const target =
          age.iron && age.vitaminD
            ? prefs.supplements.skipIfLoggedToday && vitDDone
              ? 'iron'
              : prefs.supplements.skipIfLoggedToday && ironDone
                ? 'vitaminD'
                : 'both'
            : age.iron
              ? 'iron'
              : 'vitaminD';
        const copy = getSupplementNotificationCopy(profile.name, target, prefs.privateLockScreen);
        tryFire(`${profile.id}:supp`, prefs.supplements.time, copy.title, copy.body, `teimali-supp-${profile.id}`);
      }
    }
  }

  // 2. Daily feeding / taste-log reminder
  if (prefs.dailyFeeding.enabled) {
    const loggedAnyToday = profile.foods.some(f => f.attempts.some(a => a.date === today));
    const skip = prefs.dailyFeeding.skipIfLoggedToday && prefs.dailyFeeding.type === 'log' && loggedAnyToday;
    if (!skip) {
      const copy = getDailyFeedingNotificationCopy(
        profile.name,
        prefs.dailyFeeding.type,
        prefs.privateLockScreen
      );
      tryFire(`${profile.id}:daily`, prefs.dailyFeeding.time, copy.title, copy.body, `teimali-daily-${profile.id}`);
    }
  }

  return firedCount;
};

/** Generates and downloads a recurring daily .ics calendar reminder compatible with iOS, Android, and Google Calendar. */
export const downloadCustomDailyICS = (
  title: string,
  body: string,
  time: string,
  filePrefix: string
): void => {
  const [hourStr = '10', minStr = '00'] = time.split(':');
  const hour = String(Number(hourStr) || 10).padStart(2, '0');
  const min = String(Number(minStr) || 0).padStart(2, '0');

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const dtStart = `${yyyy}${mm}${dd}T${hour}${min}00`;

  const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Number(hour), Number(min) + 15);
  const dtEnd = `${endDate.getFullYear()}${String(endDate.getMonth() + 1).padStart(2, '0')}${String(endDate.getDate()).padStart(2, '0')}T${String(endDate.getHours()).padStart(2, '0')}${String(endDate.getMinutes()).padStart(2, '0')}00`;

  const dtStamp = now.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const escapeIcs = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TeimaLI//First Food Tracker//HE',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:teimali-reminder-${Date.now()}@teimali.app`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${escapeIcs(title)}`,
    `DESCRIPTION:${escapeIcs(body)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFilename(filePrefix)}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadDailyReminderICS = (
  babyName: string,
  reminderTime: string,
  reminderType: string = 'both',
  privateLockScreen = false
): void => {
  const copy = getReminderCopy(babyName, reminderType, privateLockScreen);
  downloadCustomDailyICS(copy.title, copy.body, reminderTime, `תזכורת_טעימלי_${babyName || 'תינוק'}`);
};
