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

export const REACTION_SEVERITIES = [
  { id: 'mild', label: 'קלה' },
  { id: 'moderate', label: 'בינונית' },
  { id: 'severe', label: 'חמורה' },
] as const;

/** Onset choices; the stored value is a representative number of minutes. */
export const REACTION_ONSETS = [
  { minutes: 10, label: 'פחות מ-15 דקות' },
  { minutes: 20, label: '15–30 דקות' },
  { minutes: 45, label: '30–60 דקות' },
  { minutes: 90, label: 'שעה עד שעתיים' },
  { minutes: 180, label: 'יותר משעתיים' },
] as const;

const SEVERITY_LABELS: Record<string, string> = { mild: 'קלה', moderate: 'בינונית', severe: 'חמורה' };

/** One line for the doctor report and history, e.g. "חומרה: בינונית · הופעה: 15–30 דקות · סרפדת (חרלת), הקאה". */
export const formatReactionDetails = (
  details?: { symptoms: string[]; severity?: string; onsetMinutes?: number },
  { includeSymptoms = true }: { includeSymptoms?: boolean } = {}
): string => {
  if (!details) return '';
  const parts: string[] = [];
  if (details.severity) parts.push(`חומרה: ${SEVERITY_LABELS[details.severity] ?? details.severity}`);
  if (details.onsetMinutes !== undefined) {
    const onset = REACTION_ONSETS.find(o => o.minutes === details.onsetMinutes);
    parts.push(`הופעה: ${onset ? onset.label : `${details.onsetMinutes} דקות`}`);
  }
  if (includeSymptoms && details.symptoms.length > 0) parts.push(details.symptoms.join(', '));
  return parts.join(' · ');
};
