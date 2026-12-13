import { sanitizeFilename } from './security';

const LAST_NOTIFIED_KEY = 'teimaliLastReminderDate';

export type ReminderType = 'both' | 'tastes' | 'log';

export const getReminderCopy = (
  babyName: string,
  reminderType: string = 'both'
): { title: string; body: string } => {
  const name = babyName || 'הקטנטן/ה';
  switch (reminderType) {
    case 'tastes':
      return {
        title: `טעימלי — זמן טעימה ל${name}! 🥄`,
        body: 'היכנסו לטעימלי כדי לבחור את הטעימה הבאה המומלצת להיום.',
      };
    case 'log':
      return {
        title: `טעימלי — לא לשכוח לתעד 📝`,
        body: `טעמתם משהו חדש היום עם ${name}? תעדו את הטעימה והתגובה ביומן.`,
      };
    default:
      return {
        title: `טעימלי — תזכורת טעימות יומית 🍎`,
        body: `זמן להציע ל${name} טעימה חדשה או לתעד את הטעימות של היום ביומן.`,
      };
  }
};

export const supportsWebNotifications = (): boolean => {
  return typeof window !== 'undefined' && 'Notification' in window;
};

export const getNotificationPermissionStatus = (): NotificationPermission | 'unsupported' => {
  if (!supportsWebNotifications()) return 'unsupported';
  return Notification.permission;
};

export const fireWebNotification = (title: string, body: string): boolean => {
  if (!supportsWebNotifications() || Notification.permission !== 'granted') {
    return false;
  }
  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'he',
    tag: 'teimali-daily-reminder',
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

/** Checks if the daily reminder time has been reached today and hasn't fired yet while the app is open. */
export const checkAndTriggerDailyReminder = (
  profileId: string,
  babyName: string,
  reminderEnabled?: boolean,
  reminderTime?: string,
  reminderType?: string
): boolean => {
  if (!reminderEnabled || !reminderTime) return false;
  if (!supportsWebNotifications() || Notification.permission !== 'granted') return false;

  const [targetHour, targetMin] = reminderTime.split(':').map(Number);
  if (Number.isNaN(targetHour) || Number.isNaN(targetMin)) return false;

  const now = new Date();
  const todayKey = `${profileId}:${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  try {
    if (localStorage.getItem(LAST_NOTIFIED_KEY) === todayKey) {
      return false;
    }
  } catch {
    return false;
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = targetHour * 60 + targetMin;

  // Trigger within the day once target time has arrived
  if (nowMinutes >= targetMinutes) {
    const copy = getReminderCopy(babyName, reminderType);
    const fired = fireWebNotification(copy.title, copy.body);
    if (fired) {
      try {
        localStorage.setItem(LAST_NOTIFIED_KEY, todayKey);
      } catch {
        // Ignore storage error
      }
    }
    return fired;
  }

  return false;
};

/** Generates and downloads a recurring daily .ics calendar reminder compatible with iOS, Android, and Google Calendar. */
export const downloadDailyReminderICS = (
  babyName: string,
  reminderTime: string,
  reminderType: string = 'both'
): void => {
  const [hourStr = '10', minStr = '00'] = reminderTime.split(':');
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
  const copy = getReminderCopy(babyName, reminderType);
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
    `SUMMARY:${escapeIcs(copy.title)}`,
    `DESCRIPTION:${escapeIcs(copy.body)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT0M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcs(copy.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([icsLines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `תזכורת_טעימלי_${sanitizeFilename(babyName || 'תינוק')}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
