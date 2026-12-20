import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertCircle, AlertTriangle, Calendar, Check, Clock, Search, Utensils, X } from 'lucide-react';
import type { Amount, FoodItem, Reaction } from '../types';
import { useFoodContext } from '../context';
import { useModalA11y } from '../hooks/useModalA11y';
import { useToast } from './ToastProvider';
import { getLocalDateString, getLocalTimeString } from '../utils/babyUtils';
import { gendered, reactionLabel } from '../utils/gender';
import { getDefaultPreparationForFood } from '../utils/insights';
import { matchesFoodSearch } from '../utils/foodSearch';
import { maybeStartAllergenWatch } from '../utils/allergenWatch';
import { resolveNotificationPrefs } from '../utils/notificationScheduler';
import { getNewFoodsLoggedToday } from '../utils/recommendations';
import {
  getMealPickBlockReason,
  isFoodNewForMeal,
  MAX_MEAL_FOODS,
  MIN_MEAL_FOODS,
  validateMealSelection,
} from '../utils/mealLog';
import { tapFeedback } from '../native/shell';

interface MealLogModalProps {
  onClose: () => void;
  onOpenFood: (foodId: string) => void;
}

const AMOUNTS: Amount[] = ['טעימה', 'חצי מנה', 'מנה שלמה'];
const SAFE_MEAL_REACTIONS: { id: Exclude<Reaction, 'תגובה אלרגית'>; emoji: string }[] = [
  { id: 'אהב/ה', emoji: '😍' },
  { id: 'ניטרלי', emoji: '😐' },
  { id: 'סירב/ה', emoji: '🙅' },
];

