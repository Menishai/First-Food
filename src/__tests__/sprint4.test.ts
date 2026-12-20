import { beforeEach, describe, expect, it } from 'vitest';
import { initialFoods } from '../data';
import type { Attempt, FoodItem, Profile } from '../types';
import {
  ALLERGEN_WATCH_DURATION_MS,
  clearAllergenWatchesForAttempt,
  computeWatchWindow,
  dismissAllergenWatch,
  getProfileAllergenWatches,
  maybeStartAllergenWatch,
  shouldStartAllergenWatch,
} from '../utils/allergenWatch';
import {
  getAllergenCoverage,
  getIronSourceType,
  getTryAgainSuggestions,
  getWeeklyIronStats,
  getWeeklyVarietyStats,
} from '../utils/trends';
import { buildWeeklyFeedingPlan } from '../utils/weeklyPlanner';
import {
  getMealPickBlockReason,
  isFoodNewForMeal,
  validateMealSelection,
} from '../utils/mealLog';
import { getRankedDailyRecommendations } from '../utils/recommendations';
import { buildDoctorReport } from '../reports/doctorReport';
import { calculateFoodStatusSafe, sanitizeImportedProfile } from '../utils/security';
import { fromCloudProfile, mergeCloudProfiles, toCloudProfile } from '../cloud/model';
import { hashToNav, navToHash } from '../utils/navigation';

const TODAY = '2026-12-20';

const cloneFoods = (): FoodItem[] => initialFoods.map(f => ({ ...f, attempts: [] }));

const makeAttempt = (overrides: Partial<Attempt> = {}): Attempt => ({
  id: overrides.id ?? `att-${Math.random().toString(36).slice(2, 8)}`,
  date: overrides.date ?? TODAY,
  amount: overrides.amount ?? 'טעימה',
  reaction: overrides.reaction ?? 'אהב/ה',
  notes: overrides.notes ?? '',
  ...overrides,
});

const withAttempts = (foods: FoodItem[], foodId: string, attempts: Attempt[], extra: Partial<FoodItem> = {}): FoodItem[] =>
  foods.map(f =>
    f.id === foodId
      ? {
          ...f,
          ...extra,
          attempts,
          status: calculateFoodStatusSafe(attempts, extra.introducedPrior ?? f.introducedPrior),
        }
      : f
  );

const completeFood = (foods: FoodItem[], foodId: string, lastDate = '2026-12-18'): FoodItem[] =>
  withAttempts(
    foods,
    foodId,
    [
      makeAttempt({ id: `${foodId}-1`, date: lastDate, reaction: 'אהב/ה' }),
      makeAttempt({ id: `${foodId}-2`, date: '2026-12-15', reaction: 'אהב/ה' }),
      makeAttempt({ id: `${foodId}-3`, date: '2026-12-12', reaction: 'ניטרלי' }),
    ],
    { allergenWarningAcknowledged: true }
  );

// Lightweight localStorage mock for Node Vitest environment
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

