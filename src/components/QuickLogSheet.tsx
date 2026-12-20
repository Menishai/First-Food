import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, ChevronLeft, Search, Utensils, X, Zap } from 'lucide-react';
import type { FoodItem, Reaction } from '../types';
import { useFoodContext } from '../context';
import { useQuickLog } from '../hooks/useQuickLog';
import { useModalA11y } from '../hooks/useModalA11y';
import { reactionLabel } from '../utils/gender';
import { getQuickLogBlockReason, getRecentFoods } from '../utils/insights';
import { getCurrentMilestone, getFeedingBirthDate, getLocalDateString } from '../utils/babyUtils';
import { getRankedDailyRecommendations } from '../utils/recommendations';
import { matchesFoodSearch } from '../utils/foodSearch';

interface QuickLogSheetProps {
  onClose: () => void;
  /** Opens the full food sheet (allergen warnings, reaction details, photo). */
  onOpenFood: (foodId: string) => void;
  /** Opens the multi-food combined meal logger (2–5 foods). */
  onOpenMealLog?: () => void;
}

const QUICK_REACTIONS: { reaction: Reaction; emoji: string }[] = [
  { reaction: 'אהב/ה', emoji: '😍' },
  { reaction: 'ניטרלי', emoji: '😐' },
  { reaction: 'סירב/ה', emoji: '🙅' },
];

const RESULT_LIMIT = 30;
const STARTER_RECOMMENDATIONS_LIMIT = 6;

