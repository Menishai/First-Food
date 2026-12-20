/**
 * Pure, deterministic smart notification scheduler for TeimaLI.
 *
 * Key safety & platform invariants:
 * 1. Two-parent iron overdose safety: supplement notifications NEVER assume the dose
 *    was not given — they always instruct checking the diary first to prevent double dosing.
 * 2. Rolling up-to-14-day window within Apple's 64-notification ceiling (`<= 52` managed
 *    slots across all profiles, leaving room for active allergen watches + test alerts).
 * 3. No silent expiry: the last notification of each rolling stream explicitly prompts
 *    the parent to open TeimaLI to renew reminders for the next two weeks.
 * 4. Strict disjoint notification ID ranges:
 *    - Legacy `1001` is cancelled on reconcile.
 *    - Managed rolling reminders live strictly inside `10_000..89_999`.
 *    - Allergen observation watches live strictly inside `100_000..999_999`.
 * 5. Age-aware supplement gating: Vitamin D stops at 12 months, Iron runs 4–18 months,
 *    preemies (< 37w) receive explicit doctor/Tipat Halav guidance.
 * 6. Lock-screen privacy mode: hides baby name & specific food/supplement names when enabled.
 */
import type { NotificationPreferences, Profile } from '../types';
import { getBabyAgeInMonths, getLocalDateString } from './babyUtils';
import { getSupplementPlan } from './insights';

export const LEGACY_DAILY_REMINDER_ID = 1001;
export const MANAGED_ID_MIN = 10_000;
export const MANAGED_ID_MAX = 89_999;
export const MAX_MANAGED_NOTIFICATIONS = 52;
export const MAX_ROLLING_WINDOW_DAYS = 14;

export type NotificationChannelId = 'teimali_safety' | 'teimali_supplements' | 'teimali_routine';

export type ManagedStreamKind =
  | 'daily-feeding'
  | 'supplements-combined'
  | 'supplement-iron'
  | 'supplement-vitd';

export interface ScheduledManagedNotification {
  id: number;
  profileId: string;
  kind: ManagedStreamKind;
  channelId: NotificationChannelId;
  date: string;
  time: string;
  atMs: number;
  title: string;
  body: string;
  isWindowFinal?: boolean;
}

export interface ResolvedNotificationPrefs {
  privateLockScreen: boolean;
  supplements: {
    enabled: boolean;
    time: string;
    split: boolean;
    vitaminDTime: string;
    skipIfLoggedToday: boolean;
    preemieEarlyIron: boolean;
  };
  dailyFeeding: {
    enabled: boolean;
    time: string;
    type: 'both' | 'tastes' | 'log';
    skipIfLoggedToday: boolean;
  };
  allergenWatch: {
    enabled: boolean;
    durationMinutes: 120 | 180;
  };
}

const VALID_HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Normalizes a profile's notification prefs with seamless backward migration from legacy `reminder*` fields. */
export const resolveNotificationPrefs = (
  profile?: Pick<Profile, 'notificationPrefs' | 'reminderEnabled' | 'reminderTime' | 'reminderType'>
): ResolvedNotificationPrefs => {
  const np: NotificationPreferences | undefined = profile?.notificationPrefs;
  const legacyType =
    profile?.reminderType === 'tastes' || profile?.reminderType === 'log' || profile?.reminderType === 'both'
      ? profile.reminderType
      : 'both';
  const legacyTime = profile?.reminderTime && VALID_HHMM.test(profile.reminderTime) ? profile.reminderTime : '10:00';

  return {
    privateLockScreen: Boolean(np?.privateLockScreen),
    supplements: {
      enabled: Boolean(np?.supplements?.enabled),
      time: np?.supplements?.time && VALID_HHMM.test(np.supplements.time) ? np.supplements.time : '19:00',
      split: Boolean(np?.supplements?.split),
      vitaminDTime:
        np?.supplements?.vitaminDTime && VALID_HHMM.test(np.supplements.vitaminDTime)
          ? np.supplements.vitaminDTime
          : '09:00',
      skipIfLoggedToday: np?.supplements?.skipIfLoggedToday ?? true,
      preemieEarlyIron: Boolean(np?.supplements?.preemieEarlyIron),
    },
    dailyFeeding: np?.dailyFeeding
      ? {
          enabled: Boolean(np.dailyFeeding.enabled),
          time: VALID_HHMM.test(np.dailyFeeding.time) ? np.dailyFeeding.time : '10:00',
          type: np.dailyFeeding.type,
          skipIfLoggedToday: np.dailyFeeding.skipIfLoggedToday ?? true,
        }
      : {
          enabled: Boolean(profile?.reminderEnabled),
          time: legacyTime,
          type: legacyType,
          skipIfLoggedToday: true,
        },
    allergenWatch: {
      enabled: np?.allergenWatch?.enabled ?? true,
      durationMinutes: np?.allergenWatch?.durationMinutes === 180 ? 180 : 120,
    },
  };
};

