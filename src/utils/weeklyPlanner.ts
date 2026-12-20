/**
 * Smart 7-day feeding planner (pure, deterministic, clinically conservative).
 *
 * Enforces all Sprint 1–4 safety invariants:
 * - Never schedules allergens when allergyRisk is reported without doctor approval.
 * - Never schedules any food from an allergenGroup with a recorded allergic reaction.
 * - Respects what was ALREADY logged today: if a new (not-yet-completed) food was logged
 *   today, Day 0 gets NO new food; if a new allergen was logged today, Day 1 also stays
 *   clear for observation and the next new allergen waits >= 3 days.
 * - Enforces >= 3 days spacing between new allergen groups (both from historical first
 *   exposures and within the generated 7-day plan), always tagged for morning + 2h watch.
 * - Enforces AT MOST ONE new (uncompleted) food on any single day.
 * - Daily iron-rich anchors pull ONLY from already-completed safe iron foods, NEVER count
 *   spinach (`f36`), and STRICTLY cap chicken liver (`f64`) to at most ONCE per week (0
 *   times if already eaten within the last 6 days) to prevent excess Vitamin A.
 * - Spreads allergen upkeep across non-consecutive days (>= 2–3 day gap per allergen).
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
import { getIronSourceType } from './trends';

export type WeeklySlotKind = 'new-allergen' | 'new-food' | 'allergen-upkeep' | 'iron-rich';

/** Iron-rich foods capped at once per week (chicken liver: excess Vitamin A risk). */
export const ONCE_PER_WEEK_IRON_FOOD_IDS: ReadonlySet<string> = new Set(['f64']);

export interface WeeklyPlanSlot {
  kind: WeeklySlotKind;
  food: FoodItem;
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

