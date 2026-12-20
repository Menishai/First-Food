import type { AllergenGroup, FoodItem } from '../types';

interface SynonymRule {
  triggers: readonly string[];
  allergenGroups?: readonly AllergenGroup[];
  foodIds?: readonly string[];
  categories?: readonly string[];
  isAllergenOnly?: boolean;
}

const SYNONYM_RULES: readonly SynonymRule[] = [
  {
    triggers: ['אגוז', 'אגוזים', 'פיצוחים', 'שקד', 'שקדים'],
    allergenGroups: ['almond', 'walnut', 'cashew', 'pistachio', 'hazelnut'],
  },
  {
    triggers: ['בוטן', 'בוטנים', 'חטיף'],
    allergenGroups: ['peanut'],
  },
  {
    triggers: ['שומשום', 'חלבה', 'טחינה'],
    allergenGroups: ['sesame'],
  },
  {
    triggers: ['חלב', 'חלבי', 'מוצרי חלב', 'גבינה', 'קוטג', 'יוגורט', 'אשל', 'לבן', 'חמאה', 'מוצרלה'],
    allergenGroups: ['milk'],
  },
  {
    triggers: ['דג', 'דגים', 'פילה'],
    allergenGroups: ['fish'],
  },
  {
    triggers: ['ביצה', 'ביצים', 'חביתה'],
    allergenGroups: ['egg'],
  },
  {
    triggers: ['גלוטן', 'חיטה', 'דגנים עם גלוטן', 'ספגטי', 'מקרוני', 'אטריות', 'פתיתים', 'לחם', 'פיתה', 'טוסט', 'קוסקוס', 'בורגול'],
    allergenGroups: ['gluten'],
  },
  {
    triggers: ['סויה', 'טופו'],
    allergenGroups: ['soy'],
  },
  {
    triggers: ['קטניות', 'עדשים', 'חומוס', 'אפונה', 'שעועית'],
    foodIds: ['f22', 'f23', 'f8', 'f9', 'f41'],
  },
  {
    triggers: ['בשר', 'עופות', 'חלבון מן החי', 'ברזל', 'כבד', 'כבש'],
    foodIds: ['f19', 'f20', 'f21', 'f64', 'f65'],
  },
  {
    triggers: ['פירות יער', 'גרגרים'],
    foodIds: ['f38', 'f59'],
  },
  {
    triggers: ['הדר', 'הדרים', 'פרי הדר', 'ויטמין c'],
    foodIds: ['f43', 'f58'],
  },
  {
    triggers: ['כתום', 'כתומים'],
    foodIds: ['f1', 'f2', 'f4', 'f33', 'f16', 'f43', 'f60', 'f61'],
  },
  {
    triggers: ['קוואקר', 'דייסה'],
    foodIds: ['f29', 'f30', 'f54'],
  },
  {
    triggers: ['תבלין', 'תבלינים', 'עשבי תיבול', 'ירוקים'],
    categories: ['תיבול'],
  },
  {
    triggers: ['אלרגן', 'אלרגנים'],
    isAllergenOnly: true,
  },
];

const normalizeHe = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/['"`׳״]/g, '');

/**
 * Matches a food against a user search query, supporting direct Hebrew name/category
 * substrings plus common parent synonyms (e.g. "אגוזים", "חלבי", "דגים", "קטניות", "גלוטן").
 */
export const matchesFoodSearch = (food: FoodItem, rawQuery: string): boolean => {
  const q = normalizeHe(rawQuery);
  if (!q) return true;

  const name = normalizeHe(food.name);
  const category = normalizeHe(food.category);
  if (name.includes(q) || category.includes(q)) return true;

  for (const rule of SYNONYM_RULES) {
    const matchedTrigger = rule.triggers.some(trigger => {
      const t = normalizeHe(trigger);
      return q.includes(t) || (q.length >= 2 && t.startsWith(q));
    });
    if (!matchedTrigger) continue;
    if (rule.isAllergenOnly && food.isAllergen) return true;
    if (rule.allergenGroups && food.allergenGroup && rule.allergenGroups.includes(food.allergenGroup)) return true;
    if (rule.foodIds && rule.foodIds.includes(food.id)) return true;
    if (rule.categories && rule.categories.includes(food.category)) return true;
  }

  return false;
};