export interface SupplementReminderAgeStatus {
  vitaminD: boolean;
  iron: boolean;
  isPreemie: boolean;
  /** 'hidden' if parent hid supplements; 'completed-18m' if >= 18m; 'iron-only-12m' if 12-17m; 'vitd-only-under-4m' if <4m. */
  statusCode: 'both' | 'iron-only-12m' | 'vitd-only-under-4m' | 'completed-18m' | 'hidden' | 'no-birthdate';
  note: string;
}

export const getSupplementReminderAgeStatus = (
  profile: Pick<Profile, 'birthDate' | 'gestationalWeeks' | 'supplementsHidden' | 'notificationPrefs'>,
  now: Date = new Date(),
  preemieEarlyIronOverride?: boolean
): SupplementReminderAgeStatus => {
  const isPreemie = Boolean(profile.gestationalWeeks && profile.gestationalWeeks < 37);
  const preemieEarlyIron =
    preemieEarlyIronOverride ?? Boolean(profile.notificationPrefs?.supplements?.preemieEarlyIron);

  if (profile.supplementsHidden) {
    return {
      vitaminD: false,
      iron: false,
      isPreemie,
      statusCode: 'hidden',
      note: 'כרטיס התוספים מוסתר בפרופיל — תזכורות התוספים מושהות.',
    };
  }

  if (!profile.birthDate) {
    return {
      vitaminD: true,
      iron: true,
      isPreemie,
      statusCode: 'no-birthdate',
      note: isPreemie
        ? 'לפגים — מועד ההתחלה והמינון לברזל וויטמין D נקבעים אישית ע״י רופא הילדים וטיפת חלב.'
        : 'הגדירו תאריך לידה בפרופיל להתאמה אוטומטית של גילאי ויטמין D וברזל.',
    };
  }

  const plan = getSupplementPlan(profile.birthDate, now);
  const months = getBabyAgeInMonths(profile.birthDate, now) ?? 0;

  if (!plan) {
    return {
      vitaminD: false,
      iron: false,
      isPreemie,
      statusCode: 'completed-18m',
      note: 'מעל גיל 18 חודשים — הסתיימה המלצת התוספים השגרתית (משרד הבריאות) והתזכורת הושהתה אוטומטית.',
    };
  }

  if (plan.iron && !plan.vitaminD) {
    return {
      vitaminD: false,
      iron: true,
      isPreemie,
      statusCode: 'iron-only-12m',
      note: isPreemie
        ? 'מעל גיל שנה — מתמקדים בברזל בלבד (לפגים לפי הנחיית רופא/טיפת חלב).'
        : 'מעל גיל שנה — ויטמין D הסתיים והתזכורת מתמקדת בברזל בלבד (עד גיל 18 חודשים).',
    };
  }

  if (plan.vitaminD && !plan.iron) {
    if (isPreemie && preemieEarlyIron) {
      return {
        vitaminD: true,
        iron: true,
        isPreemie,
        statusCode: 'both',
        note: 'פג/ית מתחת לגיל 4 חודשים — כולל ברזל מוקדם לפי הנחיית הרופא / טיפת חלב.',
      };
    }
    return {
      vitaminD: true,
      iron: false,
      isPreemie,
      statusCode: 'vitd-only-under-4m',
      note: isPreemie
        ? 'לפגים — מועד התחלת הברזל והמינון נקבעים אישית ע״י רופא הילדים וטיפת חלב.'
        : `ויטמין D בלבד כרגע (גיל ${months} חודשים; ברזל מצטרף אוטומטית בגיל 4 חודשים).`,
    };
  }

  return {
    vitaminD: true,
    iron: true,
    isPreemie,
    statusCode: 'both',
    note: isPreemie
      ? 'לפגים — המינון ומועד ההתחלה לברזל וויטמין D נקבעים אישית ע״י רופא הילדים וטיפת חלב.'
      : 'מותאם אוטומטית לגיל: ויטמין D עד גיל שנה, ברזל מגיל 4 עד 18 חודשים.',
  };
};

