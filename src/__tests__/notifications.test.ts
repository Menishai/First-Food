import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initialFoods } from '../data';
import type { FoodItem, NotificationPreferences, Profile } from '../types';
import {
  buildManagedNotificationSchedule,
  getDailyFeedingNotificationCopy,
  getSupplementNotificationCopy,
  getSupplementReminderAgeStatus,
  LEGACY_DAILY_REMINDER_ID,
  MANAGED_ID_MAX,
  MANAGED_ID_MIN,
  MAX_MANAGED_NOTIFICATIONS,
  MAX_ROLLING_WINDOW_DAYS,
  resolveNotificationPrefs,
  summarizeActiveNotifications,
} from '../utils/notificationScheduler';
import {
  ALLERGEN_WATCH_ID_MAX,
  ALLERGEN_WATCH_ID_MIN,
  ALLERGEN_WATCH_STORAGE_KEY,
  disablePhoneNotificationsForProfileWatches,
  dismissAllergenWatch,
  getProfileAllergenWatches,
  makeAllergenWatchNotificationId,
  maybeStartAllergenWatch,
} from '../utils/allergenWatch';
import { checkAndTriggerWebReminders } from '../utils/reminderUtils';
import { sanitizeImportedProfile, sanitizeNotificationPrefs } from '../utils/security';
import { fromCloudProfile, mergeCloudProfiles, toCloudProfile } from '../cloud/model';
import { hashToNav, navToHash } from '../utils/navigation';
import * as nativePlatform from '../native/platform';
import {
  ANDROID_NOTIFICATION_CHANNELS,
  reconcileNativeNotifications,
  scheduleNativeAllergenWatch,
} from '../native/notifications';

const mockLocalNotifications = {
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  createChannel: vi.fn(),
  getPending: vi.fn(),
  cancel: vi.fn(),
  schedule: vi.fn(),
};

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: mockLocalNotifications,
}));

const cloneFoods = (): FoodItem[] => initialFoods.map(f => ({ ...f, attempts: [] }));

const makeProfile = (overrides: Partial<Profile> = {}): Profile => ({
  id: overrides.id ?? 'p-noa',
  name: overrides.name ?? 'נועה',
  birthDate: overrides.birthDate ?? '2026-04-20', // 8 months old on 2026-12-20
  sex: overrides.sex ?? 'girl',
  foods: overrides.foods ?? cloneFoods(),
  ...overrides,
});

const installMemoryStorage = () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
};

// Fixed reference timestamp: 2026-12-20 08:00 local time
const NOW_DATE = new Date(2026, 11, 20, 8, 0, 0);
const NOW_MS = NOW_DATE.getTime();
const TODAY = '2026-12-20';

