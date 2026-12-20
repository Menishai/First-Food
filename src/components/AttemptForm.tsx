import React, { useId, useRef, useState } from 'react';
import { AlertCircle, Calendar, Clock, Image as ImageIcon, Info, Plus, ShieldAlert } from 'lucide-react';
import type { Amount, Attempt, FoodItem, Preparation, Reaction, ReactionDetails } from '../types';
import { formatLocalDateHe, getLocalDateString, getLocalTimeString } from '../utils/babyUtils';
import { getDefaultPreparationForFood } from '../utils/insights';
import { getNewFoodsLoggedToday, wasNewBeforeToday } from '../utils/recommendations';
import { compressImage } from '../utils/security';
import { isIndexedDbAvailable } from '../utils/storage';
import {
  extractAttemptSymptomsAndNotes,
  REACTION_ONSETS,
  REACTION_SEVERITIES,
  REACTION_SYMPTOMS,
  SEVERE_REACTION_SYMPTOMS,
} from '../data/symptoms';
import { BabySex, gendered, reactionLabel } from '../utils/gender';
import { useToast } from './ToastProvider';

const AMOUNTS: Amount[] = ['טעימה', 'חצי מנה', 'מנה שלמה'];
const PREPARATIONS: Preparation[] = ['טחון', 'מעוך', 'מאודה', 'מבושל', 'חי', 'אחר'];
const AMOUNT_ICONS: Record<Amount, string> = {
  'טעימה': '🥄',
  'חצי מנה': '🥣',
  'מנה שלמה': '🍲',
};

export interface AttemptFormValues {
  date: string;
  time?: string;
  amount: Amount;
  reaction: Reaction;
  preparation: Preparation;
  notes: string;
  photo?: string;
  reactionDetails?: ReactionDetails;
}

interface AttemptFormProps {
  mode: 'create' | 'edit';
  food: FoodItem;
  /** Full food list used in create mode to softly warn if another new food was already logged on the same date. */
  allFoods?: FoodItem[];
  babySex?: BabySex;
  initialAttempt?: Attempt;
  /** Optional pre-selected reaction (e.g. when reporting a delayed reaction from the 2h allergen watch). */
  initialReactionOverride?: Reaction;
  needsAllergenAck?: boolean;
  onNeedsAllergenAck?: () => void;
  onSubmit: (values: AttemptFormValues) => void;
  onCancel?: () => void;
}

/**
 * Shared form for logging a new taste AND editing an existing one in history.
 * - Symptoms live in a dedicated `string[]` state (never concatenated into `notes`).
 * - Create mode requires an explicit reaction choice (no biased default) and uses
 *   `getDefaultPreparationForFood(food)` instead of always defaulting to pureed.
 * - Re-logging a food with a prior allergic reaction shows a red warning banner and
 *   requires confirming doctor approval before saving.
 */