export const MealLogModal: React.FC<MealLogModalProps> = ({ onClose, onOpenFood }) => {
  const { foods, activeProfile, addAttempt } = useFoodContext();
  const { showToast } = useToast();
  const modalRef = useRef<HTMLDivElement>(null);
  useModalA11y(modalRef, onClose);

  const today = getLocalDateString();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [date, setDate] = useState(today);
  const [time, setTime] = useState(() => getLocalTimeString());
  const [amount, setAmount] = useState<Amount>('חצי מנה');
  const [reaction, setReaction] = useState<Exclude<Reaction, 'תגובה אלרגית'> | null>(null);
  const [notes, setNotes] = useState('');
  const [confirmExtraNewFoodToday, setConfirmExtraNewFoodToday] = useState(false);

  const foodById = useMemo(() => new Map(foods.map(f => [f.id, f])), [foods]);
  const selectedFoods = useMemo(
    () => selectedIds.map(id => foodById.get(id)).filter((f): f is FoodItem => Boolean(f)),
    [selectedIds, foodById]
  );

  const validation = useMemo(() => validateMealSelection(selectedFoods), [selectedFoods]);
  const selectedNewCount = selectedFoods.filter(isFoodNewForMeal).length;
  const completedCatalogCount = useMemo(
    () => foods.filter(f => !f.isAromaticOnly && f.status === 'הושלם').length,
    [foods]
  );
  const newFoodsLoggedOnDate = useMemo(() => getNewFoodsLoggedToday(foods, date), [foods, date]);
  const selectedOtherNewFoods = useMemo(
    () => selectedFoods.filter(f => isFoodNewForMeal(f) && !newFoodsLoggedOnDate.some(n => n.id === f.id)),
    [selectedFoods, newFoodsLoggedOnDate]
  );
  const needsSameDayNewConfirm = newFoodsLoggedOnDate.length > 0 && selectedOtherNewFoods.length > 0;

  // Sort completed foods first (safe to combine freely), then in-progress/untried, then reactive.
  const filteredFoods = useMemo(() => {
    const trimmed = query.trim();
    const base = trimmed
      ? foods.filter(f => !f.isAromaticOnly && matchesFoodSearch(f, trimmed))
      : foods.filter(f => !f.isAromaticOnly);

    const rank = (f: FoodItem): number => {
      if (selectedIds.includes(f.id)) return 0;
      if (f.status === 'הושלם') return 1;
      if (f.status === 'בתהליך') return 2;
      if (f.status === 'נעול') return 3;
      return 4;
    };

    return [...base].sort((a, b) => rank(a) - rank(b)).slice(0, trimmed ? 30 : 24);
  }, [foods, query, selectedIds]);

  const toggleFood = (food: FoodItem) => {
    if (selectedIds.includes(food.id)) {
      setSelectedIds(prev => prev.filter(id => id !== food.id));
      return;
    }

    const block = getMealPickBlockReason(food, selectedFoods);
    if (block === 'reaction') {
      showToast(`תועדה תגובה אלרגית ל${food.name} — נפתח את כרטיס המאכל לאישור רופא.`, { type: 'warning' });
      onOpenFood(food.id);
      return;
    }
    if (block === 'allergen-ack') {
      showToast(`${food.name} הוא אלרגן חדש — יש לקרוא ולאשר את הנחיות הבטיחות בכרטיס המאכל תחילה.`, {
        type: 'warning',
      });
      onOpenFood(food.id);
      return;
    }
    if (block === 'second-new-food') {
      showToast(
        'כבר נבחר מזון חדש אחד בארוחה זו — לשמירה על זיהוי תגובות ניתן להוסיף כעת מזונות שכבר הושלמו בלבד.',
        { type: 'warning' }
      );
      return;
    }
    if (block === 'max-foods') {
      showToast(`ניתן לשלב עד ${MAX_MEAL_FOODS} מזונות בארוחה אחת.`, { type: 'info' });
      return;
    }

    setSelectedIds(prev => [...prev, food.id]);
  };

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    setConfirmExtraNewFoodToday(false);
    if (nextDate === today) {
      setTime(prev => prev || getLocalTimeString());
    } else {
      setTime('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid || !reaction) return;
    if (needsSameDayNewConfirm && !confirmExtraNewFoodToday) return;

    const cleanNote = notes.trim();
    const mealSummary = `ארוחה משולבת (${selectedFoods.map(f => f.name).join(', ')})`;
    const combinedNote = cleanNote ? `${cleanNote} · ${mealSummary}` : mealSummary;
    const effectiveTime = time.trim() || undefined;

    const watchPrefs = activeProfile ? resolveNotificationPrefs(activeProfile) : null;
    let startedWatchFood: string | null = null;
    for (const food of selectedFoods) {
      const createdId = addAttempt(food.id, {
        date,
        ...(effectiveTime ? { time: effectiveTime } : {}),
        amount,
        reaction,
        preparation: getDefaultPreparationForFood(food),
        notes: combinedNote,
      });

      if (activeProfile && watchPrefs) {
        const watch = maybeStartAllergenWatch({
          profileId: activeProfile.id,
          babyName: activeProfile.name,
          food,
          attemptId: createdId,
          date,
          time: effectiveTime,
          reaction,
          enabled: watchPrefs.allergenWatch.enabled,
          durationMinutes: watchPrefs.allergenWatch.durationMinutes,
          privateLockScreen: watchPrefs.privateLockScreen,
          today,
        });
        if (watch) startedWatchFood = food.name;
      }
    }

    tapFeedback();
    showToast(
      startedWatchFood
        ? `נרשמה ארוחה של ${selectedFoods.length} מזונות · הופעל מעקב שעתיים ל${startedWatchFood}`
        : `נרשמה ארוחה של ${selectedFoods.length} מזונות ביומן!`,
      { type: 'success' }
    );
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[170] flex items-end sm:items-center justify-center bg-brand-olive/35 backdrop-blur-sm"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meal-log-title"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        ref={modalRef}
        tabIndex={-1}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col max-h-[90dvh] overflow-hidden border border-brand-sand/50 pb-[env(safe-area-inset-bottom)] touch-pan-y outline-none"
      >
        {/* Header */}
        <div className="px-5 py-3.5 flex justify-between items-center border-b border-brand-sand/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-brand-cream text-brand-sage p-2 rounded-lg border border-brand-sand/40 shadow-soft">
              <Utensils size={18} />
            </div>
            <div>
              <h2 id="meal-log-title" className="text-base font-serif font-bold text-brand-olive leading-none">
                תיעוד ארוחה משולבת
              </h2>
              <p className="text-xs font-bold text-brand-olive/75 mt-0.5">
                {MIN_MEAL_FOODS}–{MAX_MEAL_FOODS} מזונות יחד · עד מזון חדש אחד בארוחה
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת חלון"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-brand-cream text-brand-olive/75"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 flex flex-col gap-3.5 no-scrollbar">
          {completedCatalogCount === 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs font-bold text-amber-950 leading-relaxed flex items-start gap-2">
              <AlertCircle size={15} className="text-amber-700 shrink-0 mt-0.5" />
              <span>
                עדיין אין מזונות שהושלמו בפרופיל. כדי לתעד ארוחה משולבת בבטחה, השלימו קודם לפחות מזון אחד (3 טעימות או סימון &quot;{gendered(activeProfile?.sex, { m: 'כבר אוכל', f: 'כבר אוכלת', n: 'כבר אוכל/ת' })}&quot;), ולאחר מכן תוכלו לשלב אותו עם מזון חדש אחד בכל ארוחה.
              </span>
            </div>
          )}

          {/* Safety Rule Strip + Selected Chips */}
          <div className="bg-brand-cream/45 border border-brand-sand/60 rounded-xl p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-brand-sage">
                נבחרו {selectedFoods.length}/{MAX_MEAL_FOODS} מזונות
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border ${
                  selectedNewCount > 0
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-white text-brand-olive/75 border-brand-sand'
                }`}
              >
                מזון חדש: {selectedNewCount}/1
              </span>
            </div>

            {selectedFoods.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedFoods.map(food => {
                  const isNew = isFoodNewForMeal(food);
                  return (
                    <button
                      key={food.id}
                      type="button"
                      onClick={() => toggleFood(food)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border shadow-soft ${
                        isNew
                          ? 'bg-amber-100 text-amber-950 border-amber-300'
                          : 'bg-brand-sage text-white border-brand-sage'
                      }`}
                    >
                      <span>{food.icon}</span>
                      <span>{food.name}</span>
                      {isNew && <span className="text-[10px] opacity-85">(חדש)</span>}
                      <X size={12} />
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs font-semibold text-brand-olive/75 leading-snug">
                בחרו מזונות שכבר הושלמו, ואפשר לצרף אליהם לכל היותר <strong>מזון חדש אחד</strong> — כל מזון ואלרגן יירשם בנפרד ביומן ובדו"ח לרופא.
              </p>
            )}
          </div>

          {/* Search & Food Picker */}
          <div className="flex flex-col gap-2">
            <label className="relative block">
              <span className="sr-only">חיפוש מזון להוספה לארוחה</span>
              <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-olive/70" />
              <input
                type="search"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="חיפוש מזון (למשל: אבוקדו, ביצה, בטטה, אגוזים...)"
                maxLength={60}
                className="w-full p-2.5 pr-9 bg-brand-cream/30 border border-brand-sand/60 rounded-lg text-sm font-semibold text-brand-olive placeholder:text-brand-olive/60 focus:border-brand-sage focus:outline-none"
              />
            </label>

            <div className="max-h-48 overflow-y-auto border border-brand-sand/50 rounded-xl divide-y divide-brand-sand/35 bg-white">
              {filteredFoods.length === 0 ? (
                <p className="text-xs font-semibold text-brand-olive/70 text-center py-5">לא נמצאו מזונות מתאימים.</p>
              ) : (
                filteredFoods.map(food => {
                  const isSelected = selectedIds.includes(food.id);
                  const block = isSelected ? null : getMealPickBlockReason(food, selectedFoods);
                  const isNew = isFoodNewForMeal(food);

                  return (
                    <button
                      key={food.id}
                      type="button"
                      onClick={() => toggleFood(food)}
                      aria-pressed={isSelected}
                      className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-right transition-colors ${
                        isSelected
                          ? 'bg-brand-on-primary-container/60'
                          : block === 'reaction'
                            ? 'bg-red-50/40 hover:bg-red-50/70'
                            : block === 'second-new-food' || block === 'max-foods'
                              ? 'opacity-50 hover:bg-brand-cream/30'
                              : 'hover:bg-brand-cream/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-brand-sage border-brand-sage text-white'
                              : 'bg-white border-brand-sand'
                          }`}
                        >
                          {isSelected && <Check size={13} strokeWidth={3} />}
                        </span>
                        <span className="text-lg shrink-0">{food.icon}</span>
                        <span className="text-sm font-bold text-brand-olive truncate">{food.name}</span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {block === 'reaction' ? (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-200 flex items-center gap-0.5">
                            <AlertTriangle size={10} /> רגישות
                          </span>
                        ) : block === 'allergen-ack' ? (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                            לקריאת אזהרה
                          </span>
                        ) : !isNew ? (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-brand-on-primary-container text-brand-sage border border-brand-sage/25">
                            הושלם ✓
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                            {food.isAllergen ? 'אלרגן חדש' : 'חדש'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label htmlFor="meal-log-date" className="text-xs font-bold text-brand-olive/75 flex items-center gap-1">
                <Calendar size={12} /> תאריך
              </label>
              <input
                id="meal-log-date"
                type="date"
                max={today}
                value={date}
                onChange={e => handleDateChange(e.target.value)}
                className="p-2.5 bg-brand-cream/30 border border-brand-sand/60 rounded-lg text-sm font-semibold text-brand-olive focus:border-brand-sage focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="meal-log-time" className="text-xs font-bold text-brand-olive/75 flex items-center gap-1">
                <Clock size={12} /> שעה (אופציונלי)
              </label>
              <input
                id="meal-log-time"
                type="time"
                value={time}
                onChange={e => setTime(e.target.value)}
                className="p-2.5 bg-brand-cream/30 border border-brand-sand/60 rounded-lg text-sm font-semibold text-brand-olive focus:border-brand-sage focus:outline-none"
              />
            </div>
          </div>

          {/* Amount */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-brand-olive/75">כמות שנאכלה מכל רכיב</span>
            <div className="grid grid-cols-3 gap-2">
              {AMOUNTS.map(a => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={amount === a}
                  onClick={() => setAmount(a)}
                  className={`py-2.5 rounded-lg border text-xs font-bold transition-all ${
                    amount === a
                      ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                      : 'bg-white border-brand-sand/60 text-brand-olive/80 hover:bg-brand-cream'
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          {/* Reaction (explicit choice, safe non-allergic reactions only) */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-brand-olive/75">איך הייתה הארוחה? (חובה לבחור)</span>
            <div className="grid grid-cols-3 gap-2">
              {SAFE_MEAL_REACTIONS.map(r => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={reaction === r.id}
                  onClick={() => setReaction(r.id)}
                  className={`py-2.5 px-2 rounded-lg border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    reaction === r.id
                      ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                      : 'bg-white border-brand-sand/60 text-brand-olive hover:bg-brand-cream'
                  }`}
                >
                  <span className="text-base">{r.emoji}</span>
                  <span>{reactionLabel(r.id, activeProfile?.sex)}</span>
                </button>
              ))}
            </div>
            <p className="text-xs font-semibold text-red-800/90 bg-red-50/60 border border-red-200 rounded-lg px-2.5 py-2 flex items-start gap-1.5 leading-snug">
              <AlertCircle size={14} className="shrink-0 mt-0.5 text-red-700" />
              <span>
                חשד לתגובה אלרגית? אל תתעדו כארוחה משולבת — פתחו את כרטיס המאכל החשוד כדי לתעד תסמינים, חומרה ומועד הופעה במדויק.
              </span>
            </p>
          </div>

          {/* Optional Note */}
          <div className="flex flex-col gap-1">
            <label htmlFor="meal-log-notes" className="text-xs font-bold text-brand-olive/75">
              הערה לארוחה (אופציונלי)
            </label>
            <input
              id="meal-log-notes"
              type="text"
              maxLength={300}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="למשל: לביבות אפויות, דייסת בוקר..."
              className="p-2.5 bg-brand-cream/25 border border-brand-sand/60 rounded-lg text-sm font-semibold text-brand-olive placeholder:text-brand-olive/60 focus:border-brand-sage focus:outline-none"
            />
          </div>

          {/* Validation notice if invalid and >= 1 selected */}
          {selectedFoods.length > 0 && !validation.valid && validation.error && (
            <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {validation.error}
            </p>
          )}

          {/* Soft warning when another new food was already logged on the same date */}
          {needsSameDayNewConfirm && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex flex-col gap-2 text-xs text-amber-950">
              <p className="font-bold leading-relaxed">
                בתאריך זה כבר תועד מזון חדש ({newFoodsLoggedOnDate.map(f => f.name).join(', ')}). כדי שיהיה ברור מה גרם לתגובה אם תופיע, מומלץ לחכות למחר לפני שילוב {selectedOtherNewFoods.map(f => f.name).join(', ')}.
              </p>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmExtraNewFoodToday}
                  onChange={e => setConfirmExtraNewFoodToday(e.target.checked)}
                  className="mt-0.5 w-5 h-5 accent-amber-700 shrink-0"
                />
                <span className="font-bold leading-snug">
                  הבנתי — אני מעוניין/ת לשלב מזון חדש נוסף היום בכל זאת
                </span>
              </label>
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={!validation.valid || !reaction || (needsSameDayNewConfirm && !confirmExtraNewFoodToday)}
            className="w-full min-h-[46px] py-3 bg-brand-sage text-white rounded-xl font-bold text-sm shadow-soft hover:bg-brand-sage/95 active:scale-[0.98] transition-all disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {selectedFoods.length >= MIN_MEAL_FOODS
              ? `שמירת ארוחה (${selectedFoods.length} מזונות)`
              : `בחרו לפחות ${MIN_MEAL_FOODS} מזונות`}
          </button>
        </form>
      </motion.div>
    </motion.div>
  );
};