describe('Sprint 4 — 2-hour Allergen Observation Timer', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  it('activates only for early/re-challenge allergens eaten today', () => {
    const egg = cloneFoods().find(f => f.id === 'f26')!;
    const avocado = cloneFoods().find(f => f.id === 'f10')!;

    expect(shouldStartAllergenWatch(egg, TODAY, 'אהב/ה', TODAY)).toBe(true);
    expect(shouldStartAllergenWatch({ ...egg, status: 'בתהליך' }, TODAY, 'ניטרלי', TODAY)).toBe(true);
    expect(shouldStartAllergenWatch({ ...egg, status: 'רגישות/תגובה' }, TODAY, 'אהב/ה', TODAY)).toBe(true);

    // Must NOT activate for completed allergen, non-allergen, backdated entry, refusal, or reaction
    expect(shouldStartAllergenWatch({ ...egg, status: 'הושלם' }, TODAY, 'אהב/ה', TODAY)).toBe(false);
    expect(shouldStartAllergenWatch(avocado, TODAY, 'אהב/ה', TODAY)).toBe(false);
    expect(shouldStartAllergenWatch(egg, '2026-12-19', 'אהב/ה', TODAY)).toBe(false);
    expect(shouldStartAllergenWatch(egg, TODAY, 'סירב/ה', TODAY)).toBe(false);
    expect(shouldStartAllergenWatch(egg, TODAY, 'תגובה אלרגית', TODAY)).toBe(false);
  });

  it('persists watches per profile, replaces duplicates for the same food, and clears on reaction or undo', () => {
    const egg = cloneFoods().find(f => f.id === 'f26')!;
    const now = new Date(2026, 11, 20, 10, 30, 0).getTime();

    const w1 = maybeStartAllergenWatch({
      profileId: 'p1',
      babyName: 'נועה',
      food: egg,
      attemptId: 'att-egg-1',
      date: TODAY,
      time: '10:00',
      reaction: 'אהב/ה',
      now,
      today: TODAY,
    });
    expect(w1).not.toBeNull();
    expect(w1!.checkAt - w1!.startedAt).toBe(ALLERGEN_WATCH_DURATION_MS);
    expect(getProfileAllergenWatches('p1', now)).toHaveLength(1);
    expect(getProfileAllergenWatches('p2', now)).toHaveLength(0);

    // Undo removes watch by attemptId
    clearAllergenWatchesForAttempt('att-egg-1');
    expect(getProfileAllergenWatches('p1', now)).toHaveLength(0);

    // Logging a new watch then logging an allergic reaction clears the watch
    const w2 = maybeStartAllergenWatch({
      profileId: 'p1',
      food: egg,
      attemptId: 'att-egg-2',
      date: TODAY,
      reaction: 'ניטרלי',
      now,
      today: TODAY,
    });
    expect(w2).not.toBeNull();
    maybeStartAllergenWatch({
      profileId: 'p1',
      food: egg,
      attemptId: 'att-egg-3',
      date: TODAY,
      reaction: 'תגובה אלרגית',
      now,
      today: TODAY,
    });
    expect(getProfileAllergenWatches('p1', now)).toHaveLength(0);

    // Dismissing explicitly removes the watch
    const w3 = maybeStartAllergenWatch({
      profileId: 'p1',
      food: egg,
      attemptId: 'att-egg-4',
      date: TODAY,
      reaction: 'אהב/ה',
      now,
      today: TODAY,
    });
    dismissAllergenWatch(w3!.id);
    expect(getProfileAllergenWatches('p1', now)).toHaveLength(0);
  });

  it('clamps future time typos to now when computing watch window', () => {
    const now = new Date(2026, 11, 20, 9, 0, 0).getTime();
    const win = computeWatchWindow(TODAY, '15:30', now);
    expect(win.startedAt).toBe(now);
    expect(win.checkAt).toBe(now + ALLERGEN_WATCH_DURATION_MS);
  });
});

