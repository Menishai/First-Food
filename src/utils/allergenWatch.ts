/**
 * 2-hour post-exposure observation timer for newly introduced allergens.
 *
 * Device-local (persisted in localStorage like reminders, never synced to Firestore).
 * On iOS/Android native builds it also schedules a real system LocalNotification;
 * on the web PWA it displays a live countdown / check-in banner in HomeView and
 * honestly communicates that background browser notifications are not guaranteed.
 */
import type { FoodItem, Reaction } from '../types';
import { getLocalDateString, parseLocalDate } from './babyUtils';
import { isNativeApp } from '../native/platform';
import { cancelNativeAllergenWatch, scheduleNativeAllergenWatch } from '../native/notifications';

export const ALLERGEN_WATCH_STORAGE_KEY = 'teimaliAllergenWatchesV1';
export const ALLERGEN_WATCH_DURATION_MS = 2 * 60 * 60 * 1000; // 2 hours default
export const ALLERGEN_WATCH_MAX_AGE_MS = 24 * 60 * 60 * 1000; // Auto-expire stale watches after 24h
export const ALLERGEN_WATCH_ID_MIN = 100_000;
export const ALLERGEN_WATCH_ID_MAX = 999_999;
const WATCH_CHANGE_EVENT = 'teimali-allergen-watch-change';

export interface AllergenWatchEntry {
  id: string;
  profileId: string;
  foodId: string;
  foodName: string;
  foodIcon: string;
  attemptId: string;
  startedAt: number;
  checkAt: number;
  notificationId: number;
  /** Configured watch duration in minutes (120 or 180). */
  durationMinutes?: number;
  /** True when the parent disabled phone notifications for allergen watches (in-app banner stays active). */
  notificationDisabledByUser?: boolean;
  /** On native apps: true if OS notification was scheduled, false if permission denied / unavailable. */
  nativeNotificationScheduled?: boolean;
}

/**
 * Deterministic positive 32-bit notification id strictly in [100_000, 999_999],
 * completely disjoint from managed rolling reminders (10_000..89_999) and legacy 1001.
 */
export const makeAllergenWatchNotificationId = (seed: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ALLERGEN_WATCH_ID_MIN + (Math.abs(hash) % (ALLERGEN_WATCH_ID_MAX - ALLERGEN_WATCH_ID_MIN));
};

/**
 * Returns true when logging this attempt should activate the 2-hour allergen watch:
 * - Food is marked as an allergen
 * - Logged for today (not a backdated historical entry)
 * - Baby actually ate it (not an allergic reaction already, and not an untouched refusal)
 * - Food is still in early introduction or under doctor-approved re-challenge (status !== 'הושלם')
 */
export const shouldStartAllergenWatch = (
  food: Pick<FoodItem, 'isAllergen' | 'status'>,
  date: string,
  reaction: Reaction,
  today = getLocalDateString()
): boolean => {
  if (!food.isAllergen) return false;
  if (date !== today) return false;
  if (reaction === 'תגובה אלרגית' || reaction === 'סירב/ה') return false;
  return food.status !== 'הושלם';
};

/** Computes `[startedAt, checkAt]` from the logged date + optional HH:MM time. */
export const computeWatchWindow = (
  date: string,
  time: string | undefined,
  now = Date.now(),
  durationMs = ALLERGEN_WATCH_DURATION_MS
): { startedAt: number; checkAt: number } => {
  let startedAt = now;
  if (time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    const base = parseLocalDate(date);
    if (base) {
      const [h, m] = time.split(':').map(Number);
      base.setHours(h, m, 0, 0);
      const parsed = base.getTime();
      if (Number.isFinite(parsed)) {
        startedAt = Math.min(parsed, now);
      }
    }
  }
  return {
    startedAt,
    checkAt: startedAt + durationMs,
  };
};

const emitWatchChange = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(WATCH_CHANGE_EVENT));
  }
};

