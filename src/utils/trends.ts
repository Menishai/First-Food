/**
 * Pure analytics helpers powering the upgraded Trends screen:
 * 1. 12-Allergen clinical coverage matrix
 * 2. Weekly dietary variety (distinct foods + 5 core food groups)
 * 3. Daily iron-rich foods tracker with clinical Heme vs Non-Heme separation
 *    (explicitly excluding spinach `f36` due to high oxalates inhibiting absorption)
 * 4. "Try Again" suggestions for recently refused foods with texture/prep pivot ideas
 */
import type { AllergenGroup, Category, FoodItem, Preparation } from '../types';
import { CLINICAL_ALLERGEN_GROUPS, foodsInAllergenGroup } from '../reports/doctorReport';
import { daysBetween, getLocalDateString, parseLocalDate } from './babyUtils';
import { ALLERGEN_UPKEEP_DAYS, getLastEatenDate } from './insights';
import { countEatenExposures, REQUIRED_EXPOSURES } from './security';

export type IronSourceType = 'heme' | 'non-heme';

/**
 * High-bioavailability animal heme iron sources (dark-meat poultry, red meat, liver).
 */
export const HEME_IRON_FOOD_IDS: ReadonlySet<string> = new Set([
  'f20', // הודו אדום
  'f21', // בקר
  'f64', // כבד עוף
  'f65', // כבש
]);

/**
 * Plant non-heme iron sources (legumes, sesame/tahini, whole grains, tofu).
 * NOTE: Spinach (`f36`) is intentionally EXCLUDED because oxalates strongly inhibit
 * infant iron absorption.
 */
export const NON_HEME_IRON_FOOD_IDS: ReadonlySet<string> = new Set([
  'f22', // עדשים
  'f23', // חומוס
  'f24', // טחינה
  'f29', // שיבולת שועל
  'f34', // קינואה
  'f41', // טופו
  'f54', // כוסמת
]);

export const getIronSourceType = (food: Pick<FoodItem, 'id'>): IronSourceType | null => {
  if (HEME_IRON_FOOD_IDS.has(food.id)) return 'heme';
  if (NON_HEME_IRON_FOOD_IDS.has(food.id)) return 'non-heme';
  return null;
};

export type AllergenCoverageStatus = 'reaction' | 'due' | 'maintained' | 'in-progress' | 'untried';

export interface AllergenCoverageItem {
  id: AllergenGroup;
  shortName: string;
  fullName: string;
  status: AllergenCoverageStatus;
  eatenCount: number;
  daysSince: number | null;
  primaryFoodId: string | null;
}

const SHORT_ALLERGEN_NAMES: Record<AllergenGroup, string> = {
  peanut: 'בוטנים',
  egg: 'ביצה',
  sesame: 'שומשום',
  milk: 'חלב',
  fish: 'דגים',
  gluten: 'גלוטן',
  soy: 'סויה',
  almond: 'שקדים',
  walnut: 'אגוזי מלך',
  cashew: 'קשיו',
  pistachio: 'פיסטוק',
  hazelnut: 'אגוזי לוז',
};