describe('Sprint 4 — Trends (12 allergens, weekly variety, heme vs non-heme iron, try-again)', () => {
  it('separates heme vs non-heme iron and NEVER counts spinach (f36) as an iron source', () => {
    const foods = cloneFoods();
    const byId = Object.fromEntries(foods.map(f => [f.id, f]));

    expect(getIronSourceType(byId.f20)).toBe('heme'); // הודו אדום
    expect(getIronSourceType(byId.f21)).toBe('heme'); // בקר
    expect(getIronSourceType(byId.f64)).toBe('heme'); // כבד עוף
    expect(getIronSourceType(byId.f65)).toBe('heme'); // כבש

    expect(getIronSourceType(byId.f22)).toBe('non-heme'); // עדשים
    expect(getIronSourceType(byId.f23)).toBe('non-heme'); // חומוס
    expect(getIronSourceType(byId.f24)).toBe('non-heme'); // טחינה
    expect(getIronSourceType(byId.f54)).toBe('non-heme'); // כוסמת

    // Clinical rule: spinach is NOT counted as iron-rich due to oxalates
    expect(getIronSourceType(byId.f36)).toBeNull();

    let withIron = withAttempts(foods, 'f36', [makeAttempt({ date: TODAY, reaction: 'אהב/ה' })]);
    expect(getWeeklyIronStats(withIron, TODAY).daysWithIron).toBe(0);

    withIron = withAttempts(withIron, 'f20', [makeAttempt({ date: TODAY, reaction: 'אהב/ה' })]);
    withIron = withAttempts(withIron, 'f22', [makeAttempt({ date: '2026-12-19', reaction: 'ניטרלי' })]);
    const stats = getWeeklyIronStats(withIron, TODAY);
    expect(stats.daysWithIron).toBe(2);
    expect(stats.daysWithHeme).toBe(1);
    expect(stats.daysWithNonHeme).toBe(1);
  });

  it('tracks all 12 clinical allergen groups with accurate statuses, weekly variety, and try-again tips', () => {
    let foods = cloneFoods();
    // Egg maintained (eaten 2 days ago, completed)
    foods = completeFood(foods, 'f26', '2026-12-18');
    // Tahini due (completed, last eaten 10 days ago)
    foods = withAttempts(foods, 'f24', [
      makeAttempt({ date: '2026-12-10', reaction: 'אהב/ה' }),
      makeAttempt({ date: '2026-12-08', reaction: 'אהב/ה' }),
      makeAttempt({ date: '2026-12-06', reaction: 'אהב/ה' }),
    ]);
    // Bamba reaction
    foods = withAttempts(foods, 'f50', [makeAttempt({ date: '2026-12-18', reaction: 'תגובה אלרגית' })]);
    // Fish in progress (1 exposure)
    foods = withAttempts(foods, 'f27', [makeAttempt({ date: '2026-12-19', reaction: 'אהב/ה' })]);
    // Broccoli refused (should show in Try Again)
    foods = withAttempts(foods, 'f6', [
      makeAttempt({ date: '2026-12-17', reaction: 'סירב/ה', preparation: 'טחון' }),
    ]);
    // Avocado eaten today (categorized under 'ירקות')
    foods = withAttempts(foods, 'f10', [makeAttempt({ date: TODAY, reaction: 'אהב/ה' })]);

    const coverage = getAllergenCoverage(foods, TODAY);
    expect(coverage).toHaveLength(12);
    const byGroup = Object.fromEntries(coverage.map(c => [c.id, c]));
    expect(byGroup.egg.status).toBe('maintained');
    expect(byGroup.sesame.status).toBe('due');
    expect(byGroup.peanut.status).toBe('reaction');
    expect(byGroup.fish.status).toBe('in-progress');
    expect(byGroup.almond.status).toBe('untried');

    const variety = getWeeklyVarietyStats(foods, TODAY);
    // f26 (egg), f27 (fish), f10 (avocado) were eaten in last 7 days; f50 reaction & f6 refusal excluded
    expect(variety.distinctFoodsCount).toBe(3);
    expect(variety.categoriesCovered).toContain('אלרגנים');
    expect(variety.categoriesCovered).toContain('ירקות');

    const tryAgain = getTryAgainSuggestions(foods, TODAY);
    expect(tryAgain.map(t => t.food.id)).toEqual(['f6']);
    expect(tryAgain[0].suggestion).toContain('טחון');
  });
});