/**
 * Two-parent safe supplement copy: NEVER assumes the supplement hasn't been given yet,
 * explicitly reminding parents to check the diary to prevent accidental double iron dosing.
 */
export const getSupplementNotificationCopy = (
  babyName: string,
  target: 'both' | 'iron' | 'vitaminD',
  privateLockScreen = false
): { title: string; body: string } => {
  if (privateLockScreen) {
    return {
      title: 'טעימלי — תזכורת תוספים 💊',
      body: 'בדקו ביומן אם כבר סומנו התוספים להיום (למניעת מתן כפול).',
    };
  }

  const name = babyName.trim() || 'התינוק/ת';
  if (target === 'iron') {
    return {
      title: `תזכורת ברזל ל${name} 🩸`,
      body: 'בדקו ביומן אם כבר ניתן היום ברזל (למניעת מתן כפול). רצוי להרחיק ממוצרי חלב.',
    };
  }
  if (target === 'vitaminD') {
    return {
      title: `תזכורת ויטמין D ל${name} ☀️`,
      body: 'בדקו ביומן אם כבר ניתן היום ויטמין D (למניעת מתן כפול).',
    };
  }
  return {
    title: `תזכורת תוספים ל${name} 💊`,
    body: 'בדקו ביומן אם כבר ניתנו היום ברזל וויטמין D (למניעת מתן כפול).',
  };
};

export const getDailyFeedingNotificationCopy = (
  babyName: string,
  type: 'both' | 'tastes' | 'log',
  privateLockScreen = false
): { title: string; body: string } => {
  if (privateLockScreen) {
    return {
      title: 'טעימלי — תזכורת יומית 🥄',
      body: 'פתחו את טעימלי לצפייה בהמלצה להיום או לתיעוד ביומן.',
    };
  }
  const name = babyName.trim() || 'התינוק/ת';
  if (type === 'tastes') {
    return {
      title: `טעימלי — זמן טעימה ל${name}! 🥄`,
      body: 'היכנסו לטעימלי כדי לבחור את הטעימה המומלצת להיום.',
    };
  }
  if (type === 'log') {
    return {
      title: `טעימלי — תזכורת תיעוד ל${name} 📝`,
      body: 'טעמתם משהו היום? תעדו את הטעימה והתגובה ביומן.',
    };
  }
  return {
    title: `טעימלי — תזכורת טעימות יומית 🍎`,
    body: `זמן להציע ל${name} טעימה או לתעד את הטעימות של היום ביומן.`,
  };
};

const RENEWAL_SUFFIX = ' (פתחו את טעימלי כדי להמשיך לקבל תזכורות)';

interface DailyStreamSpec {
  profileId: string;
  profileSlot: number;
  kind: ManagedStreamKind;
  offsetBase: number;
  channelId: NotificationChannelId;
  time: string;
  title: string;
  body: string;
  skipToday: boolean;
  /** Optional narrowed copy for Day 0 only (e.g. vitamin D already given today, iron still pending). */
  todayOverride?: { title: string; body: string };
  /** Optional per-day resolver for supplement streams so 12m/18m cutoffs apply mid-window. */
  resolveForDay?: (dayDate: Date) => { title: string; body: string } | null;
}

const buildLocalDateTimeMs = (
  baseDate: Date,
  addDays: number,
  hhmm: string
): { date: string; atMs: number; localDate: Date } => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + addDays, h, m, 0, 0);
  return {
    date: getLocalDateString(d),
    atMs: d.getTime(),
    localDate: d,
  };
};

/**
 * Builds the complete reconciled schedule of managed rolling notifications across ALL
 * profiles, strictly staying within `10_000..89_999` and `<= MAX_MANAGED_NOTIFICATIONS` (52)
 * so Apple's 64-notification limit is respected with safety margin for allergen watches.
 */