export const getAllergenCoverage = (
  foods: FoodItem[],
  today = getLocalDateString()
): AllergenCoverageItem[] =>
  CLINICAL_ALLERGEN_GROUPS.map(mapping => {
    const matched = foodsInAllergenGroup(foods, mapping);
    let hasReaction = false;
    let hasPrior = false;
    let totalAttempts = 0;
    let totalEaten = 0;
    let lastEaten: string | null = null;
    let reactiveFoodId: string | null = null;
    let recentFoodId: string | null = null;

    for (const f of matched) {
      totalAttempts += f.attempts.length;
      totalEaten += countEatenExposures(f.attempts);
      if (f.introducedPrior) hasPrior = true;
      if (f.status === 'רגישות/תגובה' || f.attempts.some(a => a.reaction === 'תגובה אלרגית')) {
        hasReaction = true;
        if (!reactiveFoodId) reactiveFoodId = f.id;
      }
      const eatenDate = getLastEatenDate(f);
      if (eatenDate && (!lastEaten || eatenDate > lastEaten)) {
        lastEaten = eatenDate;
        recentFoodId = f.id;
      }
    }

    const daysSince = lastEaten ? Math.max(0, daysBetween(lastEaten, today)) : null;
    const isIntroduced = totalEaten >= REQUIRED_EXPOSURES || hasPrior;

    let status: AllergenCoverageStatus = 'untried';
    if (hasReaction) {
      status = 'reaction';
    } else if (isIntroduced) {
      status = daysSince === null || daysSince >= ALLERGEN_UPKEEP_DAYS ? 'due' : 'maintained';
    } else if (totalAttempts > 0) {
      status = 'in-progress';
    }

    return {
      id: mapping.id,
      shortName: SHORT_ALLERGEN_NAMES[mapping.id],
      fullName: mapping.name,
      status,
      eatenCount: totalEaten,
      daysSince,
      primaryFoodId: reactiveFoodId ?? recentFoodId ?? matched[0]?.id ?? null,
    };
  });

export const CORE_VARIETY_CATEGORIES: readonly Category[] = [
  'ירקות',
  'פירות',
  'חלבונים',
  'דגנים',
  'אלרגנים',
];

export interface WeeklyVarietyStats {
  distinctFoodsCount: number;
  totalEatenTastes: number;
  categoriesCovered: Category[];
  missingCategories: Category[];
  spicesCount: number;
}

export const getWeeklyVarietyStats = (
  foods: FoodItem[],
  today = getLocalDateString(),
  days = 7
): WeeklyVarietyStats => {
  const foodIds = new Set<string>();
  const spiceIds = new Set<string>();
  const categories = new Set<Category>();
  let totalEatenTastes = 0;

  for (const food of foods) {
    let eatenInWindow = false;
    for (const a of food.attempts) {
      if (a.reaction === 'סירב/ה' || a.reaction === 'תגובה אלרגית') continue;
      const gap = daysBetween(a.date, today);
      if (gap >= 0 && gap < days) {
        totalEatenTastes++;
        eatenInWindow = true;
      }
    }
    if (!eatenInWindow) continue;
    if (food.category === 'תיבול') {
      spiceIds.add(food.id);
    } else {
      foodIds.add(food.id);
      if (CORE_VARIETY_CATEGORIES.includes(food.category)) {
        categories.add(food.category);
      }
      if (food.isAllergen) {
        categories.add('אלרגנים');
      }
    }
  }

  const categoriesCovered = CORE_VARIETY_CATEGORIES.filter(c => categories.has(c));
  const missingCategories = CORE_VARIETY_CATEGORIES.filter(c => !categories.has(c));

  return {
    distinctFoodsCount: foodIds.size,
    totalEatenTastes,
    categoriesCovered,
    missingCategories,
    spicesCount: spiceIds.size,
  };
};

const HEBREW_SHORT_WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

export interface DailyIronEntry {
  date: string;
  weekdayLabel: string;
  hemeCount: number;
  nonHemeCount: number;
  foods: { id: string; name: string; icon: string; type: IronSourceType }[];
}

export interface WeeklyIronStats {
  days: DailyIronEntry[];
  daysWithIron: number;
  daysWithHeme: number;
  daysWithNonHeme: number;
}

const shiftIsoDate = (iso: string, offsetDays: number): string => {
  const base = parseLocalDate(iso);
  if (!base) return iso;
  base.setDate(base.getDate() + offsetDays);
  return getLocalDateString(base);
};