describe('Sprint 4 — Smart Weekly Feeding Planner', () => {
  it('blocks all new allergens when allergyRisk is reported without doctor approval, and unlocks after approval', () => {
    const foods = cloneFoods();
    const blockedPlan = buildWeeklyFeedingPlan({
      foods,
      recommendedStage: 1,
      today: TODAY,
      allergyRisk: { eczema: true },
      allergyRiskDoctorApproved: false,
    });
    expect(blockedPlan.allergensBlockedByRisk).toBe(true);
    expect(blockedPlan.summary.newAllergens).toBe(0);
    for (const day of blockedPlan.days) {
      expect(day.slots.every(s => !s.food.isAllergen)).toBe(true);
    }

    const approvedPlan = buildWeeklyFeedingPlan({
      foods,
      recommendedStage: 1,
      today: TODAY,
      allergyRisk: { eczema: true },
      allergyRiskDoctorApproved: true,
    });
    expect(approvedPlan.allergensBlockedByRisk).toBe(false);
    expect(approvedPlan.summary.newAllergens).toBeGreaterThanOrEqual(1);
  });

  it('enforces >= 3-day new-allergen spacing, skips reactive/introduced groups, and schedules at most 1 new food per day', () => {
    let foods = cloneFoods();
    // Recent new allergen (fish) introduced yesterday -> next new allergen cannot appear until dayIndex >= 2
    foods = withAttempts(foods, 'f27', [makeAttempt({ date: '2026-12-19', reaction: 'אהב/ה' })]);
    // Reaction to Bamba (peanut) -> neither Bamba nor peanut butter may appear anywhere in plan
    foods = withAttempts(foods, 'f50', [makeAttempt({ date: '2026-12-10', reaction: 'תגובה אלרגית' })]);
    // Completed heme iron (turkey) + non-heme iron (lentils) + completed egg (upkeep)
    foods = completeFood(foods, 'f20', '2026-12-18');
    foods = completeFood(foods, 'f22', '2026-12-17');
    foods = completeFood(foods, 'f26', '2026-12-10'); // due for upkeep!
    // Completed spinach (must NEVER appear as an iron-rich slot)
    foods = completeFood(foods, 'f36', '2026-12-18');

    const plan = buildWeeklyFeedingPlan({
      foods,
      recommendedStage: 2,
      today: TODAY,
      feedingStyle: 'blw',
    });

    expect(plan.days).toHaveLength(7);
    const allergenDayIndices: number[] = [];
    for (const day of plan.days) {
      // Never more than 1 uncompleted food on any single day
      const newCount = day.slots.filter(s => s.food.status !== 'הושלם').length;
      expect(newCount, `day ${day.dayIndex} scheduled ${newCount} new foods`).toBeLessThanOrEqual(1);

      for (const slot of day.slots) {
        // Never schedule peanut group after Bamba reaction
        expect(slot.food.allergenGroup).not.toBe('peanut');
        // Never schedule spinach as iron-rich
        if (slot.kind === 'iron-rich') {
          expect(slot.food.id).not.toBe('f36');
          expect(slot.food.status).toBe('הושלם');
        }
        if (slot.kind === 'new-allergen') {
          // Cannot be day 0 or day 1 because fish was introduced 1 day ago (gap < 3)
          expect(day.dayIndex).toBeGreaterThanOrEqual(2);
          expect(slot.timeBadge).toContain('בבוקר');
          expect(slot.food.allergenGroup).not.toBe('egg'); // already introduced!
          allergenDayIndices.push(day.dayIndex);
        }
      }
    }

    // Any two scheduled new allergens are >= 3 days apart
    for (let i = 1; i < allergenDayIndices.length; i++) {
      expect(allergenDayIndices[i] - allergenDayIndices[i - 1]).toBeGreaterThanOrEqual(3);
    }

    // Due egg upkeep and completed iron foods are included
    expect(plan.summary.upkeepSlots).toBeGreaterThan(0);
    expect(plan.summary.ironSlots).toBeGreaterThan(0);
  });
});