export const buildManagedNotificationSchedule = (
  profiles: Profile[],
  nowMs = Date.now()
): ScheduledManagedNotification[] => {
  const nowDate = new Date(nowMs);
  const today = getLocalDateString(nowDate);

  // Deterministic profile slot assignment (sorted by profile.id) prevents cross-profile ID collisions.
  const orderedProfiles = [...profiles].sort((a, b) => a.id.localeCompare(b.id)).slice(0, 80);
  const streams: DailyStreamSpec[] = [];

  for (let profileSlot = 0; profileSlot < orderedProfiles.length; profileSlot++) {
    const profile = orderedProfiles[profileSlot];
    const prefs = resolveNotificationPrefs(profile);
    const todaySupp = profile.supplementLog?.[today];

    // 1. Supplements stream(s): unified by default, optional split into Iron + Vitamin D.
    if (prefs.supplements.enabled) {
      const ageStatus = getSupplementReminderAgeStatus(profile, nowDate, prefs.supplements.preemieEarlyIron);
      const needsIron = ageStatus.iron;
      const needsVitD = ageStatus.vitaminD;
      const dayPlanFor = (dayDate: Date) => {
        const p = getSupplementPlan(profile.birthDate, dayDate);
        if (!p) return null;
        return {
          vitaminD: p.vitaminD,
          iron: p.iron || (ageStatus.isPreemie && prefs.supplements.preemieEarlyIron),
        };
      };

      if (needsIron && needsVitD && prefs.supplements.split) {
        const ironCopy = getSupplementNotificationCopy(profile.name, 'iron', prefs.privateLockScreen);
        streams.push({
          profileId: profile.id,
          profileSlot,
          kind: 'supplement-iron',
          offsetBase: 200,
          channelId: 'teimali_supplements',
          time: prefs.supplements.time,
          title: ironCopy.title,
          body: ironCopy.body,
          skipToday: prefs.supplements.skipIfLoggedToday && Boolean(todaySupp?.iron),
          resolveForDay: profile.birthDate
            ? (dayDate) => (dayPlanFor(dayDate)?.iron ? ironCopy : null)
            : undefined,
        });

        const vitDCopy = getSupplementNotificationCopy(profile.name, 'vitaminD', prefs.privateLockScreen);
        streams.push({
          profileId: profile.id,
          profileSlot,
          kind: 'supplement-vitd',
          offsetBase: 300,
          channelId: 'teimali_supplements',
          time: prefs.supplements.vitaminDTime,
          title: vitDCopy.title,
          body: vitDCopy.body,
          skipToday: prefs.supplements.skipIfLoggedToday && Boolean(todaySupp?.vitaminD),
          resolveForDay: profile.birthDate
            ? (dayDate) => (dayPlanFor(dayDate)?.vitaminD ? vitDCopy : null)
            : undefined,
        });
      } else if (needsIron || needsVitD) {
        const target = needsIron && needsVitD ? 'both' : needsIron ? 'iron' : 'vitaminD';
        const copy = getSupplementNotificationCopy(profile.name, target, prefs.privateLockScreen);
        const ironDone = !needsIron || Boolean(todaySupp?.iron);
        const vitDDone = !needsVitD || Boolean(todaySupp?.vitaminD);
        const allDoneToday = ironDone && vitDDone;

        // If unified (both) and only ONE was already ticked today, narrow Day 0 copy to the remaining one!
        let todayOverride: { title: string; body: string } | undefined;
        if (target === 'both' && prefs.supplements.skipIfLoggedToday && !allDoneToday) {
          if (vitDDone && !ironDone) {
            todayOverride = getSupplementNotificationCopy(profile.name, 'iron', prefs.privateLockScreen);
          } else if (ironDone && !vitDDone) {
            todayOverride = getSupplementNotificationCopy(profile.name, 'vitaminD', prefs.privateLockScreen);
          }
        }

        streams.push({
          profileId: profile.id,
          profileSlot,
          kind: target === 'iron' ? 'supplement-iron' : target === 'vitaminD' ? 'supplement-vitd' : 'supplements-combined',
          offsetBase: 200,
          channelId: 'teimali_supplements',
          time: prefs.supplements.time,
          title: copy.title,
          body: copy.body,
          skipToday: prefs.supplements.skipIfLoggedToday && allDoneToday,
          todayOverride,
          resolveForDay: profile.birthDate
            ? (dayDate) => {
                const p = dayPlanFor(dayDate);
                if (!p) return null;
                const dayTarget = p.iron && p.vitaminD ? 'both' : p.iron ? 'iron' : 'vitaminD';
                return getSupplementNotificationCopy(profile.name, dayTarget, prefs.privateLockScreen);
              }
            : undefined,
        });
      }
    }

    // 2. Daily feeding / taste-log reminder stream.
    if (prefs.dailyFeeding.enabled) {
      const loggedAnyToday = profile.foods.some(f => f.attempts.some(a => a.date === today));
      const skipToday =
        prefs.dailyFeeding.skipIfLoggedToday && prefs.dailyFeeding.type === 'log' && loggedAnyToday;
      const copy = getDailyFeedingNotificationCopy(profile.name, prefs.dailyFeeding.type, prefs.privateLockScreen);

      streams.push({
        profileId: profile.id,
        profileSlot,
        kind: 'daily-feeding',
        offsetBase: 100,
        channelId: 'teimali_routine',
        time: prefs.dailyFeeding.time,
        title: copy.title,
        body: copy.body,
        skipToday,
      });
    }
  }

  if (streams.length === 0) return [];

  const windowDays = Math.max(1, Math.min(MAX_ROLLING_WINDOW_DAYS, Math.floor(MAX_MANAGED_NOTIFICATIONS / streams.length)));
  const scheduled: ScheduledManagedNotification[] = [];

  for (const stream of streams) {
    const baseId = MANAGED_ID_MIN + stream.profileSlot * 1_000 + stream.offsetBase;
    const streamItems: ScheduledManagedNotification[] = [];

    // Try up to `windowDays + 1` days so skipping today (already logged / time passed) still yields `windowDays` future alerts.
    for (let dayOffset = 0; dayOffset <= windowDays && streamItems.length < windowDays; dayOffset++) {
      if (dayOffset === 0 && stream.skipToday) continue;
      const { date, atMs, localDate } = buildLocalDateTimeMs(nowDate, dayOffset, stream.time);
      if (atMs <= nowMs + 5_000) continue;

      const resolvedDayCopy =
        dayOffset === 0 && stream.todayOverride
          ? stream.todayOverride
          : stream.resolveForDay
            ? stream.resolveForDay(localDate)
            : { title: stream.title, body: stream.body };
      if (!resolvedDayCopy) continue;

      const id = baseId + streamItems.length;
      if (id < MANAGED_ID_MIN || id > MANAGED_ID_MAX) continue;

      streamItems.push({
        id,
        profileId: stream.profileId,
        kind: stream.kind,
        channelId: stream.channelId,
        date,
        time: stream.time,
        atMs,
        title: resolvedDayCopy.title,
        body: resolvedDayCopy.body,
      });
    }

    if (streamItems.length > 0) {
      const last = streamItems[streamItems.length - 1];
      last.isWindowFinal = true;
      last.body = `${last.body}${RENEWAL_SUFFIX}`;
      scheduled.push(...streamItems);
    }
  }

  return scheduled.sort((a, b) => a.atMs - b.atMs || a.id - b.id).slice(0, MAX_MANAGED_NOTIFICATIONS);
};

