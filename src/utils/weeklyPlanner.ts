/**
 * Smart 7-day feeding planner (pure, deterministic, clinically conservative).
 *
 * Enforces all Sprint 1–4 safety invariants:
 * - Never schedules allergens when allergyRisk is reported without doctor approval.
 * - Never schedules any food from an allergenGroup with a recorded allergic reaction.
 * - Respects what was ALREADY logged today: if a new (not-yet-completed) food was logged
 *   today, Day 0 gets NO new food; if a new allergen was logged today, Day 1 also stays
 *   clear for observation and the next allergen waits >= 3 days.
 * - Prioritizes finishing any in-progress allergen (`status === 'בתהליך'`, e.g. 1/3 -> 2/3, 3/3)
 *   spaced >= 3 days from its LATEST exposure, BEFORE starting any brand-new allergen group.
 * - Measures the 3-day allergen spacing from the LATEST exposure of any in-progress allergen
 *   (not only the very first exposure date) AND from first exposures of any allergen group.
 * - Upkeep ("שמירה בתפריט") ONLY includes already-completed allergens (`status === 'הושלם'`),
 *   spread across non-consecutive days — never mislabeling an in-progress allergen as upkeep.
 * - Enforces AT MOST ONE new (uncompleted) food on any single day.
 * - Daily iron-rich anchors pull ONLY from already-completed safe iron foods, NEVER count
 *   spinach (`f36`), and STRICTLY cap chicken liver (`f64`) to at most ONCE per week (0
 *   times if already eaten within the last 6 days) to prevent excess Vitamin A.
 */
import type { AllergyRisk, Category, FeedingStyle, FoodItem } from '../types';
import { daysBetween, getLocalDateString, parseLocalDate } from './babyUtils';
import { getAllergenUpkeep, getLastEatenDate } from './insights';
import {
  getAllergenGroupFirstDates,
  getNewAllergensLoggedToday,
  getNewFoodsLoggedToday,
  NEW_ALLERGEN_SPACING_DAYS,
  wasLoggedToday,
} from './recommendations';
import { countEatenExposures, REQUIRED_EXPOSURES } from './security';
import { getIronSourceType } from './trends';

export type WeeklySlotKind = 'new-allergen' | 'new-food' | 'allergen-upkeep' | 'iron-rich';

/** Iron-rich foods capped at once per week (chicken liver: excess Vitamin A risk). */
export const ONCE_PER_WEEK_IRON_FOOD_IDS: ReadonlySet<string> = new Set(['f64']);

export interface WeeklyPlanSlot {
  kind: WeeklySlotKind;
  food: FoodItem;
  /** Optional override badge text (e.g. "המשך חשיפה (2/3)" for an in-progress allergen). */
  badgeLabel?: string;
  /** True when this allergen slot continues an in-progress introduction rather than starting a brand-new group. */
  isContinuation?: boolean;
  timeBadge?: string;
  reason: string;
}

export interface WeeklyPlanDay {
  dayIndex: number;
  date: string;
  weekdayLabel: string;
  shortDate: string;
  slots: WeeklyPlanSlot[];
}

export interface WeeklyFeedingPlan {
  days: WeeklyPlanDay[];
  allergensBlockedByRisk: boolean;
  hasCompletedIronFoods: boolean;
  newFoodsLoggedToday: FoodItem[];
  newAllergensLoggedToday: FoodItem[];
  summary: {
    newAllergens: number;
    newFoods: number;
    upkeepSlots: number;
    ironSlots: number;
  };
}

export interface WeeklyPlanOptions {
  foods: FoodItem[];
  recommendedStage: 0 | 1 | 2 | 3;
  today?: string;
  allergyRisk?: AllergyRisk;
  allergyRiskDoctorApproved?: boolean;
  feedingStyle?: FeedingStyle;
  rotationOffset?: number;
}

const HEBREW_WEEKDAYS = ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'];
const NEW_FOOD_MIN_GAP_DAYS = 2;

