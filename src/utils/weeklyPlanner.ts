/**
 * Smart 7-day feeding planner (pure, deterministic, clinically conservative).
 *
 * Enforces all Sprint 1–4 safety invariants:
 * - Never schedules allergens when allergyRisk is reported without doctor approval.
 * - Never schedules any food from an allergenGroup with a recorded allergic reaction.
 * - Enforces >= 3 days spacing between new allergen groups (both from historical first
 *   exposures and within the generated 7-day plan), always tagged for morning + 2h watch.
 * - Enforces AT MOST ONE new (uncompleted) food on any single day (so reactions stay
 *   attributable). Iron-rich daily anchors only use already-completed safe iron foods
 *   (and never count spinach `f36`).
 * - Weaves in due allergen upkeep foods so introduced allergens stay in rotation.
 */
import type { AllergyRisk, Category, FeedingStyle, FoodItem } from '../types';
import { daysBetween, getLocalDateString, parseLocalDate } from './babyUtils';
import { getAllergenUpkeep } from './insights';
import {
  getAllergenGroupFirstDates,
  NEW_ALLERGEN_SPACING_DAYS,
  wasLoggedToday,
} from './recommendations';
import { getIronSourceType } from './trends';

export type WeeklySlotKind = 'new-allergen' | 'new-food' | 'allergen-upkeep' | 'iron-rich';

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

  const usedNewFoodIds = new Set<string>();
  const dayHasNew = new Set<number>();
  const dayHasNewAllergen = new Set<number>();
  let scheduledNewAllergenDate = lastNewAllergenDate;
  let allergenCursor = 0;

  // Schedule up to 2 new allergens across the 7-day window, spaced >= 3 days apart.
  for (const day of days) {
    if (allergenCursor >= uniqueAllergenCandidates.length) break;
    if (dayHasNewAllergen.size >= 2) break;
    if (scheduledNewAllergenDate && daysBetween(scheduledNewAllergenDate, day.date) < NEW_ALLERGEN_SPACING_DAYS) {
      continue;
    }

    // Pick first candidate not already logged today (for day 0)
    let picked: FoodItem | null = null;
    while (allergenCursor < uniqueAllergenCandidates.length) {
      const candidate = uniqueAllergenCandidates[allergenCursor++];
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
  }

  // 2. Candidate pool for new non-allergen foods (spaced >= 2 days, varying categories, never on allergen day).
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
  let lastNewFoodDay = -99;
  let lastPickedCategory: Category | null = null;

  for (const day of days) {
    if (dayHasNew.has(day.dayIndex)) continue;
    if (day.dayIndex - lastNewFoodDay < NEW_FOOD_MIN_GAP_DAYS) continue;
    // Also keep at least 1 day clear right after a new allergen day for clean observation.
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

  // 3. Allergen Upkeep (already introduced, non-reactive allergens kept in regular rotation).
  const upkeepList = getAllergenUpkeep(foods, today).filter(
    item => !reactiveGroups.has(allergenGroupKey(item.food)) && !usedNewFoodIds.has(item.food.id)
  );
  if (upkeepList.length > 0) {
    const upkeepDays = days.filter(d => !dayHasNewAllergen.has(d.dayIndex));
    const maxUpkeepSlots = Math.min(upkeepDays.length, Math.max(upkeepList.length, 3));
    for (let i = 0; i < maxUpkeepSlots; i++) {
      const targetDay = upkeepDays[i];
      const item = upkeepList[i % upkeepList.length];
      if (!targetDay || !item) continue;
      if (targetDay.slots.some(s => s.food.id === item.food.id)) continue;
      targetDay.slots.push({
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

  // 4. Daily Iron-Rich Anchor — STRICTLY already-completed safe iron foods (never adds a 2nd new food,
  // never includes spinach `f36`, never includes reactive foods or unapproved allergens).
  const completedIronFoods = rotateList(
    foods.filter(f => {
      if (f.status !== 'הושלם') return false;
      if (getIronSourceType(f) === null) return false;
      if (f.isAllergen && (allergensBlockedByRisk || reactiveGroups.has(allergenGroupKey(f)))) return false;
      return true;
    }),
    rotationOffset
  );

  // Interleave heme and non-heme iron foods so the week balances animal & plant sources.
  const hemePool = completedIronFoods.filter(f => getIronSourceType(f) === 'heme');
  const nonHemePool = completedIronFoods.filter(f => getIronSourceType(f) === 'non-heme');
  const interleavedIron: FoodItem[] = [];
  const maxLen = Math.max(hemePool.length, nonHemePool.length);
  for (let i = 0; i < maxLen; i++) {
    if (hemePool[i]) interleavedIron.push(hemePool[i]);
    if (nonHemePool[i]) interleavedIron.push(nonHemePool[i]);
  }

  if (interleavedIron.length > 0) {
    for (let i = 0; i < days.length; i++) {
      const day = days[i];
      // Find a completed iron food not already scheduled on this day (e.g., if tahini is already upkeep today).
      let chosen: FoodItem | null = null;
      for (let offset = 0; offset < interleavedIron.length; offset++) {
        const candidate = interleavedIron[(i + offset) % interleavedIron.length];
        if (!day.slots.some(s => s.food.id === candidate.id)) {
          chosen = candidate;
          break;
        }
      }
      if (!chosen) continue;
      const sourceType = getIronSourceType(chosen);
      day.slots.push({
        kind: 'iron-rich',
        food: chosen,
        reason:
          sourceType === 'heme'
            ? 'מקור ברזל מן החי (ספיגה גבוהה)'
            : 'מקור ברזל צמחי — מומלץ לצד ויטמין C',
      });
    }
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
    hasCompletedIronFoods: interleavedIron.length > 0,
    summary: { newAllergens, newFoods, upkeepSlots, ironSlots },
  };
};