describe('Smart Notifications — Phase 1', () => {
  beforeEach(() => {
    installMemoryStorage();
    vi.restoreAllMocks();
    mockLocalNotifications.checkPermissions.mockReset();
    mockLocalNotifications.requestPermissions.mockReset();
    mockLocalNotifications.createChannel.mockReset();
    mockLocalNotifications.getPending.mockReset();
    mockLocalNotifications.cancel.mockReset();
    mockLocalNotifications.schedule.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Preferences resolution, legacy migration & sanitization', () => {
    it('keeps routine notifications opt-in by default while keeping allergen watch enabled', () => {
      const prefs = resolveNotificationPrefs(makeProfile());
      expect(prefs.privateLockScreen).toBe(false);
      expect(prefs.supplements.enabled).toBe(false);
      expect(prefs.supplements.split).toBe(false);
      expect(prefs.supplements.skipIfLoggedToday).toBe(true);
      expect(prefs.dailyFeeding.enabled).toBe(false);
      expect(prefs.allergenWatch.enabled).toBe(true);
      expect(prefs.allergenWatch.durationMinutes).toBe(120);
    });

    it('seamlessly migrates legacy reminderEnabled/reminderTime/reminderType', () => {
      const prefs = resolveNotificationPrefs(
        makeProfile({
          reminderEnabled: true,
          reminderTime: '11:30',
          reminderType: 'log',
        })
      );
      expect(prefs.dailyFeeding.enabled).toBe(true);
      expect(prefs.dailyFeeding.time).toBe('11:30');
      expect(prefs.dailyFeeding.type).toBe('log');
      expect(prefs.dailyFeeding.skipIfLoggedToday).toBe(true);
    });

    it('sanitizes notificationPrefs and rejects malformed times or unsupported values', () => {
      const cleaned = sanitizeNotificationPrefs({
        privateLockScreen: true,
        supplements: {
          enabled: true,
          time: '99:99',
          split: true,
          vitaminDTime: '08:15',
          skipIfLoggedToday: false,
        },
        dailyFeeding: {
          enabled: true,
          time: '09:45',
          type: 'bogus',
        },
        allergenWatch: {
          enabled: false,
          durationMinutes: 999,
        },
      });
      expect(cleaned).toEqual({
        privateLockScreen: true,
        supplements: {
          enabled: true,
          time: '19:00',
          split: true,
          vitaminDTime: '08:15',
          skipIfLoggedToday: false,
        },
        dailyFeeding: {
          enabled: true,
          time: '09:45',
          type: 'both',
        },
        allergenWatch: {
          enabled: false,
          durationMinutes: 120,
        },
      });

      const imported = sanitizeImportedProfile(
        {
          id: 'p1',
          name: 'נועה',
          foods: [],
          notificationPrefs: {
            privateLockScreen: true,
            allergenWatch: { enabled: true, durationMinutes: 180 },
          },
        },
        initialFoods
      );
      expect(imported?.notificationPrefs?.privateLockScreen).toBe(true);
      expect(imported?.notificationPrefs?.allergenWatch?.durationMinutes).toBe(180);
    });
  });

  describe('2. Cloud sync preserves device-local notificationPrefs', () => {
    it('never uploads notificationPrefs to Firestore and preserves local prefs across cloud merges', () => {
      const localPrefs: NotificationPreferences = {
        privateLockScreen: true,
        supplements: { enabled: true, time: '18:30', split: true, vitaminDTime: '08:30', skipIfLoggedToday: true },
        dailyFeeding: { enabled: true, time: '10:15', type: 'log', skipIfLoggedToday: true },
        allergenWatch: { enabled: true, durationMinutes: 180 },
      };

      const localProfile = makeProfile({
        notificationPrefs: localPrefs,
        supplementLog: { [TODAY]: { vitaminD: true, at: 1_000 } },
      });

      const cloudDoc = toCloudProfile(localProfile);
      expect('notificationPrefs' in cloudDoc).toBe(false);

      // Partner on another device updates supplementLog (marks iron as given)
      const partnerCloud = toCloudProfile(
        makeProfile({
          supplementLog: { [TODAY]: { vitaminD: true, iron: true, at: 2_000 } },
        })
      );

      const mergedCloud = mergeCloudProfiles(cloudDoc, partnerCloud);
      const hydrated = fromCloudProfile(mergedCloud, localProfile);

      expect(hydrated.supplementLog?.[TODAY]?.iron).toBe(true);
      expect(hydrated.notificationPrefs).toEqual(localPrefs);
    });

    it('merges per-supplement timestamps (ironAt / vitaminDAt) independently and commutatively across two parents', () => {
      const t0810 = new Date(2026, 11, 20, 8, 10, 0).getTime();
      const t1200 = new Date(2026, 11, 20, 12, 0, 0).getTime();
      const t1400 = new Date(2026, 11, 20, 14, 0, 0).getTime();

      // Parent A ticks Iron at 08:10 offline
      const parentA = toCloudProfile(
        makeProfile({
          supplementLog: { [TODAY]: { iron: true, ironAt: t0810, at: t0810 } },
        })
      );
      // Parent B ticks Vitamin D at 12:00 offline
      const parentB = toCloudProfile(
        makeProfile({
          supplementLog: { [TODAY]: { vitaminD: true, vitaminDAt: t1200, at: t1200 } },
        })
      );

      const ab = mergeCloudProfiles(parentA, parentB);
      const ba = mergeCloudProfiles(parentB, parentA);
      expect(ab.supplementLog?.[TODAY]).toEqual(ba.supplementLog?.[TODAY]);
      expect(ab.supplementLog?.[TODAY]).toMatchObject({
        iron: true,
        ironAt: t0810,
        vitaminD: true,
        vitaminDAt: t1200,
      });

      // Parent B later un-ticks Vitamin D at 14:00 -> Iron MUST stay ticked at 08:10!
      const parentBUntick = toCloudProfile(
        makeProfile({
          supplementLog: {
            [TODAY]: { iron: true, ironAt: t0810, vitaminDAt: t1400, at: t1400 },
          },
        })
      );
      const afterUntick = mergeCloudProfiles(ab, parentBUntick);
      expect(afterUntick.supplementLog?.[TODAY]?.iron).toBe(true);
      expect(afterUntick.supplementLog?.[TODAY]?.ironAt).toBe(t0810);
      expect(afterUntick.supplementLog?.[TODAY]?.vitaminD).toBeUndefined();
      expect(afterUntick.supplementLog?.[TODAY]?.vitaminDAt).toBe(t1400);
    });

    it('preserves exact ironAt when merging with an older app version that only writes day-level `at`', () => {
      const t0810 = new Date(2026, 11, 20, 8, 10, 0).getTime();
      const t1200 = new Date(2026, 11, 20, 12, 0, 0).getTime();

      const modern = toCloudProfile(
        makeProfile({
          supplementLog: { [TODAY]: { iron: true, ironAt: t0810, at: t0810 } },
        })
      );
      // Older app version ticks Vitamin D at 12:00 and drops ironAt/vitaminDAt
      const legacy = toCloudProfile(
        makeProfile({
          supplementLog: { [TODAY]: { iron: true, vitaminD: true, at: t1200 } },
        })
      );

      const m1 = mergeCloudProfiles(modern, legacy);
      const m2 = mergeCloudProfiles(legacy, modern);
      expect(m1.supplementLog?.[TODAY]).toEqual(m2.supplementLog?.[TODAY]);
      expect(m1.supplementLog?.[TODAY]?.iron).toBe(true);
      expect(m1.supplementLog?.[TODAY]?.ironAt).toBe(t0810);
      expect(m1.supplementLog?.[TODAY]?.vitaminD).toBe(true);

      // If legacy genuinely un-ticked iron at 12:00, the un-tick still wins
      const legacyUntick = toCloudProfile(
        makeProfile({
          supplementLog: { [TODAY]: { vitaminD: true, at: t1200 } },
        })
      );
      const afterLegacyUntick = mergeCloudProfiles(modern, legacyUntick);
      expect(afterLegacyUntick.supplementLog?.[TODAY]?.iron).toBeUndefined();
      expect(afterLegacyUntick.supplementLog?.[TODAY]?.vitaminD).toBe(true);
    });

    it('syncs earlyIronPrescribed across parents via cloud profile metadata (LWW)', () => {
      const mom = toCloudProfile(
        makeProfile({
          birthDate: '2026-11-01',
          gestationalWeeks: 33,
          earlyIronPrescribed: true,
          metaUpdatedAt: 2_000,
        })
      );
      const dad = toCloudProfile(
        makeProfile({
          birthDate: '2026-11-01',
          gestationalWeeks: 33,
          metaUpdatedAt: 1_000,
        })
      );
      expect(mom.earlyIronPrescribed).toBe(true);
      const merged = fromCloudProfile(mergeCloudProfiles(mom, dad));
      expect(merged.earlyIronPrescribed).toBe(true);
    });
  });

  describe('3. Two-parent iron overdose safety copy & lock-screen privacy', () => {
    it('always instructs parents to check the diary to avoid double dosing', () => {
      for (const target of ['both', 'iron', 'vitaminD'] as const) {
        const normal = getSupplementNotificationCopy('נועה', target, false);
        expect(normal.body).toContain('בדקו ביומן');
        expect(normal.body).toContain('מתן כפול');

        const privateCopy = getSupplementNotificationCopy('נועה', target, true);
        expect(privateCopy.body).toContain('בדקו ביומן');
        expect(privateCopy.body).toContain('מתן כפול');
        expect(privateCopy.title).not.toContain('נועה');
        expect(privateCopy.body).not.toContain('נועה');
        expect(privateCopy.title).not.toContain('ברזל');
        expect(privateCopy.body).not.toContain('ברזל');
      }
    });

    it('hides baby name in daily feeding copy when lock-screen privacy is enabled', () => {
      const priv = getDailyFeedingNotificationCopy('נועה', 'tastes', true);
      expect(priv.title).not.toContain('נועה');
      expect(priv.body).not.toContain('נועה');
    });
  });

  describe('4. Age-awareness, preemie guidance & mid-window 12m/18m cutoffs', () => {
    it('adapts supplement streams across <4m, 4-11m, 12-17m, >=18m, hidden, and preemie', () => {
      // 2 months old (<4m): Vitamin D only
      const age2m = getSupplementReminderAgeStatus(makeProfile({ birthDate: '2026-10-20' }), NOW_DATE);
      expect(age2m.vitaminD).toBe(true);
      expect(age2m.iron).toBe(false);
      expect(age2m.statusCode).toBe('vitd-only-under-4m');

      // 8 months old (4-11m): Both
      const age8m = getSupplementReminderAgeStatus(makeProfile({ birthDate: '2026-04-20' }), NOW_DATE);
      expect(age8m.vitaminD).toBe(true);
      expect(age8m.iron).toBe(true);
      expect(age8m.statusCode).toBe('both');

      // 14 months old (12-17m): Iron only (stops Vitamin D even when split is true!)
      const p14m = makeProfile({
        birthDate: '2025-10-20',
        notificationPrefs: {
          supplements: { enabled: true, time: '19:00', split: true, vitaminDTime: '09:00' },
        },
      });
      const age14m = getSupplementReminderAgeStatus(p14m, NOW_DATE);
      expect(age14m.vitaminD).toBe(false);
      expect(age14m.iron).toBe(true);
      expect(age14m.statusCode).toBe('iron-only-12m');
      const sched14m = buildManagedNotificationSchedule([p14m], NOW_MS);
      expect(sched14m.length).toBe(MAX_ROLLING_WINDOW_DAYS);
      expect(sched14m.every(n => n.kind === 'supplement-iron')).toBe(true);

      // 19 months old (>=18m): auto-paused -> 0 scheduled
      const p19m = makeProfile({
        birthDate: '2025-05-20',
        notificationPrefs: { supplements: { enabled: true, time: '19:00' } },
      });
      expect(getSupplementReminderAgeStatus(p19m, NOW_DATE).statusCode).toBe('completed-18m');
      expect(buildManagedNotificationSchedule([p19m], NOW_MS)).toHaveLength(0);

      // Hidden supplements -> 0 scheduled
      const pHidden = makeProfile({
        supplementsHidden: true,
        notificationPrefs: { supplements: { enabled: true, time: '19:00' } },
      });
      expect(getSupplementReminderAgeStatus(pHidden, NOW_DATE).statusCode).toBe('hidden');
      expect(buildManagedNotificationSchedule([pHidden], NOW_MS)).toHaveLength(0);

      // Preemie (<37w) receives explicit doctor / Tipat Halav note
      const preemieStatus = getSupplementReminderAgeStatus(
        makeProfile({ birthDate: '2026-10-20', gestationalWeeks: 34 }),
        NOW_DATE
      );
      expect(preemieStatus.isPreemie).toBe(true);
      expect(preemieStatus.iron).toBe(false);
      expect(preemieStatus.note).toContain('טיפת חלב');

      // Preemie (<37w) under 4 months with synced earlyIronPrescribed -> includes BOTH iron & vit D
      const preemieWithEarlyIron = makeProfile({
        birthDate: '2026-11-01', // ~7 weeks old
        gestationalWeeks: 33,
        earlyIronPrescribed: true,
        notificationPrefs: {
          supplements: {
            enabled: true,
            time: '19:00',
            split: true,
            vitaminDTime: '09:00',
          },
        },
      });
      const preemieEarlyStatus = getSupplementReminderAgeStatus(preemieWithEarlyIron, NOW_DATE);
      expect(preemieEarlyStatus.iron).toBe(true);
      expect(preemieEarlyStatus.vitaminD).toBe(true);
      const preemieSched = buildManagedNotificationSchedule([preemieWithEarlyIron], NOW_MS);
      expect(preemieSched.some(n => n.kind === 'supplement-iron')).toBe(true);
      expect(preemieSched.some(n => n.kind === 'supplement-vitd')).toBe(true);

      // Full-term baby under 4 months ignores earlyIronPrescribed
      const fullTermStatus = getSupplementReminderAgeStatus(
        makeProfile({
          birthDate: '2026-11-01',
          earlyIronPrescribed: true,
          notificationPrefs: { supplements: { enabled: true, time: '19:00' } },
        }),
        NOW_DATE
      );
      expect(fullTermStatus.iron).toBe(false);
      expect(fullTermStatus.vitaminD).toBe(true);
    });

    it('drops Vitamin D mid-window on the day baby crosses 12 months and stops Iron at 18 months', () => {
      // Turning 12 months in ~4 days (12 * 30.4375 = 365.25 days before 2026-12-24 -> 2025-12-24)
      const turning12m = makeProfile({
        birthDate: '2025-12-24',
        notificationPrefs: {
          supplements: { enabled: true, time: '19:00', split: false },
        },
      });
      const plan12 = buildManagedNotificationSchedule([turning12m], NOW_MS);
      expect(plan12).toHaveLength(MAX_ROLLING_WINDOW_DAYS);
      // Day 0 (2026-12-20): still both
      expect(plan12[0].title).toContain('תוספים');
      // Day 10 (2026-12-30): past 12m -> switched to Iron only
      const day10 = plan12.find(n => n.date === '2026-12-30')!;
      expect(day10.title).toContain('ברזל');
      expect(day10.body).not.toContain('ויטמין D');

      // Turning 18 months in ~4 days (18 * 30.4375 = 547.875 days before 2026-12-24 -> 2025-06-24)
      const turning18m = makeProfile({
        birthDate: '2025-06-24',
        notificationPrefs: {
          supplements: { enabled: true, time: '19:00' },
        },
      });
      const plan18 = buildManagedNotificationSchedule([turning18m], NOW_MS);
      expect(plan18.length).toBeGreaterThan(0);
      expect(plan18.length).toBeLessThan(MAX_ROLLING_WINDOW_DAYS);
      expect(plan18.some(n => n.date === '2026-12-30')).toBe(false);
    });
  });

  describe('5. Smart Skip & Day-0 narrowing', () => {
    it('skips Day 0 when all supplements are logged today, and narrows unified Day 0 when only one is logged', () => {
      // Both logged today -> Day 0 skipped, starts tomorrow (2026-12-21)
      const bothDone = makeProfile({
        supplementLog: { [TODAY]: { iron: true, vitaminD: true, at: NOW_MS - 60_000 } },
        notificationPrefs: { supplements: { enabled: true, time: '19:00', skipIfLoggedToday: true } },
      });
      const schedBothDone = buildManagedNotificationSchedule([bothDone], NOW_MS);
      expect(schedBothDone).toHaveLength(MAX_ROLLING_WINDOW_DAYS);
      expect(schedBothDone[0].date).toBe('2026-12-21');

      // Only Vitamin D logged today on unified stream -> Day 0 fires narrowed to Iron only; Day 1 stays combined
      const onlyVitDDone = makeProfile({
        supplementLog: { [TODAY]: { vitaminD: true, at: NOW_MS - 60_000 } },
        notificationPrefs: { supplements: { enabled: true, time: '19:00', skipIfLoggedToday: true } },
      });
      const schedNarrow = buildManagedNotificationSchedule([onlyVitDDone], NOW_MS);
      expect(schedNarrow[0].date).toBe(TODAY);
      expect(schedNarrow[0].title).toContain('ברזל');
      expect(schedNarrow[1].date).toBe('2026-12-21');
      expect(schedNarrow[1].title).toContain('תוספים');

      // Split stream: Iron logged today, Vitamin D not logged -> Iron skips today, Vit D still fires today
      const splitIronDone = makeProfile({
        supplementLog: { [TODAY]: { iron: true, at: NOW_MS - 60_000 } },
        notificationPrefs: {
          supplements: { enabled: true, time: '19:00', split: true, vitaminDTime: '09:00', skipIfLoggedToday: true },
        },
      });
      const schedSplit = buildManagedNotificationSchedule([splitIronDone], NOW_MS);
      const todayAlerts = schedSplit.filter(n => n.date === TODAY);
      expect(todayAlerts).toHaveLength(1);
      expect(todayAlerts[0].kind).toBe('supplement-vitd');
    });

    it('skips Day 0 daily feeding reminder only when type is "log" and a taste was already logged today', () => {
      const foodsWithToday = cloneFoods().map(f =>
        f.id === 'f1'
          ? { ...f, attempts: [{ id: 'a1', date: TODAY, amount: 'טעימה' as const, reaction: 'אהב/ה' as const }] }
          : f
      );

      const logReminder = makeProfile({
        foods: foodsWithToday,
        notificationPrefs: { dailyFeeding: { enabled: true, time: '17:00', type: 'log', skipIfLoggedToday: true } },
      });
      const schedLog = buildManagedNotificationSchedule([logReminder], NOW_MS);
      expect(schedLog[0].date).toBe('2026-12-21');

      const tastesReminder = makeProfile({
        foods: foodsWithToday,
        notificationPrefs: { dailyFeeding: { enabled: true, time: '17:00', type: 'tastes', skipIfLoggedToday: true } },
      });
      const schedTastes = buildManagedNotificationSchedule([tastesReminder], NOW_MS);
      expect(schedTastes[0].date).toBe(TODAY);
    });
  });

  describe('6. Multi-profile ID uniqueness, Apple 64-cap (<=52) & renewal prompt', () => {
    it('respects MAX_MANAGED_NOTIFICATIONS (52), keeps IDs strictly in 10_000..89_999, and appends renewal on each stream end', () => {
      const profiles = ['p1', 'p2', 'p3', 'p4'].map((id, i) =>
        makeProfile({
          id,
          name: `תינוק ${i + 1}`,
          notificationPrefs: {
            supplements: { enabled: true, time: '19:00', split: true, vitaminDTime: '09:00' },
            dailyFeeding: { enabled: true, time: '11:00', type: 'both' },
          },
        })
      );

      // 4 profiles x 3 streams = 12 streams -> floor(52 / 12) = 4 days each -> 48 notifications total
      const plan = buildManagedNotificationSchedule(profiles, NOW_MS);
      expect(plan.length).toBeLessThanOrEqual(MAX_MANAGED_NOTIFICATIONS);
      expect(plan.length).toBe(48);

      const ids = new Set(plan.map(n => n.id));
      expect(ids.size).toBe(plan.length);
      for (const n of plan) {
        expect(n.id).toBeGreaterThanOrEqual(MANAGED_ID_MIN);
        expect(n.id).toBeLessThanOrEqual(MANAGED_ID_MAX);
        expect(n.id).not.toBe(LEGACY_DAILY_REMINDER_ID);
      }

      // Every single stream (12 streams) has exactly 1 window-final notification with the generalized renewal prompt
      const finals = plan.filter(n => n.isWindowFinal);
      expect(finals).toHaveLength(12);
      for (const f of finals) {
        expect(f.body).toContain('פתחו את טעימלי כדי להמשיך לקבל תזכורות');
        expect(f.body).not.toContain('לשבועיים');
      }
    });

    it('summarizes active notifications concisely in Hebrew', () => {
      const p = makeProfile({
        notificationPrefs: {
          supplements: { enabled: true, time: '19:00', split: false },
          dailyFeeding: { enabled: true, time: '10:30', type: 'both' },
          allergenWatch: { enabled: true, durationMinutes: 180 },
        },
      });
      const summary = summarizeActiveNotifications(p);
      expect(summary).toContain('תוספים 19:00');
      expect(summary).toContain('טעימות 10:30');
      expect(summary).toContain('3 שעות');
    });
  });

  describe('7. Allergen watch disjoint IDs (100_000..999_999) & preferences', () => {
    it('always allocates allergen watch IDs inside 100_000..999_999, disjoint from managed reminders', () => {
      for (let i = 0; i < 200; i++) {
        const id = makeAllergenWatchNotificationId(`profile-${i % 7}:f26:att-${i}`);
        expect(id).toBeGreaterThanOrEqual(ALLERGEN_WATCH_ID_MIN);
        expect(id).toBeLessThanOrEqual(ALLERGEN_WATCH_ID_MAX);
        expect(id).toBeGreaterThan(MANAGED_ID_MAX);
        expect(id).not.toBe(LEGACY_DAILY_REMINDER_ID);
      }
    });

    it('keeps the in-app watch banner when phone notification is disabled (enabled=false), and honors durationMinutes=180', async () => {
      vi.spyOn(nativePlatform, 'isNativeApp').mockReturnValue(true);
      mockLocalNotifications.schedule.mockResolvedValue(undefined);

      const egg = cloneFoods().find(f => f.id === 'f26')!;
      const bannerOnly = maybeStartAllergenWatch({
        profileId: 'p1',
        food: egg,
        attemptId: 'att-off',
        date: TODAY,
        time: '08:00',
        reaction: 'אהב/ה',
        enabled: false,
        now: NOW_MS,
        today: TODAY,
      });
      expect(bannerOnly).not.toBeNull();
      expect(bannerOnly!.notificationDisabledByUser).toBe(true);
      await new Promise(r => setTimeout(r, 20));
      expect(mockLocalNotifications.schedule).not.toHaveBeenCalled();

      vi.spyOn(nativePlatform, 'isNativeApp').mockReturnValue(false);
      const watch3h = maybeStartAllergenWatch({
        profileId: 'p1',
        food: egg,
        attemptId: 'att-3h',
        date: TODAY,
        time: '08:00',
        reaction: 'אהב/ה',
        enabled: true,
        durationMinutes: 180,
        now: NOW_MS,
        today: TODAY,
      });
      expect(watch3h).not.toBeNull();
      expect(watch3h!.notificationDisabledByUser).toBeUndefined();
      expect(watch3h!.durationMinutes).toBe(180);
      expect(watch3h!.checkAt - watch3h!.startedAt).toBe(3 * 60 * 60 * 1000);
      expect(watch3h!.notificationId).toBeGreaterThanOrEqual(ALLERGEN_WATCH_ID_MIN);
    });

    it('cancels legacy watch IDs by stored watch.notificationId without recomputing', async () => {
      vi.spyOn(nativePlatform, 'isNativeApp').mockReturnValue(true);
      mockLocalNotifications.cancel.mockResolvedValue(undefined);

      const now = Date.now();
      const legacyWatch = {
        id: 'watch-legacy-1',
        profileId: 'p1',
        foodId: 'f26',
        foodName: 'ביצה',
        foodIcon: '🥚',
        attemptId: 'legacy-1',
        startedAt: now - 1_000,
        checkAt: now + 3_600_000,
        notificationId: 42_123, // Legacy Sprint 4 ID inside old 2_000..999_000 range
      };
      localStorage.setItem(ALLERGEN_WATCH_STORAGE_KEY, JSON.stringify([legacyWatch]));

      dismissAllergenWatch('watch-legacy-1');

      await vi.waitFor(
        () => {
          expect(mockLocalNotifications.cancel).toHaveBeenCalledWith({
            notifications: [{ id: 42_123 }],
          });
        },
        { timeout: 5000 }
      );
    });

    it('cancels already-running phone notifications while keeping the Home banner when user turns off watch alerts', async () => {
      vi.spyOn(nativePlatform, 'isNativeApp').mockReturnValue(true);
      mockLocalNotifications.cancel.mockResolvedValue(undefined);

      const now = Date.now();
      const runningWatch = {
        id: 'watch-running-1',
        profileId: 'p1',
        foodId: 'f26',
        foodName: 'ביצה',
        foodIcon: '🥚',
        attemptId: 'running-1',
        startedAt: now - 1_000,
        checkAt: now + 3_600_000,
        notificationId: 222_333,
        nativeNotificationScheduled: true,
      };
      localStorage.setItem(ALLERGEN_WATCH_STORAGE_KEY, JSON.stringify([runningWatch]));

      disablePhoneNotificationsForProfileWatches('p1');

      await vi.waitFor(
        () => {
          expect(mockLocalNotifications.cancel).toHaveBeenCalledWith({
            notifications: [{ id: 222_333 }],
          });
        },
        { timeout: 5000 }
      );

      const remaining = getProfileAllergenWatches('p1', now);
      expect(remaining).toHaveLength(1);
      expect(remaining[0].notificationDisabledByUser).toBe(true);
      expect(remaining[0].nativeNotificationScheduled).toBe(false);
    });

    it('uses generic lock-screen copy and teimali_safety channel when scheduling native allergen watch', async () => {
      vi.spyOn(nativePlatform, 'isNativeApp').mockReturnValue(true);
      vi.spyOn(nativePlatform, 'nativePlatform').mockReturnValue('ios');
      mockLocalNotifications.checkPermissions.mockResolvedValue({ display: 'granted' });
      mockLocalNotifications.cancel.mockResolvedValue(undefined);
      mockLocalNotifications.schedule.mockResolvedValue(undefined);

      const futureMs = Date.now() + 3_600_000;
      const ok = await scheduleNativeAllergenWatch(123_456, futureMs, 'טחינה', 'נועה', {
        privateLockScreen: true,
        durationMinutes: 180,
      });
      expect(ok).toBe(true);
      const scheduledArg = mockLocalNotifications.schedule.mock.calls[0][0].notifications[0];
      expect(scheduledArg.channelId).toBe('teimali_safety');
      expect(scheduledArg.title).not.toContain('טחינה');
      expect(scheduledArg.body).not.toContain('טחינה');
      expect(scheduledArg.body).not.toContain('נועה');
      expect(scheduledArg.body).toContain('3 שעות');
    });
  });

  describe('8. Native reconciler, Android channels & watch preservation', () => {
    it('creates 3 Android channels (safety=4), cancels stale managed + legacy 1001, preserves active watches', async () => {
      vi.spyOn(nativePlatform, 'isNativeApp').mockReturnValue(true);
      vi.spyOn(nativePlatform, 'nativePlatform').mockReturnValue('android');
      mockLocalNotifications.checkPermissions.mockResolvedValue({ display: 'granted' });
      mockLocalNotifications.createChannel.mockResolvedValue(undefined);
      mockLocalNotifications.getPending.mockResolvedValue({
        notifications: [
          { id: 10_100 }, // stale managed -> must cancel
          { id: 15_432 }, // legacy active allergen watch -> MUST PRESERVE!
          { id: 250_000 }, // new active allergen watch -> MUST PRESERVE!
        ],
      });
      mockLocalNotifications.cancel.mockResolvedValue(undefined);
      mockLocalNotifications.schedule.mockResolvedValue(undefined);

      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      const birthDate6m = `${sixMonthsAgo.getFullYear()}-${String(sixMonthsAgo.getMonth() + 1).padStart(2, '0')}-${String(sixMonthsAgo.getDate()).padStart(2, '0')}`;

      const profile = makeProfile({
        birthDate: birthDate6m,
        notificationPrefs: {
          supplements: { enabled: true, time: '19:00' },
        },
      });

      const activeWatches = new Set<number>([15_432, 250_000]);
      const result = await reconcileNativeNotifications([profile], activeWatches);

      expect(result.skippedPermission).toBe(false);
      expect(result.scheduled).toBe(MAX_ROLLING_WINDOW_DAYS);

      // Verify Android channel importance levels
      expect(ANDROID_NOTIFICATION_CHANNELS.find(c => c.id === 'teimali_safety')?.importance).toBe(4);
      expect(ANDROID_NOTIFICATION_CHANNELS.find(c => c.id === 'teimali_supplements')?.importance).toBe(3);
      expect(ANDROID_NOTIFICATION_CHANNELS.find(c => c.id === 'teimali_routine')?.importance).toBe(3);
      expect(mockLocalNotifications.createChannel).toHaveBeenCalledTimes(3);

      // Verify cancel included legacy 1001 and stale 10_100, NOT 15_432 or 250_000
      const cancelledIds = mockLocalNotifications.cancel.mock.calls[0][0].notifications.map(
        (n: { id: number }) => n.id
      );
      expect(cancelledIds).toContain(LEGACY_DAILY_REMINDER_ID);
      expect(cancelledIds).toContain(10_100);
      expect(cancelledIds).not.toContain(15_432);
      expect(cancelledIds).not.toContain(250_000);
    });

    it('does not schedule when native permission is denied while still cancelling stale reminders', async () => {
      vi.spyOn(nativePlatform, 'isNativeApp').mockReturnValue(true);
      vi.spyOn(nativePlatform, 'nativePlatform').mockReturnValue('ios');
      mockLocalNotifications.checkPermissions.mockResolvedValue({ display: 'denied' });
      mockLocalNotifications.getPending.mockResolvedValue({ notifications: [{ id: 10_200 }] });
      mockLocalNotifications.cancel.mockResolvedValue(undefined);

      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
      const birthDate6m = `${sixMonthsAgo.getFullYear()}-${String(sixMonthsAgo.getMonth() + 1).padStart(2, '0')}-${String(sixMonthsAgo.getDate()).padStart(2, '0')}`;

      const profile = makeProfile({
        birthDate: birthDate6m,
        notificationPrefs: { supplements: { enabled: true, time: '19:00' } },
      });

      const result = await reconcileNativeNotifications([profile]);
      expect(result).toEqual({ scheduled: 0, skippedPermission: true });
      expect(mockLocalNotifications.cancel).toHaveBeenCalledTimes(1);
      expect(mockLocalNotifications.schedule).not.toHaveBeenCalled();
    });
  });

  describe('9. Web PWA checker & notifications overlay navigation', () => {
    it('fires due web reminders once per day per slot and honors Smart Skip', () => {
      const shown: { title: string; body: string }[] = [];
      class FakeNotification {
        static permission: NotificationPermission = 'granted';
        constructor(title: string, opts?: NotificationOptions) {
          shown.push({ title, body: opts?.body ?? '' });
        }
      }
      const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
      const prevNotification = Object.getOwnPropertyDescriptor(globalThis, 'Notification');
      const prevNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

      Object.defineProperty(globalThis, 'window', {
        value: { Notification: FakeNotification },
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, 'Notification', {
        value: FakeNotification,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(globalThis, 'navigator', {
        value: {},
        configurable: true,
        writable: true,
      });

      try {
        const profile = makeProfile({
          notificationPrefs: {
            supplements: { enabled: true, time: '19:00', skipIfLoggedToday: true },
            dailyFeeding: { enabled: true, time: '10:00', type: 'tastes' },
          },
        });

        // At 10:30 -> dailyFeeding fires (10:00 reached), supplements does NOT (19:00 not yet reached)
        expect(checkAndTriggerWebReminders(profile, new Date(2026, 11, 20, 10, 30, 0))).toBe(1);
        // Repeating at 10:35 -> deduplicated (0)
        expect(checkAndTriggerWebReminders(profile, new Date(2026, 11, 20, 10, 35, 0))).toBe(0);
        // At 19:15 with both supplements already logged -> Smart Skip (0)
        const withSuppLogged = {
          ...profile,
          supplementLog: { [TODAY]: { iron: true, vitaminD: true, at: NOW_MS } },
        };
        expect(checkAndTriggerWebReminders(withSuppLogged, new Date(2026, 11, 20, 19, 15, 0))).toBe(0);
        // At 19:15 without supplements logged -> fires supplements (1)
        expect(checkAndTriggerWebReminders(profile, new Date(2026, 11, 20, 19, 15, 0))).toBe(1);
        expect(shown).toHaveLength(2);
        expect(shown[1].body).toContain('בדקו ביומן');
      } finally {
        if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
        else delete (globalThis as Record<string, unknown>).window;
        if (prevNotification) Object.defineProperty(globalThis, 'Notification', prevNotification);
        else delete (globalThis as Record<string, unknown>).Notification;
        if (prevNavigator) Object.defineProperty(globalThis, 'navigator', prevNavigator);
        else delete (globalThis as Record<string, unknown>).navigator;
      }
    });

    it('round-trips #/settings/notifications via navigation hash helpers', () => {
      const hash = navToHash({ tab: 'settings', foodId: null, overlay: 'notifications' });
      expect(hash).toBe('#/settings/notifications');
      expect(hashToNav(hash)).toEqual({ tab: 'settings', foodId: null, overlay: 'notifications' });
    });
  });
});
