import type { AllergyRisk, Category, FoodItem } from '../types';
import { daysBetween } from './babyUtils';
import { countEatenExposures, REQUIRED_EXPOSURES } from './security';

/** Minimum days between introducing two different new allergens. */
export const NEW_ALLERGEN_SPACING_DAYS = 3;

export interface DailyRecommendationOptions {
  foods: FoodItem[];
  recommendedStage: 0 | 1 | 2 | 3;
  today: string;
  allergyRisk?: AllergyRisk;
  allergyRiskDoctorApproved?: boolean;
  /** Food ids the parent skipped today ("הציעו משהו אחר"). */
  skippedIds?: ReadonlySet<string>;
}

const hasAnyAllergyRisk = (risk?: AllergyRisk): boolean =>
  Boolean(risk?.eczema || risk?.foodAllergy || risk?.familyHistory);

/** Earliest attempt date recorded for a food (any reaction), or null if untried. */
export const getFirstAttemptDate = (food: FoodItem): string | null => {
  let earliest: string | null = null;
  for (const a of food.attempts) {
    if (!earliest || a.date < earliest) earliest = a.date;
  }
  return earliest;
};

/** True when the food already has an attempt recorded for `today`. */
export const wasLoggedToday = (food: FoodItem, today: string): boolean =>
  food.attempts.some(a => a.date === today);

/**
 * True when a food was NOT yet completed before `today` (neither marked `introducedPrior`
 * nor having reached 3 eaten exposures strictly prior to `today`).
 */
export const wasNewBeforeToday = (food: FoodItem, today: string): boolean => {
  if (food.introducedPrior === true) return false;
  const priorEaten = countEatenExposures(food.attempts.filter(a => a.date < today));
  return priorEaten < REQUIRED_EXPOSURES;
};

/**
 * Non-aromatic foods that were still new (not yet completed before today) and already
 * have at least one attempt logged on `today`. Shared across HomeView, WeeklyPlanner,
 * MealLogModal, and FoodModal so every screen respects the same "one new food per day" rule.
 */
export const getNewFoodsLoggedToday = (foods: FoodItem[], today: string): FoodItem[] =>
  foods.filter(f => !f.isAromaticOnly && wasLoggedToday(f, today) && wasNewBeforeToday(f, today));

/** Subset of `getNewFoodsLoggedToday` that are allergens. */
export const getNewAllergensLoggedToday = (foods: FoodItem[], today: string): FoodItem[] =>
  getNewFoodsLoggedToday(foods, today).filter(f => f.isAllergen);

/**
 * Familiar (already completed) safe foods not yet logged today, suggested on Home
 * when the baby has already tried a new food today.
 */
export const getFamiliarSuggestionsForToday = (foods: FoodItem[], today: string, limit = 3): FoodItem[] =>
  foods
    .filter(
      f =>
        !f.isAromaticOnly &&
        f.status === 'הושלם' &&
        !wasLoggedToday(f, today) &&
        !f.attempts.some(a => a.reaction === 'תגובה אלרגית')
    )
    .sort((a, b) => {
      // Prefer foods not eaten very recently so the baby gets gentle variety
      const aLast = a.attempts[0]?.date ?? '0000-00-00';
      const bLast = b.attempts[0]?.date ?? '0000-00-00';
      return aLast.localeCompare(bLast);
    })
    .slice(0, limit);

const allergenGroupKey = (food: FoodItem): string => food.allergenGroup ?? food.id;

/**
 * Earliest attempt date recorded for each allergen group (across all foods in that group,
 * e.g. both Bamba and peanut butter share `peanut`).
 */
export const getAllergenGroupFirstDates = (foods: FoodItem[]): Map<string, string> => {
  const firstByGroup = new Map<string, string>();
  for (const food of foods) {
    if (!food.isAllergen || food.attempts.length === 0) continue;
    const firstDate = getFirstAttemptDate(food);
    if (!firstDate) continue;
    const key = allergenGroupKey(food);
    const prev = firstByGroup.get(key);
    if (!prev || firstDate < prev) firstByGroup.set(key, firstDate);
  }
  return firstByGroup;
};

/**
 * Allergen groups whose VERY FIRST exposure across all foods in that group occurred
 * within the last `NEW_ALLERGEN_SPACING_DAYS` days (0, 1, or 2 days ago).
 */