export const getWeeklyIronStats = (
  foods: FoodItem[],
  today = getLocalDateString(),
  windowDays = 7
): WeeklyIronStats => {
  const dayMap = new Map<string, DailyIronEntry>();
  const orderedDates: string[] = [];

  for (let i = windowDays - 1; i >= 0; i--) {
    const date = shiftIsoDate(today, -i);
    const parsed = parseLocalDate(date);
    const weekdayLabel = i === 0 ? 'היום' : parsed ? HEBREW_SHORT_WEEKDAYS[parsed.getDay()] : date.slice(5);
    orderedDates.push(date);
    dayMap.set(date, { date, weekdayLabel, hemeCount: 0, nonHemeCount: 0, foods: [] });
  }

  for (const food of foods) {
    const sourceType = getIronSourceType(food);
    if (!sourceType) continue;
    const seenDatesForFood = new Set<string>();
    for (const a of food.attempts) {
      if (a.reaction === 'סירב/ה' || a.reaction === 'תגובה אלרגית') continue;
      const bucket = dayMap.get(a.date);
      if (!bucket || seenDatesForFood.has(a.date)) continue;
      seenDatesForFood.add(a.date);
      if (sourceType === 'heme') bucket.hemeCount++;
      else bucket.nonHemeCount++;
      bucket.foods.push({ id: food.id, name: food.name, icon: food.icon, type: sourceType });
    }
  }

  const days = orderedDates.map(d => dayMap.get(d)!);
  return {
    days,
    daysWithIron: days.filter(d => d.hemeCount > 0 || d.nonHemeCount > 0).length,
    daysWithHeme: days.filter(d => d.hemeCount > 0).length,
    daysWithNonHeme: days.filter(d => d.nonHemeCount > 0).length,
  };
};

export interface TryAgainItem {
  food: FoodItem;
  refusalCount: number;
  lastPreparation?: Preparation;
  daysSinceLast: number;
  suggestion: string;
}

const getPrepPivotSuggestion = (food: FoodItem, lastPrep?: Preparation): string => {
  if (lastPrep === 'טחון') {
    return food.category === 'פירות' || food.category === 'ירקות'
      ? 'בפעם הקודמת הוגש טחון — נסו מעוך גס במזלג או רצועה רכה לאחיזה עצמית.'
      : 'בפעם הקודמת הוגש טחון — נסו מרקם מעוך עדין או ערבוב בכפית עם מאכל אהוב.';
  }
  if (lastPrep === 'מעוך') {
    return 'בפעם הקודמת הוגש מעוך — נסו אידוי רך, אפייה עם מעט שמן זית או טחינה חלקה יותר.';
  }
  if (lastPrep === 'מאודה' || lastPrep === 'מבושל') {
    return 'בפעם הקודמת הוגש מאודה/מבושל — נסו לשלב עם ירק מתקתק (בטטה/אבוקדו) או קמצוץ תיבול עדין.';
  }
  if (lastPrep === 'חי') {
    return 'בפעם הקודמת הוגש טרי — נסו לאדות קלות לריכוך עדין או לגרד דק לתוך יוגורט/דייסה.';
  }
  return 'נסו צורת הגשה, מרקם או שילוב שונה — רוב התינוקות זקוקים ל-8–15 חשיפות רגועות.';
};

export const getTryAgainSuggestions = (
  foods: FoodItem[],
  today = getLocalDateString(),
  limit = 4
): TryAgainItem[] =>
  foods
    .filter(f => {
      if (f.status === 'רגישות/תגובה' || f.status === 'הושלם' || f.isAromaticOnly) return false;
      if (f.attempts.length === 0) return false;
      return f.attempts[0].reaction === 'סירב/ה';
    })
    .map(food => {
      const latest = food.attempts[0];
      const refusalCount = food.attempts.filter(a => a.reaction === 'סירב/ה').length;
      const daysSinceLast = Math.max(0, daysBetween(latest.date, today));
      return {
        food,
        refusalCount,
        lastPreparation: latest.preparation,
        daysSinceLast,
        suggestion: getPrepPivotSuggestion(food, latest.preparation),
      };
    })
    .sort((a, b) => b.daysSinceLast - a.daysSinceLast)
    .slice(0, limit);
