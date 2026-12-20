import type { Attempt, FoodItem, Preparation, Profile, Reaction } from '../types';
import { getBabyAgeInMonths, daysBetween } from './babyUtils';
import { countEatenExposures } from './security';

export type QuickLogBlockReason = 'reaction' | 'allergen-ack';

/**
 * Returns why a food cannot be one-tap quick-logged, or null if one-tap logging is safe.
 * Foods with a prior suspected allergic reaction MUST open the full form with the red
 * doctor-approval gate; unacknowledged allergens MUST show their first-exposure warnings first.
 */
export const getQuickLogBlockReason = (
  food: Pick<FoodItem, 'status' | 'isAllergen' | 'allergenWarningAcknowledged' | 'attempts'>
): QuickLogBlockReason | null => {
  if (food.status === 'רגישות/תגובה' || food.attempts.some(a => a.reaction === 'תגובה אלרגית')) {
    return 'reaction';
  }
  if (food.isAllergen && !food.allergenWarningAcknowledged) {
    return 'allergen-ack';
  }
  return null;
};

/** True when a food may be logged in one tap without opening its safety sheet first. */
export const canQuickLog = (
  food: Pick<FoodItem, 'status' | 'isAllergen' | 'allergenWarningAcknowledged' | 'attempts'>
): boolean => getQuickLogBlockReason(food) === null;

/** True when changing an attempt's reaction would erase the food's only recorded allergic reaction. */
export const doesEditRemoveLastReaction = (
  attempts: Pick<Attempt, 'id' | 'reaction'>[],
  attemptId: string,
  nextReaction?: Reaction
): boolean => {
  if (!nextReaction || nextReaction === 'תגובה אלרגית') return false;
  const target = attempts.find(a => a.id === attemptId);
  if (!target || target.reaction !== 'תגובה אלרגית') return false;
  return !attempts.some(a => a.id !== attemptId && a.reaction === 'תגובה אלרגית');
};

/** True when deleting an attempt would erase the food's only recorded allergic reaction. */
export const doesDeleteRemoveLastReaction = (
  attempts: Pick<Attempt, 'id' | 'reaction'>[],
  attemptId: string
): boolean => {
  const target = attempts.find(a => a.id === attemptId);
  if (!target || target.reaction !== 'תגובה אלרגית') return false;
  return !attempts.some(a => a.id !== attemptId && a.reaction === 'תגובה אלרגית');
};

/** Default preparation for a quick log, by food. */
export const getDefaultPreparationForFood = (food: FoodItem): Preparation => {
  if (['f10', 'f13', 'f50', 'f57', 'f58', 'f59', 'f60', 'f61', 'f63'].includes(food.id)) return 'מעוך';
  if (
    ['f24', 'f25', 'f45', 'f46', 'f47', 'f48', 'f49', 'f35', 'f40', 'f28', 'f51', 'f62', 'f66', 'f67', 's6', 's7', 's8', 's9', 's10'].includes(
      food.id
    )
  ) {
    return 'אחר';
  }
  if (['f42', 'f26', 'f52', 'f53', 'f54', 'f55'].includes(food.id)) return 'מבושל';
  return 'טחון';
};

/** Latest date the baby actually ate the food (refusals and reactions do not count). */
export const getLastEatenDate = (food: FoodItem): string | null => {
  let latest: string | null = null;
  for (const a of food.attempts) {
    if (a.reaction === 'סירב/ה' || a.reaction === 'תגובה אלרגית') continue;
    if (!latest || a.date > latest) latest = a.date;
  }
  return latest;
};

/** Days without an allergen before the app suggests offering it again. */
export const ALLERGEN_UPKEEP_DAYS = 7;

export interface AllergenUpkeepItem {
  food: FoodItem;
  /** Null when the allergen was marked "already eaten before the app" with no logged attempts yet. */
  lastEaten: string | null;
  daysSince: number | null;
  due: boolean;
  introducedPriorOnly?: boolean;
}

/**
 * Allergens that are already in the baby's diet and should keep being offered
 * regularly. Foods with a suspected reaction are excluded — those wait for the doctor.
 * Allergens marked as introduced before the app (without a logged date yet) are
 * flagged as due so parents remember to keep offering them this week.
 */
export const getAllergenUpkeep = (foods: FoodItem[], today: string): AllergenUpkeepItem[] =>
  foods
    .filter(
      f =>
        f.isAllergen &&
        f.status !== 'רגישות/תגובה' &&
        (countEatenExposures(f.attempts) > 0 || f.introducedPrior === true)
    )
    .map(food => {
      const lastEaten = getLastEatenDate(food);
      if (!lastEaten) {
        return { food, lastEaten: null, daysSince: null, due: true, introducedPriorOnly: true };
      }
      const daysSince = daysBetween(lastEaten, today);
      return { food, lastEaten, daysSince, due: daysSince >= ALLERGEN_UPKEEP_DAYS };
    })
    .sort((a, b) => (b.daysSince ?? ALLERGEN_UPKEEP_DAYS) - (a.daysSince ?? ALLERGEN_UPKEEP_DAYS));

export interface SupplementPlan {
  vitaminD: boolean;
  iron: boolean;
}

/**
 * Supplements recommended for the baby's chronological age by the Israeli
 * Ministry of Health (Nutrition Division circular, Oct 2021): vitamin D from
 * birth to 12 months, iron from 4 to 18 months. Doses come from Tipat Halav.
 */
export const getSupplementPlan = (birthDate?: string, now: Date = new Date()): SupplementPlan | null => {
  const months = getBabyAgeInMonths(birthDate, now);
  if (months === null) return null;
  const plan = { vitaminD: months < 12, iron: months >= 4 && months < 18 };
  return plan.vitaminD || plan.iron ? plan : null;
};

/** Whether the supplement card should show today for this profile. */
export const shouldShowSupplements = (profile?: Profile): boolean =>
  Boolean(profile && !profile.supplementsHidden && getSupplementPlan(profile.birthDate));

/** Foods with the most recent attempts first, one entry per food. */
export const getRecentFoods = (foods: FoodItem[], limit = 6): FoodItem[] =>
  foods
    .filter(f => f.attempts.length > 0)
    .map(f => ({ food: f, last: f.attempts.reduce((max, a) => (a.date > max ? a.date : max), '') }))
    .sort((a, b) => b.last.localeCompare(a.last))
    .slice(0, limit)
    .map(x => x.food);

export interface ProgressStats {
  total: number;
  tried: number;
  completed: number;
  inProgress: number;
  sensitive: number;
  /** Percentage of library foods introduced (completed), shared across Home and Profile. */
  completedPct: number;
  triedPct: number;
}

/** Single source of truth for progress metrics across Home and Profile/Settings. */
export const getProgressStats = (foods: FoodItem[]): ProgressStats => {
  const total = foods.length;
  const tried = foods.filter(f => f.attempts.length > 0 || Boolean(f.introducedPrior)).length;
  const completed = foods.filter(f => f.status === 'הושלם').length;
  const inProgress = foods.filter(f => f.status === 'בתהליך').length;
  const sensitive = foods.filter(f => f.status === 'רגישות/תגובה').length;
  const denom = Math.max(total, 1);
  return {
    total,
    tried,
    completed,
    inProgress,
    sensitive,
    completedPct: total > 0 ? Math.min(Math.round((completed / denom) * 100), 100) : 0,
    triedPct: total > 0 ? Math.min(Math.round((tried / denom) * 100), 100) : 0,
  };
};