export const AttemptForm: React.FC<AttemptFormProps> = ({
  mode,
  food,
  allFoods,
  babySex,
  initialAttempt,
  initialReactionOverride,
  needsAllergenAck = false,
  onNeedsAllergenAck,
  onSubmit,
  onCancel,
}) => {
  const { showToast } = useToast();
  const fieldPrefix = useId();
  const photoInputRef = useRef<HTMLInputElement>(null);

  const today = getLocalDateString();
  const extracted = mode === 'edit' ? extractAttemptSymptomsAndNotes(initialAttempt) : { symptoms: [], notes: '' };

  const [date, setDate] = useState<string>(() => (mode === 'edit' && initialAttempt ? initialAttempt.date : today));
  const [time, setTime] = useState<string>(() =>
    mode === 'edit' && initialAttempt ? initialAttempt.time ?? '' : getLocalTimeString()
  );
  const [amount, setAmount] = useState<Amount>(() =>
    mode === 'edit' && initialAttempt ? initialAttempt.amount : 'טעימה'
  );
  const [reaction, setReaction] = useState<Reaction | null>(() =>
    initialReactionOverride ?? (mode === 'edit' && initialAttempt ? initialAttempt.reaction : null)
  );
  const [preparation, setPreparation] = useState<Preparation>(() =>
    mode === 'edit' && initialAttempt?.preparation
      ? initialAttempt.preparation
      : getDefaultPreparationForFood(food)
  );
  const [symptoms, setSymptoms] = useState<string[]>(() =>
    mode === 'edit' && initialAttempt?.reaction === 'תגובה אלרגית' ? extracted.symptoms : []
  );
  const [severity, setSeverity] = useState<ReactionDetails['severity']>(() =>
    mode === 'edit' && initialAttempt?.reaction === 'תגובה אלרגית' ? initialAttempt.reactionDetails?.severity : undefined
  );
  const [onsetMinutes, setOnsetMinutes] = useState<number | undefined>(() =>
    mode === 'edit' && initialAttempt?.reaction === 'תגובה אלרגית'
      ? initialAttempt.reactionDetails?.onsetMinutes
      : undefined
  );
  const [notes, setNotes] = useState<string>(() => extracted.notes);
  const [photo, setPhoto] = useState<string | undefined>(() =>
    mode === 'edit' && initialAttempt ? initialAttempt.photo : undefined
  );
  const [doctorReexposureApproved, setDoctorReexposureApproved] = useState(false);
  const [sameDayNewFoodConfirmed, setSameDayNewFoodConfirmed] = useState(false);

  const hasPriorReaction = mode === 'create' && food.status === 'רגישות/תגובה';
  const lastReactionAttempt = hasPriorReaction
    ? food.attempts.find(a => a.reaction === 'תגובה אלרגית')
    : undefined;
  const needsDoctorReexposure = hasPriorReaction && !doctorReexposureApproved;

  // Soft warning when logging a second distinct new (not-yet-completed) food on the same date.
  // Never blocks recording an allergic reaction.
  const otherNewFoodsOnDate =
    mode === 'create' && allFoods && !food.isAromaticOnly && wasNewBeforeToday(food, date)
      ? getNewFoodsLoggedToday(allFoods, date).filter(f => f.id !== food.id)
      : [];
  const showSameDayNewWarning = otherNewFoodsOnDate.length > 0 && reaction !== 'תגובה אלרגית';
  const needsSameDayNewConfirm = showSameDayNewWarning && !sameDayNewFoodConfirmed;

  const hasSevereSymptom = symptoms.some(s => SEVERE_REACTION_SYMPTOMS.has(s));
  const effectiveSeverity = severity ?? (hasSevereSymptom ? 'severe' : undefined);

  const handleSelectReaction = (next: Reaction) => {
    setReaction(next);
    if (next !== 'תגובה אלרגית') {
      setSymptoms([]);
      setSeverity(undefined);
      setOnsetMinutes(undefined);
    }
  };

  const toggleSymptom = (symptom: string) => {
    setSymptoms(prev => (prev.includes(symptom) ? prev.filter(s => s !== symptom) : [...prev, symptom]));
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      // 800px crisp photos when stored in IndexedDB's separate photos store; 320px in localStorage fallback.
      const compressed = await compressImage(file, isIndexedDbAvailable() ? 800 : 320, 0.82);
      setPhoto(compressed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'שגיאה בטעינת התמונה';
      showToast(msg, { type: 'error' });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (needsAllergenAck) {
      onNeedsAllergenAck?.();
      showToast('לפני שמירת טעימה ראשונה של אלרגן, קראו ואשרו את ההנחיות שבראש הטופס', { type: 'warning' });
      return;
    }
    if (needsDoctorReexposure) {
      showToast('לפני תיעוד חשיפה נוספת למזון עם תגובה קודמת, אשרו התייעצות עם הרופא', { type: 'warning' });
      return;
    }
    if (needsSameDayNewConfirm) {
      showToast('כבר תועד היום מזון חדש — אשרו את ההודעה שלמטה כדי להמשיך', { type: 'warning' });
      return;
    }
    if (!reaction) {
      showToast(
        gendered(babySex, {
          m: 'בחרו איך התינוק הגיב לפני השמירה',
          f: 'בחרו איך התינוקת הגיבה לפני השמירה',
          n: 'בחרו איך התינוק/ת הגיב/ה לפני השמירה',
        }),
        { type: 'warning' }
      );
      return;
    }

    const isAllergic = reaction === 'תגובה אלרגית';
    const cleanSymptoms = isAllergic
      ? symptoms.filter(s => (REACTION_SYMPTOMS as readonly string[]).includes(s))
      : [];
    const reactionDetails: ReactionDetails | undefined =
      isAllergic && (cleanSymptoms.length > 0 || effectiveSeverity || onsetMinutes !== undefined)
        ? {
            symptoms: cleanSymptoms,
            ...(effectiveSeverity ? { severity: effectiveSeverity } : {}),
            ...(onsetMinutes !== undefined ? { onsetMinutes } : {}),
          }
        : undefined;

    const cleanTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time.trim()) ? time.trim() : undefined;

    onSubmit({
      date,
      time: cleanTime,
      amount,
      reaction,
      preparation,
      notes: notes.trim(),
      photo,
      reactionDetails,
    });
  };

  const isSubmitDisabled = needsAllergenAck || needsDoctorReexposure || needsSameDayNewConfirm || !reaction;
  const submitButtonText = needsAllergenAck
    ? 'קראו ואשרו את הנחיות האלרגן כדי לשמור'
    : needsDoctorReexposure
      ? 'אשרו התייעצות עם הרופא כדי לשמור'
      : needsSameDayNewConfirm
        ? 'אשרו הוספת מזון חדש נוסף היום'
        : !reaction
          ? gendered(babySex, {
              m: 'בחרו איך התינוק הגיב כדי לשמור',
              f: 'בחרו איך התינוקת הגיבה כדי לשמור',
              n: 'בחרו איך התינוק/ת הגיב/ה כדי לשמור',
            })
          : mode === 'edit'
            ? 'שמירת שינויים'
            : 'שמירת טעימה';

  return (
    <form
      onSubmit={handleSubmit}
      className={`flex flex-col gap-3.5 text-right ${
        mode === 'create'
          ? 'shrink-0 bg-white p-5 rounded-xl border border-brand-sand/50 shadow-soft'
          : 'mt-3 bg-brand-cream/35 p-3.5 rounded-xl border border-brand-sand/60'
      }`}
    >
      {mode === 'create' ? (
        <h3 className="text-sm font-serif font-bold flex items-center gap-2 text-brand-olive leading-none">
          <div className="bg-brand-cream p-1.5 rounded border border-brand-sand/50 text-brand-sage shadow-soft">
            <Plus size={14} strokeWidth={2.5} />
          </div>
          דיווח טעימה חדשה
        </h3>
      ) : (
        <div className="text-xs font-bold text-brand-sage">עריכת פרטי טעימה</div>
      )}

      {/* Critical red safety gate when re-logging a food that previously triggered an allergic reaction */}
      {hasPriorReaction && (
        <div
          role="alert"
          className="bg-red-50 border-2 border-red-300 rounded-xl p-3.5 flex flex-col gap-2.5 shadow-soft"
        >
          <div className="flex items-start gap-2 text-red-900">
            <ShieldAlert size={18} className="text-red-600 shrink-0 mt-0.5" />
            <div className="flex flex-col gap-1">
              <h4 className="font-serif font-bold text-sm text-red-900 leading-tight">
                תועדה תגובה אלרגית למזון זה
                {lastReactionAttempt?.date ? ` (${formatLocalDateHe(lastReactionAttempt.date)})` : ''}
              </h4>
              <p className="text-xs font-semibold text-red-900/90 leading-relaxed">
                אין להציע מחדש מזון שגרם לחשד לתגובה אלרגית ללא הנחיה מפורשת של רופא הילדים או אלרגולוג.
              </p>
            </div>
          </div>
          <label className="flex items-start gap-2.5 bg-white p-2.5 rounded-lg border border-red-200 cursor-pointer">
            <input
              type="checkbox"
              checked={doctorReexposureApproved}
              onChange={e => setDoctorReexposureApproved(e.target.checked)}
              className="mt-0.5 w-5 h-5 accent-red-700 shrink-0"
            />
            <span className="text-xs font-bold text-red-950 leading-snug">
              התייעצתי עם הרופא שאישר חשיפה נוספת ל{food.name}
            </span>
          </label>
        </div>
      )}

      {/* Date + Time row */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${fieldPrefix}-date`} className="text-xs font-bold text-brand-olive/70">
            תאריך
          </label>
          <div className="relative">
            <Calendar className="absolute right-2.5 top-1/2 -translate-y-1/2 text-brand-sage pointer-events-none" size={15} />
            <input
              id={`${fieldPrefix}-date`}
              type="date"
              required
              max={today}
              value={date}
              onChange={e => {
                const nextDate = e.target.value;
                setDate(nextDate);
                setSameDayNewFoodConfirmed(false);
                if (mode === 'create') {
                  setTime(nextDate === today ? getLocalTimeString() : '');
                }
              }}
              className="p-2 pr-8 border border-brand-sand rounded-lg w-full text-xs font-semibold text-brand-olive focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage focus:outline-none transition-all bg-white"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${fieldPrefix}-time`} className="text-xs font-bold text-brand-olive/70">
            שעה (אופציונלי)
          </label>
          <div className="relative">
            <Clock className="absolute right-2.5 top-1/2 -translate-y-1/2 text-brand-sage pointer-events-none" size={15} />
            <input
              id={`${fieldPrefix}-time`}
              type="time"
              value={time}
              onChange={e => setTime(e.target.value)}
              className="p-2 pr-8 border border-brand-sand rounded-lg w-full text-xs font-semibold text-brand-olive focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage focus:outline-none transition-all bg-white"
            />
          </div>
        </div>
      </div>

      {/* Amount */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-brand-olive/70">כמות</span>
        <div className="flex rounded-lg bg-brand-sand/30 p-1 border border-brand-sand/20">
          {AMOUNTS.map(a => (
            <button
              key={a}
              type="button"
              aria-pressed={amount === a}
              onClick={() => setAmount(a)}
              className={`flex-1 py-1.5 px-0.5 text-xs font-bold rounded transition-all ${
                amount === a
                  ? 'bg-white border border-brand-sand/40 text-brand-sage shadow-soft'
                  : 'text-brand-olive/70 hover:text-brand-olive'
              }`}
            >
              <span className="flex flex-col items-center gap-0.5">
                <span className="text-base">{AMOUNT_ICONS[a]}</span>
                {a}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Preparation */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-brand-olive/70">צורת הגשה</span>
        <div className="grid grid-cols-3 gap-1 bg-brand-sand/30 p-1 rounded-lg border border-brand-sand/20">
          {PREPARATIONS.map(p => (
            <button
              key={p}
              type="button"
              aria-pressed={preparation === p}
              onClick={() => setPreparation(p)}
              className={`py-1.5 px-1 text-xs font-bold rounded transition-all ${
                preparation === p
                  ? 'bg-white border border-brand-sand/40 text-brand-sage shadow-soft'
                  : 'text-brand-olive/70 hover:text-brand-olive'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Reaction (explicit selection required in create mode) */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-brand-olive/70">
          {gendered(babySex, { m: 'איך התינוק הגיב?', f: 'איך התינוקת הגיבה?', n: 'איך התינוק/ת הגיב/ה?' })}
          <span className="text-red-600 mr-1" aria-hidden="true">*</span>
        </span>
        <div className="grid grid-cols-4 gap-2">
          {[
            { id: 'אהב/ה' as const, label: reactionLabel('אהב/ה', babySex), emoji: '😍', colorClass: 'border-green-300 text-green-800 bg-green-50' },
            { id: 'ניטרלי' as const, label: reactionLabel('ניטרלי', babySex), emoji: '😐', colorClass: 'border-blue-200 text-blue-800 bg-blue-50/60' },
            { id: 'סירב/ה' as const, label: reactionLabel('סירב/ה', babySex), emoji: '🙅', colorClass: 'border-amber-300 text-amber-900 bg-amber-50' },
            { id: 'תגובה אלרגית' as const, label: 'חשד לתגובה', emoji: '⚠️', colorClass: 'border-red-300 text-red-800 bg-red-50' },
          ].map(r => {
            const isSelected = reaction === r.id;
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectReaction(r.id)}
                className={`py-2 px-1 border rounded-lg font-bold transition-all text-xs flex flex-col items-center justify-center gap-1 shadow-soft ${
                  isSelected
                    ? `${r.colorClass} border-2 ring-1 ring-brand-sage/20`
                    : 'bg-white border-brand-sand text-brand-olive/70 hover:bg-brand-cream'
                }`}
              >
                <span className="text-lg">{r.emoji}</span>
                <span className="truncate">{r.label}</span>
              </button>
            );
          })}
        </div>

        {reaction === 'סירב/ה' && (
          <div className="mt-1 bg-brand-cream border border-brand-sand/50 p-2.5 rounded-lg flex gap-2 items-start">
            <Info size={14} className="text-brand-sage shrink-0 mt-0.5" />
            <p className="text-xs text-brand-olive/75 leading-relaxed font-semibold">
              לא לדאוג! לעיתים נדרשות 10–15 חשיפות למאכל חדש כדי להתרגל. נסו שיטת הכנה אחרת.
            </p>
          </div>
        )}
      </div>

      {/* Allergic reaction structured details (shared for BOTH create and edit!) */}
      {reaction === 'תגובה אלרגית' && (
        <div className="flex flex-col gap-3 bg-red-50/70 border border-red-200 p-3.5 rounded-lg">
          <div className="bg-white p-2.5 rounded border border-red-200 flex gap-2 items-start">
            <AlertCircle size={14} className="text-red-600 shrink-0 mt-0.5" />
            <p className="text-xs text-red-900 leading-relaxed font-bold">
              הפסיקו להציע את המזון ופנו לרופא הילדים להתייעצות. בנפיחות בפנים או בלשון, קשיי נשימה, הקאות חוזרות או רפיון — חייגו 101 מיד. תעדו כאן את התסמינים לרופא.
            </p>
          </div>
          <a
            href="tel:101"
            className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-lg font-bold text-sm shadow-soft transition-all ${
              hasSevereSymptom
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-white text-red-700 border border-red-300 hover:bg-red-50'
            }`}
          >
            {hasSevereSymptom ? 'סימן לתגובה חמורה — חייגו 101 עכשיו' : 'חיוג למד"א 101'}
          </a>
          <div>
            <span className="text-xs font-bold text-red-800 block mb-1.5">תסמינים שנצפו:</span>
            <div className="flex flex-wrap gap-1.5">
              {REACTION_SYMPTOMS.map(symptom => {
                const isSelected = symptoms.includes(symptom);
                return (
                  <button
                    key={symptom}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => toggleSymptom(symptom)}
                    className={`py-1 px-2.5 text-xs font-bold rounded border transition-all ${
                      isSelected
                        ? 'bg-red-700 text-white border-red-700'
                        : 'bg-white text-red-800 border-red-200 hover:bg-red-50'
                    }`}
                  >
                    {symptom}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <span className="text-xs font-bold text-red-800 block mb-1.5">עד כמה חמור?</span>
            <div className="grid grid-cols-3 gap-1.5">
              {REACTION_SEVERITIES.map(option => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={effectiveSeverity === option.id}
                  onClick={() => setSeverity(option.id)}
                  className={`py-2 text-xs font-bold rounded border transition-all ${
                    effectiveSeverity === option.id
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-white text-red-800 border-red-200'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor={`${fieldPrefix}-onset`} className="text-xs font-bold text-red-800 block mb-1.5">
              כמה זמן אחרי האכילה הופיע הסימן הראשון?
            </label>
            <select
              id={`${fieldPrefix}-onset`}
              value={onsetMinutes ?? ''}
              onChange={e => setOnsetMinutes(e.target.value === '' ? undefined : Number(e.target.value))}
              className="w-full p-2.5 bg-white border border-red-200 rounded-lg font-semibold text-red-900"
            >
              <option value="">לא בטוח/ה</option>
              {REACTION_ONSETS.map(option => (
                <option key={option.minutes} value={option.minutes}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Photo */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-brand-olive/70">תמונה של הטעימה</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-brand-sand rounded-lg text-xs font-bold text-brand-sage shadow-soft hover:bg-brand-cream transition-all"
          >
            <ImageIcon size={14} />
            <span>{photo ? 'שינוי תמונה' : 'בחירת תמונה (מצלמה/גלריה)'}</span>
          </button>
          <input
            type="file"
            ref={photoInputRef}
            onChange={handlePhotoChange}
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
          />
          {photo && (
            <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-brand-sand shadow-soft shrink-0">
              <img src={photo} alt="תמונה מצורפת" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setPhoto(undefined)}
                aria-label="הסרת תמונה"
                className="absolute -top-1 -left-1 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-xs font-bold shadow-soft"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Free-text Notes (100% independent of symptoms!) */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={`${fieldPrefix}-notes`}
          className={`text-xs font-bold ${reaction === 'תגובה אלרגית' ? 'text-red-700' : 'text-brand-olive/70'}`}
        >
          {reaction === 'תגובה אלרגית' ? 'פירוט נוסף לרופא (טקסט חופשי)' : 'הערות'}
        </label>
        <textarea
          id={`${fieldPrefix}-notes`}
          rows={2}
          maxLength={2000}
          value={notes}
          onChange={e => setNotes(e.target.value)}
          className="p-2.5 border border-brand-sand rounded-lg w-full text-xs text-brand-olive focus:outline-none transition-all font-semibold bg-white focus:ring-2 focus:ring-brand-sage/15"
          placeholder={
            reaction === 'תגובה אלרגית'
              ? 'תארו את מה שקרה, משך התסמינים או טיפול שניתן...'
              : 'איך היה? (אופציונלי)'
          }
        />
      </div>

      {/* Soft warning when another new food was already logged on the selected date */}
      {showSameDayNewWarning && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex flex-col gap-2 text-xs text-amber-950">
          <p className="font-bold leading-relaxed">
            בתאריך זה כבר תועד מזון חדש ({otherNewFoodsOnDate.map(f => f.name).join(', ')}). כדי שיהיה ברור מה גרם לתגובה אם תופיע, מומלץ לחכות למחר לפני חשיפה ל{food.name}.
          </p>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={sameDayNewFoodConfirmed}
              onChange={e => setSameDayNewFoodConfirmed(e.target.checked)}
              className="mt-0.5 w-5 h-5 accent-amber-700 shrink-0"
            />
            <span className="font-bold leading-snug">
              הבנתי — אני מעוניין/ת לתעד גם את {food.name} היום
            </span>
          </label>
        </div>
      )}

      {/* Submit / Cancel buttons */}
      <div className={mode === 'edit' ? 'flex gap-2' : ''}>
        <button
          type="submit"
          disabled={isSubmitDisabled}
          aria-disabled={isSubmitDisabled}
          className={`flex-1 w-full py-3 rounded-lg font-bold text-sm shadow-soft transition-all ${
            isSubmitDisabled
              ? 'bg-brand-sand text-brand-olive/70 cursor-not-allowed'
              : 'bg-brand-sage text-white hover:bg-brand-sage/95 active:scale-[0.98]'
          }`}
        >
          {submitButtonText}
        </button>
        {mode === 'edit' && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-5 py-3 bg-white border border-brand-sand text-brand-olive/75 rounded-lg text-sm font-bold hover:bg-brand-cream transition-colors"
          >
            ביטול
          </button>
        )}
      </div>
    </form>
  );
};