  // Earliest date on which a brand-new allergen group can be scheduled safely.
  const firstDatesByGroup = getAllergenGroupFirstDates(foods);
  let lastNewAllergenDate: string | null = null;
  for (const firstDate of firstDatesByGroup.values()) {
    if (firstDate <= today && (!lastNewAllergenDate || firstDate > lastNewAllergenDate)) {
      lastNewAllergenDate = firstDate;
    }
  }
  // If an early allergen exposure was already logged today, treat today as an allergen day.
  if (newAllergensLoggedToday.length > 0) {
    lastNewAllergenDate = today;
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

  // Track which days already have a new food / new allergen (including Day 0 if logged today!).
  const usedNewFoodIds = new Set<string>(newFoodsLoggedToday.map(f => f.id));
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

  // 1. Candidate pool for new / in-progress allergens (built-in, non-reactive, within stage first).
  const stageSort = (a: FoodItem, b: FoodItem) => {
    const aIn = (a.recommendedPhase ?? 1) <= stageCap ? 0 : 1;
    const bIn = (b.recommendedPhase ?? 1) <= stageCap ? 0 : 1;
    if (aIn !== bIn) return aIn - bIn;
    return (a.recommendedPhase ?? 1) - (b.recommendedPhase ?? 1);
  };

  const eligibleNewAllergensRaw = allergensBlockedByRisk
    ? []
    : foods
        .filter(
          f =>
            !f.id.startsWith('custom-') &&
            !f.isAromaticOnly &&
            f.isAllergen &&
            (f.status === 'נעול' || f.status === 'בתהליך') &&
            !reactiveGroups.has(allergenGroupKey(f)) &&
            !introducedGroups.has(allergenGroupKey(f))
        )
        .sort(stageSort);

  // Deduplicate by allergenGroup so we don't schedule both peanut butter and Bamba in the same week.
  const uniqueAllergenCandidates: FoodItem[] = [];
  const seenCandidateGroups = new Set<string>();
  for (const f of rotateList(eligibleNewAllergensRaw, rotationOffset)) {
    const g = allergenGroupKey(f);
    if (seenCandidateGroups.has(g)) continue;
    seenCandidateGroups.add(g);
    uniqueAllergenCandidates.push(f);
  }

  let scheduledNewAllergenDate = lastNewAllergenDate;
  let scheduledNewAllergenCount = 0;
  let allergenCursor = 0;

  // Schedule up to 2 new allergens across the 7-day window, spaced >= 3 days apart.
  for (const day of days) {
    if (allergenCursor >= uniqueAllergenCandidates.length) break;
    if (scheduledNewAllergenCount >= 2) break;
    if (dayHasNew.has(day.dayIndex)) continue;
    if (scheduledNewAllergenDate && daysBetween(scheduledNewAllergenDate, day.date) < NEW_ALLERGEN_SPACING_DAYS) {
      continue;
    }

    let picked: FoodItem | null = null;
    while (allergenCursor < uniqueAllergenCandidates.length) {
      const candidate = uniqueAllergenCandidates[allergenCursor++];
      if (usedNewFoodIds.has(candidate.id)) continue;
      if (day.dayIndex === 0 && wasLoggedToday(candidate, today)) continue;
      picked = candidate;
      break;
    }
    if (!picked) break;

    day.slots.push({
      kind: 'new-allergen',
      food: picked,
      timeBadge: 'בבוקר · השגחה שעתיים',
      reason:
        picked.status === 'בתהליך'
          ? 'המשך חשיפה לאלרגן בבוקר (עם מרווח בטוח)'
          : 'חשיפה ראשונה לאלרגן חדש בבוקר, ביום בריא',
    });
    usedNewFoodIds.add(picked.id);
    dayHasNew.add(day.dayIndex);
    dayHasNewAllergen.add(day.dayIndex);
    scheduledNewAllergenDate = day.date;
    scheduledNewAllergenCount++;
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
    // Keep the day right after a new allergen clear for clean observation.
    if (dayHasNewAllergen.has(day.dayIndex - 1)) continue;

    const pool = rotatedNewFoods.filter(
      f => !usedNewFoodIds.has(f.id) && !(day.dayIndex === 0 && wasLoggedToday(f, today))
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
    usedNewFoodIds.add(picked.id);
    dayHasNew.add(day.dayIndex);
    lastNewFoodDay = day.dayIndex;
    lastPickedCategory = picked.category;
  }

  // 3. Allergen Upkeep — spread non-consecutively across the week (never 2 days in a row for the same allergen!).
  const upkeepList = getAllergenUpkeep(foods, today).filter(
    item => !reactiveGroups.has(allergenGroupKey(item.food)) && !usedNewFoodIds.has(item.food.id)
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

  // Separate unrestricted daily iron anchors from once-per-week foods (chicken liver `f64`).
  const regularIron = completedIronFoods.filter(f => !ONCE_PER_WEEK_IRON_FOOD_IDS.has(f.id));
  const oncePerWeekIron = completedIronFoods.filter(f => {
    if (!ONCE_PER_WEEK_IRON_FOOD_IDS.has(f.id)) return false;
    const lastEaten = getLastEatenDate(f);
    if (!lastEaten) return true;
    const ago = daysBetween(lastEaten, today);
    // If eaten within the last 6 days (including today), do NOT schedule liver again this week!
    return ago < 0 || ago >= 7;
  });

  // Interleave regular heme & non-heme foods so the week balances animal & plant sources.
  const hemePool = regularIron.filter(f => getIronSourceType(f) === 'heme');
  const nonHemePool = regularIron.filter(f => getIronSourceType(f) === 'non-heme');
  const interleavedRegularIron: FoodItem[] = [];
  const maxLen = Math.max(hemePool.length, nonHemePool.length);
  for (let i = 0; i < maxLen; i++) {
    if (hemePool[i]) interleavedRegularIron.push(hemePool[i]);
    if (nonHemePool[i]) interleavedRegularIron.push(nonHemePool[i]);
  }

  const oncePerWeekRemaining = new Map<string, number>(oncePerWeekIron.map(f => [f.id, 1]));
  const liverPreferredDay = days.length >= 3 ? 2 : 0; // mid-week slot for optional 1x liver
  let regularCursor = 0;

  for (let i = 0; i < days.length; i++) {
    const day = days[i];
    let chosen: FoodItem | null = null;

    // Schedule at most ONE once-per-week food (e.g. chicken liver) on its preferred day (or day 0 if it's the only iron food).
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