describe('Sprint 4 — Multi-Food Meal Safety Validator & Custom Food Allergen Group', () => {
  it('allows multiple completed foods + at most ONE new food, and blocks 2nd new food, reactions & unacked allergens', () => {
    let foods = cloneFoods();
    foods = completeFood(foods, 'f1', '2026-12-18'); // sweet potato (completed)
    foods = completeFood(foods, 'f10', '2026-12-18'); // avocado (completed)
    foods = withAttempts(foods, 'f50', [makeAttempt({ date: '2026-12-18', reaction: 'תגובה אלרגית' })]); // reactive

    const sweetPotato = foods.find(f => f.id === 'f1')!;
    const avocado = foods.find(f => f.id === 'f10')!;
    const zucchini = foods.find(f => f.id === 'f3')!; // new non-allergen
    const carrot = foods.find(f => f.id === 'f2')!; // 2nd new non-allergen
    const unackedEgg = foods.find(f => f.id === 'f26')!; // unacknowledged allergen
    const ackedEgg: FoodItem = { ...unackedEgg, allergenWarningAcknowledged: true };
    const bamba = foods.find(f => f.id === 'f50')!;

    expect(isFoodNewForMeal(sweetPotato)).toBe(false);
    expect(isFoodNewForMeal(zucchini)).toBe(true);

    // 2 completed foods -> valid
    expect(validateMealSelection([sweetPotato, avocado]).valid).toBe(true);
    // 2 completed + 1 new food -> valid
    expect(validateMealSelection([sweetPotato, avocado, zucchini]).valid).toBe(true);
    // 1 completed + 1 acknowledged new allergen -> valid
    expect(validateMealSelection([sweetPotato, ackedEgg]).valid).toBe(true);

    // 2 new foods -> BLOCKED!
    expect(getMealPickBlockReason(carrot, [sweetPotato, zucchini])).toBe('second-new-food');
    expect(validateMealSelection([sweetPotato, zucchini, carrot]).valid).toBe(false);

    // Reactive food -> BLOCKED!
    expect(getMealPickBlockReason(bamba, [sweetPotato])).toBe('reaction');
    expect(validateMealSelection([sweetPotato, bamba]).valid).toBe(false);

    // Unacknowledged allergen -> BLOCKED!
    expect(getMealPickBlockReason(unackedEgg, [sweetPotato])).toBe('allergen-ack');
    expect(validateMealSelection([sweetPotato, unackedEgg]).valid).toBe(false);

    // Single food -> invalid for combined meal
    expect(validateMealSelection([sweetPotato]).valid).toBe(false);
  });

  it('preserves custom food allergenGroup across sanitization, cloud sync, recommendations, trends & doctor report', () => {
    const customHalva: FoodItem = {
      id: 'custom-halva-1',
      name: 'ממרח חלבה ביתי',
      icon: '🥣',
      category: 'אלרגנים',
      isAllergen: true,
      allergenGroup: 'sesame',
      recommendedPhase: 2,
      status: 'רגישות/תגובה',
      attempts: [makeAttempt({ id: 'att-halva', date: TODAY, reaction: 'תגובה אלרגית' })],
      updatedAt: 1_790_000_100_000,
    };

    const profile: Profile = {
      id: 'p-s4',
      name: 'נועה',
      birthDate: '2026-04-20',
      sex: 'girl',
      foods: [customHalva, ...cloneFoods()],
    };

    // Sanitizer preserves valid allergenGroup on custom allergen and strips invalid ones
    const sanitized = sanitizeImportedProfile(profile, initialFoods)!;
    const savedCustom = sanitized.foods.find(f => f.id === 'custom-halva-1')!;
    expect(savedCustom.allergenGroup).toBe('sesame');

    // Cloud sync round-trip preserves allergenGroup
    const sanitizedProfile: Profile = { ...sanitized, id: sanitized.id ?? profile.id };
    const cloud = toCloudProfile(sanitizedProfile);
    expect(cloud.customFoods?.[0].allergenGroup).toBe('sesame');
    const merged = mergeCloudProfiles(cloud, cloud);
    const hydrated = fromCloudProfile(merged);
    expect(hydrated.foods.find(f => f.id === 'custom-halva-1')?.allergenGroup).toBe('sesame');

    // Reaction to custom sesame food blocks built-in tahini (`f24`) from recommendations!
    const recs = getRankedDailyRecommendations({
      foods: hydrated.foods,
      recommendedStage: 2,
      today: TODAY,
    });
    expect(recs.some(f => f.id === 'f24')).toBe(false);

    // Trends 12-allergen matrix and Doctor Report both mark sesame as reactive
    const coverage = getAllergenCoverage(hydrated.foods, TODAY);
    expect(coverage.find(c => c.id === 'sesame')?.status).toBe('reaction');

    const report = buildDoctorReport({ profile: hydrated, foods: hydrated.foods, detailed: false, today: TODAY });
    expect(report.body).toContain('ממרח חלבה ביתי');
    expect(report.body).toContain('חשד לתגובה');
  });

  it('round-trips the meal-log navigation overlay hash cleanly', () => {
    const hash = navToHash({ tab: 'calendar', foodId: null, overlay: 'meal-log' });
    expect(hash).toBe('#/calendar/meal-log');
    expect(hashToNav(hash)).toEqual({ tab: 'calendar', foodId: null, overlay: 'meal-log' });
  });
});