export const getRecentNewAllergenGroups = (foods: FoodItem[], today: string): Set<string> => {
  const recent = new Set<string>();
  const firstByGroup = getAllergenGroupFirstDates(foods);
  for (const [group, firstDate] of firstByGroup) {
    const gap = daysBetween(firstDate, today);
    if (gap >= 0 && gap < NEW_ALLERGEN_SPACING_DAYS) recent.add(group);
  }
  return recent;
};

/**
 * True when any allergen group was introduced for the very first time within the last
 * `NEW_ALLERGEN_SPACING_DAYS` days (i.e. 0, 1 or 2 days ago).
 */
export const hasRecentNewAllergen = (foods: FoodItem[], today: string): boolean =>
  getRecentNewAllergenGroups(foods, today).size > 0;

/** Most recent logged food category (ordered by date desc, then time desc), or null. */
export const getLastLoggedCategory = (foods: FoodItem[]): Category | null => {
  let latestKey = '';
  let latestCategory: Category | null = null;
  for (const food of foods) {
    if (food.isAromaticOnly) continue;
    for (const a of food.attempts) {
      const key = `${a.date}T${a.time ?? '00:00'}`;
      if (key > latestKey) {
        latestKey = key;
        latestCategory = food.category;
      }
    }
  }
  return latestCategory;
};

/**
 * Returns an ordered list of safe, varied daily food candidates:
 * 1. Never recommends completed, allergic-reaction, aromatic-only, or custom foods.
 * 2. Never recommends a food already logged today.
 * 3. When `allergyRisk` is reported and not yet doctor-approved, skips allergens.
 * 4. Enforces a 3-day gap before suggesting another new (untried) allergen.
 * 5. Prefers foods at or below `recommendedStage`, and prefers a different category
 *    from the most recently logged taste to encourage dietary variety.
 */
export const getRankedDailyRecommendations = ({
  foods,
  recommendedStage,
  today,
  allergyRisk,
  allergyRiskDoctorApproved,
}: Omit<DailyRecommendationOptions, 'skippedIds'>): FoodItem[] => {
  const stageCap = Math.max(recommendedStage, 1);
  const blockAllAllergens = hasAnyAllergyRisk(allergyRisk) && !allergyRiskDoctorApproved;
  const firstByGroup = getAllergenGroupFirstDates(foods);
  const recentNewGroups = getRecentNewAllergenGroups(foods, today);
  const blockNewAllergenGroups = recentNewGroups.size > 0;
  const reactiveAllergenGroups = new Set<string>();
  for (const food of foods) {
    if (food.isAllergen && (food.status === 'רגישות/תגובה' || food.attempts.some(a => a.reaction === 'תגובה אלרגית'))) {
      reactiveAllergenGroups.add(allergenGroupKey(food));
    }
  }
  const lastCategory = getLastLoggedCategory(foods);

  const eligible = foods.filter(food => {
    if (food.id.startsWith('custom-') || food.isAromaticOnly) return false;
    if (food.status !== 'נעול' && food.status !== 'בתהליך') return false;
    if (wasLoggedToday(food, today)) return false;
    if (food.isAllergen) {
      if (blockAllAllergens) return false;
      if (reactiveAllergenGroups.has(allergenGroupKey(food))) return false;
      const groupAlreadyIntroduced = firstByGroup.has(allergenGroupKey(food));
      if (blockNewAllergenGroups && !groupAlreadyIntroduced) return false;
    }
    return true;
  });

  const tierOf = (food: FoodItem): number => {
    const withinStage = (food.recommendedPhase || 1) <= stageCap;
    const differentCategory = !lastCategory || food.category !== lastCategory;
    if (withinStage && differentCategory) return 0;
    if (withinStage) return 1;
    if (differentCategory) return 2;
    return 3;
  };

  return eligible
    .map((food, index) => ({ food, tier: tierOf(food), index }))
    .sort((a, b) => a.tier - b.tier || a.index - b.index)
    .map(item => item.food);
};

/** Picks the top daily recommendation, skipping any ids the parent dismissed today. */
export const getDailyRecommendation = (options: DailyRecommendationOptions): FoodItem | null => {
  const candidates = getRankedDailyRecommendations(options);
  if (candidates.length === 0) return null;
  if (!options.skippedIds || options.skippedIds.size === 0) return candidates[0];
  return candidates.find(f => !options.skippedIds!.has(f.id)) ?? candidates[0];
};
