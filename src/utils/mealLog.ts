/**
 * Pure clinical safety rules for multi-food meal logging ("תיעוד ארוחה").
 *
 * Key safety invariants:
 * 1. Foods with a prior suspected allergic reaction MUST be logged individually
 *    through the FoodModal doctor-approval gate — NEVER inside a combined meal.
 * 2. Unacknowledged allergens MUST have their first-exposure warning read first.
 * 3. AT MOST ONE new (not-yet-completed) food per combined meal! Already-completed
 *    foods (`status === 'הושלם'`) may be combined freely (2–5 items total).
 *    This guarantees that if a delayed reaction occurs, the parent and doctor know
 *    unambiguously which new food caused it.
 */
import type { FoodItem } from '../types';
import { getQuickLogBlockReason } from './insights';

export const MIN_MEAL_FOODS = 2;
export const MAX_MEAL_FOODS = 5;
export const MAX_NEW_FOODS_PER_MEAL = 1;

/** True when a food is not yet completed (`הושלם`), so introducing it requires clean attribution. */
export const isFoodNewForMeal = (food: Pick<FoodItem, 'status'>): boolean =>
  food.status !== 'הושלם';

export type MealPickBlockReason = 'reaction' | 'allergen-ack' | 'second-new-food' | 'max-foods';

/**
 * Checks whether `candidate` may be added to `currentSelected` inside the meal picker.
 * Returns null if allowed, or the specific reason it is blocked.
 */
export const getMealPickBlockReason = (
  candidate: FoodItem,
  currentSelected: FoodItem[]
): MealPickBlockReason | null => {
  if (currentSelected.some(f => f.id === candidate.id)) return null;

  const quickBlock = getQuickLogBlockReason(candidate);
  if (quickBlock === 'reaction') return 'reaction';
  if (quickBlock === 'allergen-ack') return 'allergen-ack';

  if (currentSelected.length >= MAX_MEAL_FOODS) return 'max-foods';

  const existingNewCount = currentSelected.filter(isFoodNewForMeal).length;
  if (isFoodNewForMeal(candidate) && existingNewCount >= MAX_NEW_FOODS_PER_MEAL) {
    return 'second-new-food';
  }

  return null;
};

export interface MealValidationResult {
  valid: boolean;
  error?: string;
  newFoods: FoodItem[];
  completedFoods: FoodItem[];
  reactiveFoods: FoodItem[];
  unackedAllergens: FoodItem[];
}

export const validateMealSelection = (selectedFoods: FoodItem[]): MealValidationResult => {
  const reactiveFoods = selectedFoods.filter(f => getQuickLogBlockReason(f) === 'reaction');
  const unackedAllergens = selectedFoods.filter(f => getQuickLogBlockReason(f) === 'allergen-ack');
  const newFoods = selectedFoods.filter(isFoodNewForMeal);
  const completedFoods = selectedFoods.filter(f => !isFoodNewForMeal(f));

  if (reactiveFoods.length > 0) {
    return {
      valid: false,
      error: `לא ניתן לכלול בארוחה משולבת מזון שתועדה לו תגובה אלרגית (${reactiveFoods.map(f => f.name).join(', ')}). יש לפתוח את כרטיס המאכל ולאשר עם רופא.`,
      newFoods,
      completedFoods,
      reactiveFoods,
      unackedAllergens,
    };
  }

  if (unackedAllergens.length > 0) {
    return {
      valid: false,
      error: `לפני שילוב אלרגן חדש (${unackedAllergens.map(f => f.name).join(', ')}), יש לפתוח את כרטיס המאכל ולאשר את הנחיות הבטיחות.`,
      newFoods,
      completedFoods,
      reactiveFoods,
      unackedAllergens,
    };
  }

  if (selectedFoods.length < MIN_MEAL_FOODS) {
    return {
      valid: false,
      error: `בחרו לפחות ${MIN_MEAL_FOODS} מזונות לארוחה משולבת (לטעימה בודדת השתמשו בתיעוד המהיר).`,
      newFoods,
      completedFoods,
      reactiveFoods,
      unackedAllergens,
    };
  }

  if (selectedFoods.length > MAX_MEAL_FOODS) {
    return {
      valid: false,
      error: `ניתן לתעד עד ${MAX_MEAL_FOODS} מזונות בארוחה אחת.`,
      newFoods,
      completedFoods,
      reactiveFoods,
      unackedAllergens,
    };
  }

  if (newFoods.length > MAX_NEW_FOODS_PER_MEAL) {
    return {
      valid: false,
      error:
        'בטיחות טעימות: ניתן לשלב לכל היותר מזון חדש אחד (שטרם הושלם) בארוחה אחת — כדי שאם תופיע תגובה נדע בוודאות מה הגורם.',
      newFoods,
      completedFoods,
      reactiveFoods,
      unackedAllergens,
    };
  }

  return {
    valid: true,
    newFoods,
    completedFoods,
    reactiveFoods,
    unackedAllergens,
  };
};