/** Compact Hebrew summary of active notifications for ProfilePanel card. */
export const summarizeActiveNotifications = (profile?: Profile): string => {
  if (!profile) return 'כבוי כרגע';
  const prefs = resolveNotificationPrefs(profile);
  const parts: string[] = [];

  if (prefs.supplements.enabled) {
    const age = getSupplementReminderAgeStatus(profile);
    if (age.iron && age.vitaminD) {
      parts.push(
        prefs.supplements.split
          ? `ברזל ${prefs.supplements.time} · ויטמין D ${prefs.supplements.vitaminDTime}`
          : `תוספים ${prefs.supplements.time}`
      );
    } else if (age.iron) {
      parts.push(`ברזל ${prefs.supplements.time}`);
    } else if (age.vitaminD) {
      parts.push(`ויטמין D ${prefs.supplements.time}`);
    }
  }

  if (prefs.dailyFeeding.enabled) {
    parts.push(`טעימות ${prefs.dailyFeeding.time}`);
  }

  if (prefs.allergenWatch.enabled) {
    parts.push(`מעקב אלרגן (${prefs.allergenWatch.durationMinutes === 180 ? '3 שעות' : '2 שעות'})`);
  }

  return parts.length > 0 ? parts.join(' · ') : 'כבוי כרגע';
};
