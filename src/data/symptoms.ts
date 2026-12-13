/**
 * Symptom chips offered when a parent logs a suspected reaction.
 * Chips are stored comma-separated in the attempt's notes, so names must not contain commas.
 */
export const REACTION_SYMPTOMS = [
  'פריחה סביב הפה',
  'סרפדת (חרלת)',
  'הקאה',
  'שלשול',
  'אי שקט',
  'נפיחות בפנים/שפתיים/לשון',
  'שיעול/צפצופים/צרידות',
  'קוצר נשימה',
  'הקאות חוזרות',
  'חיוורון/רפיון/ישנוניות',
] as const;

/** Signs of a possible severe reaction (anaphylaxis): the app tells parents to call 101. */
export const SEVERE_REACTION_SYMPTOMS: ReadonlySet<string> = new Set([
  'נפיחות בפנים/שפתיים/לשון',
  'שיעול/צפצופים/צרידות',
  'קוצר נשימה',
  'הקאות חוזרות',
  'חיוורון/רפיון/ישנוניות',
]);