export const QuickLogSheet: React.FC<QuickLogSheetProps> = ({ onClose, onOpenFood, onOpenMealLog }) => {
  const { foods, activeProfile } = useFoodContext();
  const quickLog = useQuickLog();
  const [query, setQuery] = useState('');
  const sheetRef = useRef<HTMLDivElement>(null);

  useModalA11y(sheetRef, onClose);

  const trimmed = query.trim();
  const recentFoods = useMemo(() => getRecentFoods(foods), [foods]);

  const starterRecommendations = useMemo(() => {
    if (recentFoods.length > 0) return [];
    const feedingBirthDate = getFeedingBirthDate(activeProfile?.birthDate, activeProfile?.gestationalWeeks);
    const milestone = getCurrentMilestone(feedingBirthDate);
    return getRankedDailyRecommendations({
      foods,
      recommendedStage: milestone?.recommendedStage || 1,
      today: getLocalDateString(),
      allergyRisk: activeProfile?.allergyRisk,
      allergyRiskDoctorApproved: activeProfile?.allergyRiskDoctorApproved,
    }).slice(0, STARTER_RECOMMENDATIONS_LIMIT);
  }, [foods, recentFoods.length, activeProfile]);

  const list = useMemo(() => {
    if (!trimmed) return recentFoods.length > 0 ? recentFoods : starterRecommendations;
    return foods.filter(f => matchesFoodSearch(f, trimmed)).slice(0, RESULT_LIMIT);
  }, [foods, trimmed, recentFoods, starterRecommendations]);

  const sectionHeading = trimmed
    ? `תוצאות (${list.length})`
    : recentFoods.length > 0
      ? 'טעמו לאחרונה'
      : 'מומלצים להתחלה';

  const handleLog = (food: FoodItem, reaction: Reaction) => {
    if (quickLog(food, reaction)) onClose();
    else onOpenFood(food.id);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-brand-olive/30 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-log-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      dir="rtl"
    >
      <motion.div
        ref={sheetRef}
        tabIndex={-1}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-xl shadow-xl flex flex-col max-h-[85dvh] overflow-hidden border border-brand-sand/50 pb-[env(safe-area-inset-bottom)] touch-pan-y outline-none"
      >
        <div className="px-5 py-3.5 flex justify-between items-center border-b border-brand-sand/40">
          <div className="flex items-center gap-3">
            <div className="bg-brand-cream text-brand-sage p-2 rounded-lg border border-brand-sand/30 shadow-soft">
              <Zap size={18} strokeWidth={2.5} />
            </div>
            <div className="flex flex-col">
              <h2 id="quick-log-title" className="text-base font-serif font-bold text-brand-olive leading-none">
                תיעוד מהיר
              </h2>
              <p className="text-xs font-bold text-brand-olive/75 mt-0.5">טעימה של היום בנגיעה אחת</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת חלון"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-brand-cream text-brand-olive/75 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3 overflow-y-auto no-scrollbar">
          <label className="relative block">
            <span className="sr-only">חיפוש מזון</span>
            <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-olive/70" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="חיפוש מזון (למשל: אבוקדו, אגוזים, דג...)"
              maxLength={60}
              className="w-full p-3 pr-9 bg-brand-cream/30 border border-brand-sand/60 rounded-lg text-sm text-brand-olive font-semibold placeholder:text-brand-olive/60 focus:border-brand-sage focus:outline-none"
            />
          </label>

          {onOpenMealLog && (
            <button
              type="button"
              onClick={onOpenMealLog}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-brand-cream/65 border border-brand-sand text-brand-sage font-bold text-xs flex items-center justify-between gap-2 hover:bg-brand-cream transition-colors"
            >
              <span className="flex items-center gap-2">
                <Utensils size={15} />
                <span>תיעוד ארוחה מכמה מזונות (2–5 יחד)</span>
              </span>
              <ChevronLeft size={15} />
            </button>
          )}

          <h3 className="text-xs font-bold text-brand-olive/75">{sectionHeading}</h3>

          {list.length === 0 && (
            <p className="text-sm font-semibold text-brand-olive/75 py-4 text-center">
              {trimmed ? 'לא נמצא מזון בשם הזה.' : 'עוד לא תועדו טעימות. חפשו מזון כדי להתחיל.'}
            </p>
          )}

          <ul className="flex flex-col gap-2">
            {list.map(food => {
              const hasReaction = getQuickLogBlockReason(food) === 'reaction';
              return (
                <li
                  key={food.id}
                  className={`border rounded-lg p-2.5 flex flex-col gap-2 ${
                    hasReaction ? 'border-red-200 bg-red-50/40' : 'border-brand-sand/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenFood(food.id)}
                    className="flex items-center justify-between gap-2 text-right"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-xl shrink-0">{food.icon}</span>
                      <span className="text-sm font-bold text-brand-olive truncate">{food.name}</span>
                      {hasReaction ? (
                        <span className="text-xs font-bold text-red-800 bg-red-100 border border-red-200 rounded px-1.5 py-0.5 flex items-center gap-1 shrink-0">
                          <AlertTriangle size={11} />
                          תועדה תגובה
                        </span>
                      ) : (
                        food.isAllergen && (
                          <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5">
                            אלרגן
                          </span>
                        )
                      )}
                    </span>
                    <span className="flex items-center text-xs font-bold text-brand-olive/75 shrink-0">
                      פרטים ותגובה
                      <ChevronLeft size={14} />
                    </span>
                  </button>
                  {hasReaction ? (
                    <button
                      type="button"
                      onClick={() => onOpenFood(food.id)}
                      className="w-full py-2 px-3 rounded-lg border border-red-200 bg-white text-xs font-bold text-red-800 hover:bg-red-50 transition-colors"
                    >
                      חשיפה חוזרת דורשת אישור רופא — לפתיחת כרטיס המאכל
                    </button>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5">
                      {QUICK_REACTIONS.map(({ reaction, emoji }) => (
                        <button
                          key={reaction}
                          type="button"
                          onClick={() => handleLog(food, reaction)}
                          className="py-2.5 rounded-lg border border-brand-sand bg-white text-xs font-bold text-brand-olive active:scale-95 transition-transform"
                        >
                          {emoji} {reactionLabel(reaction, activeProfile?.sex)}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="text-xs font-semibold text-brand-olive/75 leading-relaxed">
            חשד לתגובה אלרגית? פתחו את "פרטים ותגובה" כדי לתעד תסמינים, חומרה ומתי הופיעו.
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
};