export const subscribeAllergenWatches = (listener: () => void): (() => void) => {
  if (typeof window === 'undefined') return () => undefined;
  const onStorage = (e: StorageEvent) => {
    if (e.key === ALLERGEN_WATCH_STORAGE_KEY || e.key === null) listener();
  };
  window.addEventListener(WATCH_CHANGE_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(WATCH_CHANGE_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
};

const isValidWatchEntry = (raw: unknown): raw is AllergenWatchEntry => {
  if (!raw || typeof raw !== 'object') return false;
  const w = raw as Record<string, unknown>;
  return (
    typeof w.id === 'string' &&
    typeof w.profileId === 'string' &&
    typeof w.foodId === 'string' &&
    typeof w.foodName === 'string' &&
    typeof w.foodIcon === 'string' &&
    typeof w.attemptId === 'string' &&
    typeof w.startedAt === 'number' &&
    Number.isFinite(w.startedAt) &&
    typeof w.checkAt === 'number' &&
    Number.isFinite(w.checkAt) &&
    typeof w.notificationId === 'number' &&
    Number.isInteger(w.notificationId)
  );
};

export const loadAllergenWatches = (now = Date.now()): AllergenWatchEntry[] => {
  try {
    const raw = localStorage.getItem(ALLERGEN_WATCH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidWatchEntry)
      .filter(w => now - w.startedAt <= ALLERGEN_WATCH_MAX_AGE_MS && w.startedAt <= now + 60_000)
      .sort((a, b) => a.checkAt - b.checkAt);
  } catch {
    return [];
  }
};

export const saveAllergenWatches = (watches: AllergenWatchEntry[]): void => {
  try {
    if (watches.length === 0) {
      localStorage.removeItem(ALLERGEN_WATCH_STORAGE_KEY);
    } else {
      localStorage.setItem(ALLERGEN_WATCH_STORAGE_KEY, JSON.stringify(watches));
    }
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
  emitWatchChange();
};

export const getProfileAllergenWatches = (profileId: string, now = Date.now()): AllergenWatchEntry[] =>
  loadAllergenWatches(now).filter(w => w.profileId === profileId);

export interface StartWatchInput {
  profileId: string;
  babyName?: string;
  food: Pick<FoodItem, 'id' | 'name' | 'icon' | 'isAllergen' | 'status'>;
  attemptId: string;
  date: string;
  time?: string;
  reaction: Reaction;
  /** Respects user preference (`notificationPrefs.allergenWatch.enabled`); defaults to true. */
  enabled?: boolean;
  /** Watch length in minutes (120 or 180); defaults to 120. */
  durationMinutes?: 120 | 180;
  /** Hide baby name and allergen name on the lock screen notification. */
  privateLockScreen?: boolean;
  now?: number;
  today?: string;
}

/**
 * Starts an allergen observation watch if eligible (or clears any active watch for
 * this food if the logged reaction is allergic). Returns the created watch or null.
 */
export const maybeStartAllergenWatch = (input: StartWatchInput): AllergenWatchEntry | null => {
  const now = input.now ?? Date.now();
  const today = input.today ?? getLocalDateString();

  if (input.reaction === 'תגובה אלרגית') {
    clearAllergenWatchesForFood(input.profileId, input.food.id);
    return null;
  }

  if (!shouldStartAllergenWatch(input.food, input.date, input.reaction, today)) {
    return null;
  }

  const phoneNotificationEnabled = input.enabled !== false;
  const durationMinutes = input.durationMinutes === 180 ? 180 : 120;
  const durationMs = durationMinutes * 60 * 1000;
  const { startedAt, checkAt } = computeWatchWindow(input.date, input.time, now, durationMs);
  const id = `watch-${input.attemptId}`;
  const notificationId = makeAllergenWatchNotificationId(`${input.profileId}:${input.food.id}:${input.attemptId}`);

  const existing = loadAllergenWatches(now);
  const replaced = existing.filter(w => w.profileId === input.profileId && w.foodId === input.food.id);
  for (const old of replaced) {
    void cancelNativeAllergenWatch(old.notificationId);
  }

  const entry: AllergenWatchEntry = {
    id,
    profileId: input.profileId,
    foodId: input.food.id,
    foodName: input.food.name,
    foodIcon: input.food.icon,
    attemptId: input.attemptId,
    startedAt,
    checkAt,
    notificationId,
    durationMinutes,
    ...(phoneNotificationEnabled ? {} : { notificationDisabledByUser: true }),
  };

  const next = [...existing.filter(w => !(w.profileId === input.profileId && w.foodId === input.food.id)), entry];
  saveAllergenWatches(next);
  if (isNativeApp() && phoneNotificationEnabled) {
    void scheduleNativeAllergenWatch(notificationId, checkAt, input.food.name, input.babyName, {
      privateLockScreen: input.privateLockScreen,
      durationMinutes,
    }).then(scheduled => {
      const latest = loadAllergenWatches();
      if (!latest.some(w => w.id === entry.id)) {
        // Watch was undone/deleted/cleared while native scheduling was in flight -> cancel the OS notification!
        if (scheduled) {
          void cancelNativeAllergenWatch(notificationId);
        }
        return;
      }
      saveAllergenWatches(
        latest.map(w => (w.id === entry.id ? { ...w, nativeNotificationScheduled: scheduled } : w))
      );
    });
  }
  return entry;
};

export const dismissAllergenWatch = (watchId: string): void => {
  const existing = loadAllergenWatches();
  const target = existing.find(w => w.id === watchId);
  if (!target) return;
  void cancelNativeAllergenWatch(target.notificationId);
  saveAllergenWatches(existing.filter(w => w.id !== watchId));
};

export const clearAllergenWatchesForAttempt = (attemptId: string): void => {
  const existing = loadAllergenWatches();
  const removed = existing.filter(w => w.attemptId === attemptId);
  if (removed.length === 0) return;
  for (const w of removed) void cancelNativeAllergenWatch(w.notificationId);
  saveAllergenWatches(existing.filter(w => w.attemptId !== attemptId));
};

export const clearAllergenWatchesForFood = (profileId: string, foodId: string): void => {
  const existing = loadAllergenWatches();
  const removed = existing.filter(w => w.profileId === profileId && w.foodId === foodId);
  if (removed.length === 0) return;
  for (const w of removed) void cancelNativeAllergenWatch(w.notificationId);
  saveAllergenWatches(existing.filter(w => !(w.profileId === profileId && w.foodId === foodId)));
};

/**
 * Cancels scheduled native phone notifications for any currently active allergen watch on
 * this profile while keeping the in-app Home safety banners intact.
 */
export const disablePhoneNotificationsForProfileWatches = (profileId: string): void => {
  const existing = loadAllergenWatches();
  let changed = false;
  const next = existing.map(w => {
    if (w.profileId !== profileId) return w;
    void cancelNativeAllergenWatch(w.notificationId);
    if (w.notificationDisabledByUser && w.nativeNotificationScheduled === false) return w;
    changed = true;
    return { ...w, notificationDisabledByUser: true, nativeNotificationScheduled: false };
  });
  if (changed) saveAllergenWatches(next);
};

/** Formats remaining ms as concise Hebrew time (e.g. "שעה ו-42 דקות", "25 דקות"). */
export const formatRemainingWatchTime = (remainingMs: number): string => {
  const totalMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return mins === 1 ? 'דקה אחת' : `${mins} דקות`;
  if (mins === 0) return hours === 1 ? 'שעה אחת' : `${hours} שעות`;
  const hText = hours === 1 ? 'שעה' : `${hours} שעות`;
  const mText = mins === 1 ? 'דקה' : `${mins} דקות`;
  return `${hText} ו-${mText}`;
};

export const formatClockHHMM = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