const allergenGroupKey = (food: FoodItem): string => food.allergenGroup ?? food.id;

const hasAnyAllergyRisk = (risk?: AllergyRisk): boolean =>
  Boolean(risk?.eczema || risk?.foodAllergy || risk?.familyHistory);

const shiftDate = (iso: string, offsetDays: number): string => {
  const d = parseLocalDate(iso);
  if (!d) return iso;
  d.setDate(d.getDate() + offsetDays);
  return getLocalDateString(d);
};

const formatShortDate = (iso: string): string => {
  const [, m, d] = iso.split('-');
  return m && d ? `${d}.${m}` : iso;
};

const rotateList = <T,>(items: T[], offset: number): T[] => {
  if (items.length <= 1 || offset === 0) return items;
  const shift = ((offset % items.length) + items.length) % items.length;
  return [...items.slice(shift), ...items.slice(0, shift)];
};

const getLatestAttemptDateOnOrBefore = (food: FoodItem, today: string): string | null => {
  let latest: string | null = null;
  for (const a of food.attempts) {
    if (a.date <= today && (!latest || a.date > latest)) {
      latest = a.date;
    }
  }
  return latest;
};

export const buildWeeklyFeedingPlan = ({
  foods,
  recommendedStage,
  today = getLocalDateString(),
  allergyRisk,
  allergyRiskDoctorApproved,
  feedingStyle,
  rotationOffset = 0,
}: WeeklyPlanOptions): WeeklyFeedingPlan => {
  const stageCap = Math.max(recommendedStage, 1);
  const allergensBlockedByRisk = hasAnyAllergyRisk(allergyRisk) && !allergyRiskDoctorApproved;

  const newFoodsLoggedToday = getNewFoodsLoggedToday(foods, today);
  const newAllergensLoggedToday = getNewAllergensLoggedToday(foods, today);

  // Build reactive & already-introduced allergen groups across ALL foods (including custom foods).
  const reactiveGroups = new Set<string>();
  const introducedGroups = new Set<string>();
  for (const f of foods) {
    if (!f.isAllergen) continue;
    const key = allergenGroupKey(f);
    if (f.status === 'רגישות/תגובה' || f.attempts.some(a => a.reaction === 'תגובה אלרגית')) {
      reactiveGroups.add(key);
    } else if (f.status === 'הושלם' || f.introducedPrior) {
      introducedGroups.add(key);
    }
  }

  // Collect in-progress non-reactive allergens (1/3 or 2/3, or tried & refused) — these get top priority!
  const inProgressAllergens = foods
    .filter(
      f =>
        !f.isAromaticOnly &&
        f.isAllergen &&
        f.status === 'בתהליך' &&
        !reactiveGroups.has(allergenGroupKey(f)) &&
        !introducedGroups.has(allergenGroupKey(f))
    )
    .map(food => ({
      food,
      eatenCount: countEatenExposures(food.attempts),
      latestDate: getLatestAttemptDateOnOrBefore(food, today),
    }))
    // Start with the allergen whose latest exposure is oldest (so none goes stale during introduction).
    .sort(
      (a, b) =>
        (a.latestDate ?? '0000-00-00').localeCompare(b.latestDate ?? '0000-00-00') ||
        b.eatenCount - a.eatenCount
    );

  // Deduplicate in-progress allergens by allergenGroup.
  const uniqueInProgressAllergens: typeof inProgressAllergens = [];
  const inProgressGroups = new Set<string>();
  for (const entry of inProgressAllergens) {
    const g = allergenGroupKey(entry.food);
    if (inProgressGroups.has(g)) continue;
    inProgressGroups.add(g);
    uniqueInProgressAllergens.push(entry);
  }

  // Measure 3-day allergen spacing from BOTH:
  // (a) latest first-exposure of any allergen group, AND
  // (b) latest attempt date of ANY in-progress allergen (so 2/3 yesterday blocks new allergens for 3 days!).
  const firstDatesByGroup = getAllergenGroupFirstDates(foods);
  let lastAllergenActivityDate: string | null = null;
  const bumpLastAllergenDate = (d: string | null) => {
    if (d && d <= today && (!lastAllergenActivityDate || d > lastAllergenActivityDate)) {
      lastAllergenActivityDate = d;
    }
  };
  for (const firstDate of firstDatesByGroup.values()) {
    bumpLastAllergenDate(firstDate);
  }
  for (const entry of inProgressAllergens) {
    bumpLastAllergenDate(entry.latestDate);
  }
  if (newAllergensLoggedToday.length > 0) {
    bumpLastAllergenDate(today);
  }

  // Build 7 empty days.
  const days: WeeklyPlanDay[] = Array.from({ length: 7 }, (_, dayIndex) => {
    const date = shiftDate(today, dayIndex);
    const parsed = parseLocalDate(date);
    const dayName = parsed ? HEBREW_WEEKDAYS[parsed.getDay()] : `יום ${dayIndex + 1}`;
    const weekdayLabel = dayIndex === 0 ? `היום · ${dayName}` : dayIndex === 1 ? `מחר · ${dayName}` : dayName;
    return {
      dayIndex,
      date,
      weekdayLabel,
      shortDate: formatShortDate(date),
      slots: [],
    };
  });

  // Track days that already have a new food / allergen (including Day 0 if already logged today).
  // Note: Do NOT add today's in-progress allergen into `usedNewFoodIds`, because it MUST continue on Days 3/6!
  const usedNewNonAllergenIds = new Set<string>(
    newFoodsLoggedToday.filter(f => !f.isAllergen).map(f => f.id)
  );
  const dayHasNew = new Set<number>();
  const dayHasNewAllergen = new Set<number>();
  let lastNewFoodDay = -99;

  if (newFoodsLoggedToday.length > 0) {
    dayHasNew.add(0);
    lastNewFoodDay = 0;
  }
  if (newAllergensLoggedToday.length > 0) {
    dayHasNewAllergen.add(0);
    dayHasNew.add(0);
  }

  const stageSort = (a: FoodItem, b: FoodItem) => {
    const aIn = (a.recommendedPhase ?? 1) <= stageCap ? 0 : 1;
    const bIn = (b.recommendedPhase ?? 1) <= stageCap ? 0 : 1;
    if (aIn !== bIn) return aIn - bIn;
    return (a.recommendedPhase ?? 1) - (b.recommendedPhase ?? 1);
  };

  let scheduledAllergenDate = lastAllergenActivityDate;
  let hasUnfinishedInProgress = false;

  // 1A. Priority: alternate across in-progress allergen(s) (starting with oldest last-exposure)
  // spaced >= 3 days apart so no in-progress allergen gets starved, before starting brand-new allergens.
  if (!allergensBlockedByRisk && uniqueInProgressAllergens.length > 0) {
    const queue = uniqueInProgressAllergens.map(entry => ({
      food: entry.food,
      nextStep: Math.min(entry.eatenCount + 1, REQUIRED_EXPOSURES),
      remaining: Math.max(1, REQUIRED_EXPOSURES - entry.eatenCount),
    }));

    let rrCursor = 0;
    for (const day of days) {
      if (dayHasNew.has(day.dayIndex)) continue;
      if (scheduledAllergenDate && daysBetween(scheduledAllergenDate, day.date) < NEW_ALLERGEN_SPACING_DAYS) {
        continue;
      }

      // Find next item with remaining exposures in round-robin order.
      let pickedIdx = -1;
      for (let offset = 0; offset < queue.length; offset++) {
        const idx = (rrCursor + offset) % queue.length;
        if (queue[idx].remaining > 0) {
          pickedIdx = idx;
          break;
        }
      }
      if (pickedIdx < 0) break;

      const active = queue[pickedIdx];
      rrCursor = (pickedIdx + 1) % queue.length;
      const isFirstEatenAttempt = active.nextStep === 1;

      day.slots.push({
        kind: 'new-allergen',
        food: active.food,
        isContinuation: true,
        badgeLabel: isFirstEatenAttempt
          ? `חשיפה ראשונה (1/${REQUIRED_EXPOSURES})`
          : `המשך חשיפה (${active.nextStep}/${REQUIRED_EXPOSURES})`,
        timeBadge: 'בבוקר · השגחה שעתיים',
        reason: isFirstEatenAttempt
          ? 'ניסיון חוזר בבוקר לאחר סירוב קודם (להשלמת 3 טעימות לאלרגן)'
          : `המשך חשיפה להשלמת ${REQUIRED_EXPOSURES} טעימות לאלרגן בבוקר (במרווח בטוח)`,
      });
      dayHasNew.add(day.dayIndex);
      dayHasNewAllergen.add(day.dayIndex);
      scheduledAllergenDate = day.date;
      active.nextStep = Math.min(active.nextStep + 1, REQUIRED_EXPOSURES);
      active.remaining -= 1;
    }

    hasUnfinishedInProgress = queue.some(item => item.remaining > 0);
  }

  // 1B. Only after all in-progress allergens finish their remaining exposures, schedule brand-new allergen groups
  // (up to 2 brand-new groups across the week, spaced >= 3 days from any prior/scheduled allergen).
  if (!allergensBlockedByRisk && !hasUnfinishedInProgress) {
    const eligibleBrandNewAllergensRaw = foods
      .filter(
        f =>
          !f.id.startsWith('custom-') &&
          !f.isAromaticOnly &&
          f.isAllergen &&
          f.status === 'נעול' &&
          !reactiveGroups.has(allergenGroupKey(f)) &&
          !introducedGroups.has(allergenGroupKey(f)) &&
          !inProgressGroups.has(allergenGroupKey(f))
      )
      .sort(stageSort);

    const uniqueBrandNewAllergens: FoodItem[] = [];
    const seenCandidateGroups = new Set<string>();
    for (const f of rotateList(eligibleBrandNewAllergensRaw, rotationOffset)) {
      const g = allergenGroupKey(f);
      if (seenCandidateGroups.has(g)) continue;
      seenCandidateGroups.add(g);
      uniqueBrandNewAllergens.push(f);
    }

    let brandNewCount = 0;
    let allergenCursor = 0;

    for (const day of days) {
      if (allergenCursor >= uniqueBrandNewAllergens.length) break;
      if (brandNewCount >= 2) break;
      if (dayHasNew.has(day.dayIndex)) continue;
      if (scheduledAllergenDate && daysBetween(scheduledAllergenDate, day.date) < NEW_ALLERGEN_SPACING_DAYS) {
        continue;
      }

      const picked = uniqueBrandNewAllergens[allergenCursor++];
      day.slots.push({
        kind: 'new-allergen',
        food: picked,
        badgeLabel: 'אלרגן חדש',
        timeBadge: 'בבוקר · השגחה שעתיים',
        reason: 'חשיפה ראשונה (1/3) לאלרגן חדש בבוקר, ביום בריא',
      });
      dayHasNew.add(day.dayIndex);
      dayHasNewAllergen.add(day.dayIndex);
      scheduledAllergenDate = day.date;
      brandNewCount++;
    }
  }

  // 2. Candidate pool for new non-allergen foods (spaced >= 2 days, varying categories, never on allergen day or day after).
  const eligibleNewFoodsRaw = foods
    .filter(
      f =>
        !f.id.startsWith('custom-') &&
        !f.isAromaticOnly &&
        !f.isAllergen &&
        (f.status === 'נעול' || f.status === 'בתהליך')
    )
    .sort(stageSort);

  const rotatedNewFoods = rotateList(eligibleNewFoodsRaw, rotationOffset);
  let lastPickedCategory: Category | null = newFoodsLoggedToday[0]?.category ?? null;

  for (const day of days) {
    if (dayHasNew.has(day.dayIndex)) continue;
    if (day.dayIndex - lastNewFoodDay < NEW_FOOD_MIN_GAP_DAYS) continue;
    // Keep the day right after a new/in-progress allergen clear for clean observation.
    if (dayHasNewAllergen.has(day.dayIndex - 1)) continue;
    if (day.dayIndex === 0 && lastAllergenActivityDate && daysBetween(lastAllergenActivityDate, today) === 1) {
      continue;
    }

    const pool = rotatedNewFoods.filter(
      f => !usedNewNonAllergenIds.has(f.id) && !(day.dayIndex === 0 && wasLoggedToday(f, today))
    );
    if (pool.length === 0) break;

    const picked = pool.find(f => !lastPickedCategory || f.category !== lastPickedCategory) ?? pool[0];
    const styleHint =
      feedingStyle === 'blw'
        ? 'הגישו כרצועה רכה לאחיזה עצמית (BLW)'
        : feedingStyle === 'purees'
          ? 'הגישו כמחית חלקה או מעוכה בכפית'
          : 'מזון חדש לגיוון הטעמים והמרקמים';

    day.slots.push({
      kind: 'new-food',
      food: picked,
      reason: picked.status === 'בתהליך' ? 'המשך חשיפה בדרך להשלמת 3 טעימות' : styleHint,
    });
    usedNewNonAllergenIds.add(picked.id);
    dayHasNew.add(day.dayIndex);
    lastNewFoodDay = day.dayIndex;
    lastPickedCategory = picked.category;
  }

  // 3. Allergen Upkeep — ONLY already-completed (`הושלם`) non-reactive allergens, spread across non-consecutive days!
  // In-progress allergens (1/3 or 2/3) are handled in Step 1A as "המשך חשיפה", NEVER mislabeled as "שמירה בתפריט".
  const upkeepList = getAllergenUpkeep(foods, today).filter(
    item => item.food.status === 'הושלם' && !reactiveGroups.has(allergenGroupKey(item.food))
  );
  if (upkeepList.length > 0) {
    const upkeepDays = days.filter(d => !dayHasNewAllergen.has(d.dayIndex));
    const minSameAllergenGap = upkeepList.length === 1 ? 3 : 2;
    const maxRepeatsPerAllergen = 3;
    const lastDayByFood = new Map<string, number>();
    const countByFood = new Map<string, number>();
    let rrCursor = 0;

    for (const day of upkeepDays) {
      let chosenIndex = -1;
      for (let attempt = 0; attempt < upkeepList.length; attempt++) {
        const idx = (rrCursor + attempt) % upkeepList.length;
        const item = upkeepList[idx];
        const fid = item.food.id;
        const used = countByFood.get(fid) ?? 0;
        const lastDay = lastDayByFood.get(fid);
        if (used >= maxRepeatsPerAllergen) continue;
        if (lastDay !== undefined && day.dayIndex - lastDay < minSameAllergenGap) continue;
        if (day.dayIndex === 0 && wasLoggedToday(item.food, today)) continue;
        if (day.slots.some(s => s.food.id === fid)) continue;
        chosenIndex = idx;
        break;
      }
      if (chosenIndex < 0) continue;

      const item = upkeepList[chosenIndex];
      rrCursor = (chosenIndex + 1) % upkeepList.length;
      lastDayByFood.set(item.food.id, day.dayIndex);
      countByFood.set(item.food.id, (countByFood.get(item.food.id) ?? 0) + 1);

      day.slots.push({
        kind: 'allergen-upkeep',
        food: item.food,
        reason: item.due
          ? item.daysSince !== null
            ? `שמירה בתפריט (נאכל לפני ${item.daysSince} ימים)`
            : 'שמירה בתפריט השבועי'
          : 'חזרה שוטפת לשמירה על סבילות לאלרגן',
      });
    }
  }

  // 4. Daily Iron-Rich Anchor — STRICTLY already-completed safe iron foods:
  // - Never adds a 2nd new food
  // - Never includes spinach (`f36`)
  // - Caps chicken liver (`f64`) to AT MOST ONCE per 7-day window (0 if already eaten in last 6 days!)
  const completedIronFoods = rotateList(
    foods.filter(f => {
      if (f.status !== 'הושלם') return false;
      if (getIronSourceType(f) === null) return false;
      if (f.isAllergen && (allergensBlockedByRisk || reactiveGroups.has(allergenGroupKey(f)))) return false;
      return true;
    }),
    rotationOffset
  );

  const regularIron = completedIronFoods.filter(f => !ONCE_PER_WEEK_IRON_FOOD_IDS.has(f.id));
  const oncePerWeekIron = completedIronFoods.filter(f => {
    if (!ONCE_PER_WEEK_IRON_FOOD_IDS.has(f.id)) return false;
    const lastEaten = getLastEatenDate(f);
    if (!lastEaten) return true;
    const ago = daysBetween(lastEaten, today);
    return ago < 0 || ago >= 7;
  });

  const hemePool = regularIron.filter(f => getIronSourceType(f) === 'heme');
  const nonHemePool = regularIron.filter(f => getIronSourceType(f) === 'non-heme');
  const interleavedRegularIron: FoodItem[] = [];
  const maxLen = Math.max(hemePool.length, nonHemePool.length);
  for (let i = 0; i < maxLen; i++) {
    if (hemePool[i]) interleavedRegularIron.push(hemePool[i]);
    if (nonHemePool[i]) interleavedRegularIron.push(nonHemePool[i]);
  }

  const oncePerWeekRemaining = new Map<string, number>(oncePerWeekIron.map(f => [f.id, 1]));
  const liverPreferredDay = days.length >= 3 ? 2 : 0;
  let regularCursor = 0;

  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    let chosen: FoodItem | null = null;

    if (
      oncePerWeekIron.length > 0 &&
      (i === liverPreferredDay || (interleavedRegularIron.length === 0 && i === 0))
    ) {
      const liverCandidate = oncePerWeekIron.find(
        f => (oncePerWeekRemaining.get(f.id) ?? 0) > 0 && !day.slots.some(s => s.food.id === f.id)
      );
      if (liverCandidate) {
        chosen = liverCandidate;
        oncePerWeekRemaining.set(liverCandidate.id, (oncePerWeekRemaining.get(liverCandidate.id) ?? 1) - 1);
      }
    }

    if (!chosen && interleavedRegularIron.length > 0) {
      for (let offset = 0; offset < interleavedRegularIron.length; offset++) {
        const candidate = interleavedRegularIron[(regularCursor + offset) % interleavedRegularIron.length];
        if (!day.slots.some(s => s.food.id === candidate.id)) {
          chosen = candidate;
          regularCursor = (regularCursor + offset + 1) % interleavedRegularIron.length;
          break;
        }
      }
    }

    if (!chosen) continue;

    const sourceType = getIronSourceType(chosen);
    const isOncePerWeek = ONCE_PER_WEEK_IRON_FOOD_IDS.has(chosen.id);
    day.slots.push({
      kind: 'iron-rich',
      food: chosen,
      reason: isOncePerWeek
        ? 'מקור ברזל מן החי (עד פעם בשבוע בכמות קטנה)'
        : sourceType === 'heme'
          ? 'מקור ברזל מן החי (ספיגה גבוהה)'
          : 'מקור ברזל צמחי — מומלץ לצד ויטמין C',
    });
  }

  let newAllergens = 0;
  let newFoods = 0;
  let upkeepSlots = 0;
  let ironSlots = 0;
  for (const d of days) {
    for (const s of d.slots) {
      if (s.kind === 'new-allergen') newAllergens++;
      else if (s.kind === 'new-food') newFoods++;
      else if (s.kind === 'allergen-upkeep') upkeepSlots++;
      else if (s.kind === 'iron-rich') ironSlots++;
    }
  }

  return {
    days,
    allergensBlockedByRisk,
    hasCompletedIronFoods: completedIronFoods.length > 0,
    newFoodsLoggedToday,
    newAllergensLoggedToday,
    summary: { newAllergens, newFoods, upkeepSlots, ironSlots },
  };
};
