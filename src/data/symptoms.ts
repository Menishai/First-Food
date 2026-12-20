/**
 * Symptom chips offered when a parent logs a suspected reaction.
 * Stored in `Attempt.reactionDetails.symptoms` (separate from free-text `notes`).
 * Names remain comma-free for backwards compatibility with legacy comma-separated notes.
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

const KNOWN_SYMPTOM_SET: ReadonlySet<string> = new Set(REACTION_SYMPTOMS);

/**
 * Separates structured symptoms from free-text notes, staying backwards-compatible
 * with legacy attempts that appended symptom labels comma-separated inside `notes`.
 * For non-allergic attempts (when `reaction` is provided and not allergic), notes are
 * always returned verbatim without stripping any words.
 */
export const extractAttemptSymptomsAndNotes = (
  attempt?: { reaction?: string; notes?: string; reactionDetails?: { symptoms: string[] } }
): { symptoms: string[]; notes: string } => {
  if (!attempt) return { symptoms: [], notes: '' };
  const rawNotes = (attempt.notes ?? '').trim();

  if (attempt.reaction !== undefined && attempt.reaction !== 'תגובה אלרגית') {
    return { symptoms: [], notes: rawNotes };
  }

  const structuredSymptoms = attempt.reactionDetails?.symptoms ?? [];

  if (structuredSymptoms.length > 0) {
    const structuredSet = new Set(structuredSymptoms);
    const noteParts = rawNotes
      ? rawNotes.split(',').map(p => p.trim()).filter(Boolean)
      : [];
    const hasLegacyMatch = noteParts.some(p => structuredSet.has(p));
    const cleanedNotes = hasLegacyMatch
      ? noteParts.filter(p => !structuredSet.has(p)).join(', ')
      : rawNotes;
    return { symptoms: [...structuredSymptoms], notes: cleanedNotes };
  }

  if (!rawNotes) return { symptoms: [], notes: '' };
  const parts = rawNotes.split(',').map(p => p.trim()).filter(Boolean);
  const found: string[] = [];
  const remaining: string[] = [];
  for (const part of parts) {
    if (KNOWN_SYMPTOM_SET.has(part)) {
      if (!found.includes(part)) found.push(part);
    } else {
      remaining.push(part);
    }
  }
  return {
    symptoms: found,
    notes: found.length > 0 ? remaining.join(', ') : rawNotes,
  };
};
