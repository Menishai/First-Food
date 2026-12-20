/**
 * Premium (subscription) settings.
 *
 * Purchases happen only inside the iOS and Android apps, through RevenueCat
 * (it wraps the App Store and Google Play billing). The public API keys come
 * from Vite environment variables; they are safe to ship in the app.
 */
import type { FoodItem } from '../types';

const env = import.meta.env;

/** RevenueCat entitlement that every Premium product unlocks. */
export const PREMIUM_ENTITLEMENT = 'premium';

export const revenueCatKeys = {
  ios: (env.VITE_REVENUECAT_IOS_KEY as string | undefined) || undefined,
  android: (env.VITE_REVENUECAT_ANDROID_KEY as string | undefined) || undefined,
};

/** Preview builds only: unlock Premium without a purchase, to test Premium screens on the web. */
export const isPremiumPreview = (): boolean => env.VITE_PREMIUM_PREVIEW === 'true';

/** Free plan: one baby profile. */
export const FREE_PROFILE_LIMIT = 1;

/**
 * Foods whose full guide (nutrients and age-by-age preparation) is Premium.
 * Everything else stays free: all first-stage foods, every allergen, the iron
 * sources (meat, fish, legumes), and core everyday / choking-cut staples
 * (potato, broccoli, strawberry, orange). Every food can be logged for free
 * and keeps its safety card and quick serving tip.
 */
export const PREMIUM_GUIDE_FOOD_IDS: ReadonlySet<string> = new Set([
  'f7', // כרובית
  'f8', // אפונה
  'f9', // שעועית ירוקה
  'f36', // תרד
  'f16', // מנגו
  'f17', // פפאיה
  'f18', // אפרסק
  'f34', // קינואה
]);

export const isPremiumGuideFood = (food: Pick<FoodItem, 'id' | 'isAllergen'>): boolean =>
  !food.isAllergen && PREMIUM_GUIDE_FOOD_IDS.has(food.id);

/** Why the paywall opened; picks the headline. */
export type PaywallReason = 'babies' | 'report' | 'guide' | 'cloud' | 'planner' | 'settings';

export const PAYWALL_HEADLINES: Record<PaywallReason, string> = {
  babies: 'מעקב אחרי יותר מתינוק אחד',
  report: 'דו"ח מפורט עם גרפים לרופא',
  guide: 'המדריך המלא לכל המזונות',
  cloud: 'גיבוי בענן ושיתוף עם בן/בת הזוג',
  planner: 'תכנית האכלה שבועית חכמה',
  settings: 'טעימלי Premium',
};
