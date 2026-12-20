import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useFoodContext } from '../context';
import { Category, FoodItem, Reaction } from '../types';
import {
  getBabyAge,
  getBabyAgeInMonths,
  getCurrentMilestone,
  getFeedingBirthDate,
  getLocalDateString,
  usesCorrectedAge,
} from '../utils/babyUtils';
import { AllergenUpkeepCard, AllergyRiskCard, ReadinessCard, SupplementsCard } from './HomeCards';
import { AllergenWatchBanner } from './AllergenWatchBanner';
import type { AllergenWatchEntry } from '../utils/allergenWatch';
import { hasAllergyRisk } from './HealthBackgroundFields';
import { getAllergenUpkeep, getDefaultPreparationForFood, getProgressStats, shouldShowSupplements } from '../utils/insights';
import { getSupplementReminderAgeStatus, resolveNotificationPrefs } from '../utils/notificationScheduler';
import {
  getFamiliarSuggestionsForToday,
  getNewFoodsLoggedToday,
  getRankedDailyRecommendations,
} from '../utils/recommendations';
import { useQuickLog } from '../hooks/useQuickLog';
import { useModalA11y } from '../hooks/useModalA11y';
import { DEVELOPMENTAL_MILESTONES, getDailyTip } from '../data/stages';
import { reactionLabel } from '../utils/gender';
import {
  ChevronLeft,
  ChevronDown,
  CheckCircle2,
  Sparkles,
  AlertTriangle,
  ShieldAlert,
  Milestone,
  RefreshCw,
  X,
} from 'lucide-react';

interface HomeViewProps {
  setSelectedCategory: (category: Category | 'הכל') => void;
  setActiveTab: (tab: 'home' | 'foods' | 'calendar' | 'settings') => void;
  setProgressListType: (type: 'הושלם' | 'בתהליך' | 'רגישות/תגובה' | null) => void;
  setProgressListCategory: (category: Category | null) => void;
  setSelectedFoodId?: (id: string | null) => void;
  setIsGuidelinesOpen: (open: boolean) => void;
  onOpenPlanner?: () => void;
  onOpenNotifications?: () => void;
  onReportWatchReaction?: (watch: AllergenWatchEntry) => void;
}


const skippedStorageKey = (profileId: string | undefined, today: string) =>
  `teimaliSkippedRecs:${profileId ?? 'default'}:${today}`;

const loadSkippedFoodIds = (key: string): string[] => {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

export const HomeView: React.FC<HomeViewProps> = ({
  setSelectedCategory,
  setActiveTab,
  setProgressListType,
  setProgressListCategory,
  setSelectedFoodId,
  setIsGuidelinesOpen,
  onOpenPlanner,
  onOpenNotifications,
  onReportWatchReaction,
}) => {
  const { foods, activeProfile, updateActiveProfile } = useFoodContext();
  const quickLog = useQuickLog();

  const today = getLocalDateString();
  const skipKey = skippedStorageKey(activeProfile?.id, today);

  const [isTipOpen, setIsTipOpen] = useState(false);
  const [isTimelineModalOpen, setIsTimelineModalOpen] = useState(false);
  const [showNewFoodAnyway, setShowNewFoodAnyway] = useState(false);
  const [skippedFoodIds, setSkippedFoodIds] = useState<string[]>(() => loadSkippedFoodIds(skipKey));
  const timelineModalRef = useRef<HTMLDivElement>(null);

  useModalA11y(timelineModalRef, () => setIsTimelineModalOpen(false), isTimelineModalOpen);

  const [dismissedSuppAgeNotice, setDismissedSuppAgeNotice] = useState<string | null>(null);
  const suppPrefs = resolveNotificationPrefs(activeProfile);
  const suppAgeStatus = activeProfile ? getSupplementReminderAgeStatus(activeProfile) : null;
  const suppAgeNoticeCode =
    activeProfile &&
    suppPrefs.supplements.enabled &&
    (suppAgeStatus?.statusCode === 'completed-18m' || suppAgeStatus?.statusCode === 'iron-only-12m')
      ? suppAgeStatus.statusCode
      : null;
  const suppAgeNoticeStorageKey =
    activeProfile && suppAgeNoticeCode
      ? `teimaliSuppAgeNoticeDismissed:${activeProfile.id}:${suppAgeNoticeCode}`
      : null;
  const showSuppAgeNotice = Boolean(
    suppAgeNoticeStorageKey &&
      dismissedSuppAgeNotice !== suppAgeNoticeStorageKey &&
      (() => {
        try {
          return localStorage.getItem(suppAgeNoticeStorageKey) !== '1';
        } catch {
          return true;
        }
      })()
  );
  const dismissSuppAgeNotice = () => {
    if (!suppAgeNoticeStorageKey) return;
    try {
      localStorage.setItem(suppAgeNoticeStorageKey, '1');
    } catch {
      // Ignore storage errors
    }
    setDismissedSuppAgeNotice(suppAgeNoticeStorageKey);
  };

  useEffect(() => {
    setSkippedFoodIds(loadSkippedFoodIds(skipKey));
  }, [skipKey]);

  const progress = getProgressStats(foods);
  const completedCount = progress.completed;
  const inProgressCount = progress.inProgress;
  const sensitiveCount = progress.sensitive;
  const completedPct = progress.completedPct;

  const currentTip = getDailyTip();
  const birthDateStr = activeProfile?.birthDate;
  const babySex = activeProfile?.sex;
  // Feeding stages follow corrected age for babies born before 37 weeks.
  const feedingBirthDate = getFeedingBirthDate(birthDateStr, activeProfile?.gestationalWeeks);
  const isCorrected = usesCorrectedAge(birthDateStr, activeProfile?.gestationalWeeks);
  const ageInMonths = getBabyAgeInMonths(feedingBirthDate);
  const babyAge = getBabyAge(birthDateStr, babySex);
  const correctedAge = isCorrected ? getBabyAge(feedingBirthDate, babySex) : null;
  const currentMilestone = getCurrentMilestone(feedingBirthDate);
  const isPreSolids = ageInMonths !== null && ageInMonths < 4;
  const hasAnyAttempts = foods.some(f => f.attempts.length > 0);
  const showReadiness = !hasAnyAttempts && ageInMonths !== null && ageInMonths >= 4 && ageInMonths < 6;
  const showRiskCard =
    hasAllergyRisk(activeProfile?.allergyRisk) &&
    !activeProfile?.allergyRiskDoctorApproved &&
    (ageInMonths === null || ageInMonths < 12);
  const upkeepItems = getAllergenUpkeep(foods, today);

  const toggleSupplement = (key: 'vitaminD' | 'iron') => {
    const log = { ...(activeProfile?.supplementLog ?? {}) };
    const day = { ...(log[today] ?? {}) };
    const now = Date.now();

    // Preserve legacy day-level timestamp on the sibling supplement if it was already ticked before per-key timestamps existed.
    if (key === 'vitaminD' && day.iron && !day.ironAt && day.at) {
      day.ironAt = day.at;
    }
    if (key === 'iron' && day.vitaminD && !day.vitaminDAt && day.at) {
      day.vitaminDAt = day.at;
    }

    day[key] = !day[key] || undefined;
    if (key === 'vitaminD') {
      day.vitaminDAt = now;
    } else {
      day.ironAt = now;
    }
    // Keep legacy `at` updated too for backward compatibility with older clients.
    log[today] = { ...day, at: now };
    updateActiveProfile({ supplementLog: log });
  };

  const recommendedStage = currentMilestone?.recommendedStage || 1;
  const newFoodsToday = getNewFoodsLoggedToday(foods, today);
  const familiarToday = getFamiliarSuggestionsForToday(foods, today, 3);
  const recommendationCandidates = getRankedDailyRecommendations({
    foods,
    recommendedStage,
    today,
    allergyRisk: activeProfile?.allergyRisk,
    allergyRiskDoctorApproved: activeProfile?.allergyRiskDoctorApproved,
  });
  const skippedSet = new Set(skippedFoodIds);
  const nextFood =
    recommendationCandidates.find(f => !skippedSet.has(f.id)) ??
    recommendationCandidates[0] ??
    null;

  const handleSuggestAnother = () => {
    if (!nextFood || recommendationCandidates.length <= 1) return;
    const nextSkipped = [...skippedFoodIds, nextFood.id];
    const hasRemaining = recommendationCandidates.some(f => !nextSkipped.includes(f.id));
    const finalSkipped = hasRemaining ? nextSkipped : [];
    setSkippedFoodIds(finalSkipped);
    try {
      sessionStorage.setItem(skipKey, JSON.stringify(finalSkipped));
    } catch {
      // Ignore storage failures in private browsing modes
    }
  };

  const handleFastLog = (food: FoodItem, reaction: Reaction) => {
    if (!quickLog(food, reaction)) setSelectedFoodId?.(food.id);
  };


  return (
    <div className="flex flex-col gap-3.5 duration-400">
      {/* 0. Active 2-Hour Allergen Observation Watch Banner (highest priority when active) */}
      {activeProfile && (
        <AllergenWatchBanner
          profileId={activeProfile.id}
          onReportReaction={(watch) => {
            if (onReportWatchReaction) onReportWatchReaction(watch);
            else setSelectedFoodId?.(watch.foodId);
          }}
        />
      )}

      {/* 1. Compact Unified Progress & Stage Summary Strip (clean & uncramped even at 360px) */}
      <div className="bg-white rounded-xl p-3.5 sm:p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setProgressListCategory(null);
              setProgressListType('הושלם');
            }}
            className="text-right group flex items-center gap-2.5 min-w-0"
          >
            <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="18" stroke="#EFEEEB" strokeWidth="4" fill="transparent" />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  stroke="#475B4C"
                  strokeWidth="4"
                  fill="transparent"
                  strokeDasharray={2 * Math.PI * 18}
                  strokeDashoffset={2 * Math.PI * 18 * (1 - completedPct / 100)}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute text-xs font-extrabold text-brand-sage">{completedPct}%</span>
            </div>
            <div className="min-w-0">
              <h3 className="font-serif font-bold text-base text-brand-olive leading-tight flex items-center gap-1">
                מסע הטעימות
                <ChevronLeft size={14} className="text-brand-sage shrink-0" />
              </h3>
              <p className="text-xs font-semibold text-brand-olive/75 mt-0.5">
                {progress.tried} נוסו · {completedCount}/{progress.total} הוכנסו
              </p>
            </div>
          </button>

          {/* Compact Stage Pill (opens full timeline modal) */}
          <button
            type="button"
            onClick={() => setIsTimelineModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-brand-cream border border-brand-sand text-brand-sage text-xs font-bold hover:bg-brand-sand/50 transition-colors shrink-0"
          >
            <Milestone size={13} className="shrink-0" />
            <span>{currentMilestone ? currentMilestone.label : 'ציר התפתחות'}</span>
          </button>
        </div>

        {/* 3 Compact Stat Chips */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              setProgressListCategory(null);
              setProgressListType('בתהליך');
            }}
            className="bg-brand-cream/50 border border-brand-sand/60 rounded-lg py-2 px-2 flex items-center justify-between gap-1 text-xs hover:bg-brand-cream transition-colors"
          >
            <span className="text-xs font-bold text-brand-olive/75 truncate">בתהליך</span>
            <span className="font-serif font-bold text-brand-sage shrink-0">{inProgressCount}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProgressListCategory(null);
              setProgressListType('הושלם');
            }}
            className="bg-brand-cream/50 border border-brand-sand/60 rounded-lg py-2 px-2 flex items-center justify-between gap-1 text-xs hover:bg-brand-cream transition-colors"
          >
            <span className="text-xs font-bold text-brand-olive/75 truncate">הושלמו</span>
            <span className="font-serif font-bold text-brand-sage shrink-0">{completedCount}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setProgressListCategory(null);
              setProgressListType('רגישות/תגובה');
            }}
            className={`border rounded-lg py-2 px-2 flex items-center justify-between gap-1 text-xs transition-colors ${
              sensitiveCount > 0
                ? 'bg-red-50 border-red-200 hover:bg-red-100/70'
                : 'bg-brand-cream/50 border-brand-sand/60 hover:bg-brand-cream'
            }`}
          >
            <span className={`text-xs font-bold truncate ${sensitiveCount > 0 ? 'text-red-700' : 'text-brand-olive/75'}`}>
              רגישויות
            </span>
            <span className={`font-serif font-bold shrink-0 ${sensitiveCount > 0 ? 'text-red-700' : 'text-brand-olive/75'}`}>
              {sensitiveCount}
            </span>
          </button>
        </div>
      </div>

      {showRiskCard && (
        <AllergyRiskCard
          doctorApproved={activeProfile?.allergyRiskDoctorApproved}
          onToggleDoctorApproved={(approved) =>
            updateActiveProfile({ allergyRiskDoctorApproved: approved || undefined })
          }
        />
      )}

      {/* 2. Primary Focus Card: Today's Next Recommended Taste + Fast-Log (switches to familiar foods if a new food was already logged today) */}
      {showReadiness ? (
        <ReadinessCard sex={activeProfile?.sex} onStart={() => setActiveTab('foods')} />
      ) : isPreSolids ? (
        <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-2.5 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-1.5 h-full bg-brand-sage" />
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-brand-cream border border-brand-sand flex items-center justify-center text-2xl shrink-0">
              🍼
            </div>
            <div className="flex flex-col text-right">
              <span className="text-xs font-bold text-brand-sage">מתכוננים לשלב הטעימות</span>
              <h4 className="font-serif font-bold text-base text-brand-olive">עוד קצת ומתחילים!</h4>
            </div>
          </div>
          <p className="text-xs text-brand-olive/75 font-semibold leading-relaxed">
            בגיל {babyAge} התזונה מבוססת על הנקה או תמ"ל בלבד. מומלץ להתחיל טעימות סביב גיל 6 חודשים לפי סימני מוכנות.
          </p>
        </div>
      ) : newFoodsToday.length > 0 && !showNewFoodAnyway ? (
        <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-1.5 h-full bg-brand-sage" />
          <div className="flex items-start justify-between gap-2">
            <div className="text-right min-w-0">
              <span className="text-xs font-bold text-brand-sage">היום: מזונות מוכרים</span>
              <h4 className="font-serif font-bold text-base text-brand-olive mt-0.5">
                היום כבר נחשפתם למזון חדש ({newFoodsToday.map(f => f.name).join(', ')})
              </h4>
              <p className="text-xs font-semibold text-brand-olive/75 mt-1 leading-relaxed">
                להמשך היום מומלץ להציע מזונות שכבר הושלמו כדי לשמור על זיהוי ברור במקרה של תגובה.
              </p>
            </div>
          </div>

          {familiarToday.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-2 border-t border-brand-sand/40">
              <span className="text-xs font-bold text-brand-olive/75">רעיונות ממזונות שכבר הושלמו:</span>
              <div className="grid grid-cols-3 gap-1.5">
                {familiarToday.map(food => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => setSelectedFoodId?.(food.id)}
                    className="p-2 rounded-lg bg-brand-cream/45 border border-brand-sand/60 hover:bg-brand-cream flex flex-col items-center gap-1 text-center transition-colors"
                  >
                    <span className="text-xl leading-none">{food.icon}</span>
                    <span className="text-xs font-bold text-brand-olive truncate w-full">{food.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {nextFood && (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowNewFoodAnyway(true)}
                className="text-xs font-bold text-brand-sage hover:underline"
              >
                להציג בכל זאת המלצה למזון חדש
              </button>
            </div>
          )}
        </div>
      ) : nextFood ? (
        <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-1.5 h-full bg-brand-sage" />

          <div className="flex justify-between items-center gap-2">
            <div className="flex items-center gap-3 min-w-0">
              {nextFood.image ? (
                <div className="w-14 h-14 rounded-xl overflow-hidden border border-brand-sand/60 bg-brand-cream shrink-0">
                  <img src={nextFood.image} alt={nextFood.name} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-14 h-14 bg-brand-cream rounded-xl flex items-center justify-center text-3xl shrink-0 border border-brand-sand/50">
                  {nextFood.icon}
                </div>
              )}
              <div className="flex flex-col text-right min-w-0">
                <span className="text-xs font-bold text-brand-sage">הטעימה המומלצת להיום</span>
                <h4 className="font-serif font-bold text-lg leading-tight text-brand-olive truncate">
                  {nextFood.name}
                </h4>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-xs bg-brand-cream text-brand-sage px-2 py-0.5 rounded font-bold border border-brand-sand/40">
                    {nextFood.category}
                  </span>
                  {nextFood.recommendedPhase && (
                    <span className="text-xs bg-brand-cream text-brand-sage px-2 py-0.5 rounded font-bold border border-brand-sand/40">
                      שלב {nextFood.recommendedPhase}
                    </span>
                  )}
                  {nextFood.isAllergen && (
                    <span className="text-xs bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded font-bold border border-amber-300 flex items-center gap-0.5">
                      <AlertTriangle size={9} /> אלרגן
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {recommendationCandidates.length > 1 && (
                <button
                  type="button"
                  onClick={handleSuggestAnother}
                  title="הציעו משהו אחר"
                  aria-label="הציעו מזון אחר להיום"
                  className="text-xs font-bold text-brand-olive/75 hover:bg-brand-cream bg-white px-2.5 py-1.5 rounded-lg border border-brand-sand shadow-soft transition-all flex items-center gap-1"
                >
                  <RefreshCw size={12} />
                  <span>אחר</span>
                </button>
              )}
              {setSelectedFoodId && (
                <button
                  type="button"
                  onClick={() => setSelectedFoodId(nextFood.id)}
                  className="text-xs font-bold text-brand-sage hover:bg-brand-sand/40 bg-brand-cream px-3 py-1.5 rounded-lg border border-brand-sand shadow-soft transition-all"
                >
                  פרטים
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1.5 pt-2 border-t border-brand-sand/40">
            <span className="text-xs font-bold text-brand-olive/70">
              דיווח מהיר (היום • טעימה • {getDefaultPreparationForFood(nextFood)})
            </span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'אהב/ה', label: reactionLabel('אהב/ה', activeProfile?.sex), emoji: '😍', colorClass: 'hover:bg-green-50 text-green-700 border-green-200' },
                { id: 'ניטרלי', label: reactionLabel('ניטרלי', activeProfile?.sex), emoji: '😐', colorClass: 'hover:bg-blue-50 text-blue-700 border-blue-200' },
                { id: 'סירב/ה', label: reactionLabel('סירב/ה', activeProfile?.sex), emoji: '🙅', colorClass: 'hover:bg-amber-50 text-amber-800 border-amber-200' },
              ].map((r) => (
                <motion.button
                  key={r.id}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleFastLog(nextFood, r.id as Reaction)}
                  className={`py-2 px-2 bg-white border rounded-lg font-bold text-xs flex items-center justify-center gap-1 shadow-soft transition-all border-brand-sand/60 ${r.colorClass}`}
                >
                  <span className="text-base">{r.emoji}</span>
                  <span>{r.label}</span>
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        (() => {
          const remainingUncompleted = foods.some(
            f => !f.id.startsWith('custom-') && !f.isAromaticOnly && (f.status === 'נעול' || f.status === 'בתהליך')
          );
          return (
            <div className="bg-white rounded-xl p-5 border border-brand-sand/50 shadow-soft flex items-center justify-center gap-3 text-right">
              <span className="text-3xl">{remainingUncompleted ? '✨' : '🏆'}</span>
              <div>
                <h4 className="font-serif font-bold text-base text-brand-olive">
                  {remainingUncompleted ? 'עשיתם עבודה נהדרת היום!' : 'כל הכבוד!'}
                </h4>
                <p className="text-xs text-brand-olive/70 font-semibold">
                  {remainingUncompleted
                    ? 'אין כרגע המלצה נוספת להיום (ייתכן שממתינים למרווח אלרגנים או לאישור רופא). אפשר לבחור כל מזון בספרייה.'
                    : 'סיימתם את כל המזונות המומלצים בספרייה!'}
                </p>
              </div>
            </div>
          );
        })()
      )}

      <AllergenUpkeepCard
        items={upkeepItems}
        sex={activeProfile?.sex}
        onLog={handleFastLog}
        onOpen={(food) => setSelectedFoodId?.(food.id)}
      />

      {activeProfile && shouldShowSupplements(activeProfile) && (
        <SupplementsCard
          profile={activeProfile}
          onToggle={toggleSupplement}
          onHide={() => updateActiveProfile({ supplementsHidden: true })}
          onOpenNotifications={onOpenNotifications}
        />
      )}

      {showSuppAgeNotice && suppAgeStatus && (
        <div
          role="status"
          className="bg-amber-50/85 border border-amber-200 rounded-xl p-3.5 shadow-soft flex items-start justify-between gap-2.5 text-right"
        >
          <div className="flex flex-col gap-1 min-w-0">
            <p className="text-xs font-bold text-amber-950 leading-snug">
              {suppAgeStatus.statusCode === 'completed-18m'
                ? 'תזכורת התוספים הושהתה אוטומטית (גיל 18 חודשים)'
                : 'תזכורת התוספים עודכנה לברזל בלבד (גיל שנה)'}
            </p>
            <p className="text-xs font-semibold text-amber-900/85 leading-snug">{suppAgeStatus.note}</p>
            {onOpenNotifications && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className="self-start text-xs font-bold text-brand-sage hover:underline mt-0.5"
              >
                פתיחת הגדרות התראות
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={dismissSuppAgeNotice}
            aria-label="סגירת הודעה"
            className="p-1.5 rounded-lg text-amber-900/70 hover:bg-amber-100 shrink-0"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* 3. Compact Quick Actions Row (4 equal compact tiles) */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('הכל');
            setActiveTab('foods');
          }}
          className="bg-white border border-brand-sand/60 py-3 px-1.5 rounded-xl flex flex-col items-center gap-1 shadow-soft hover:bg-brand-cream/50 transition-colors"
        >
          <span className="text-lg leading-none">📖</span>
          <span className="text-xs font-bold text-brand-olive">כל המזונות</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedCategory('אלרגנים');
            setActiveTab('foods');
          }}
          className="bg-white border border-amber-200 py-3 px-1.5 rounded-xl flex flex-col items-center gap-1 shadow-soft hover:bg-amber-50/40 transition-colors"
        >
          <span className="text-lg leading-none">🥜</span>
          <span className="text-xs font-bold text-amber-900">אלרגנים</span>
        </button>

        <button
          type="button"
          onClick={() => (onOpenPlanner ? onOpenPlanner() : setIsTimelineModalOpen(true))}
          className="bg-white border border-brand-sand/60 py-3 px-1.5 rounded-xl flex flex-col items-center gap-1 shadow-soft hover:bg-brand-cream/50 transition-colors"
        >
          <span className="text-lg leading-none">{onOpenPlanner ? '🗓️' : '📈'}</span>
          <span className="text-xs font-bold text-brand-olive">{onOpenPlanner ? 'תכנית' : 'התפתחות'}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsGuidelinesOpen(true)}
          className="bg-red-50/70 border border-red-200 py-3 px-1.5 rounded-xl flex flex-col items-center gap-1 shadow-soft hover:bg-red-100/60 transition-colors"
        >
          <ShieldAlert size={18} className="text-red-600" />
          <span className="text-xs font-bold text-red-900">בטיחות</span>
        </button>
      </div>

      {/* 4. Collapsible Compact Daily Tip Pill (1 line collapsed, expands on tap) */}
      <div className="bg-white rounded-xl border border-brand-sand/50 shadow-soft overflow-hidden">
        <button
          type="button"
          onClick={() => setIsTipOpen(!isTipOpen)}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-right hover:bg-brand-cream/30 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-lg shrink-0">{currentTip.icon}</span>
            <div className="min-w-0">
              <span className="text-xs font-bold text-brand-olive/70 block leading-none">טיפ יומי</span>
              <span className="text-xs font-serif font-bold text-brand-sage truncate block mt-0.5">
                {currentTip.title}
              </span>
            </div>
          </div>
          <ChevronDown
            size={16}
            className={`text-brand-sage shrink-0 transition-transform duration-200 ${isTipOpen ? 'rotate-180' : ''}`}
          />
        </button>
        {isTipOpen && (
          <div className="px-4 pb-3.5 pt-1 border-t border-brand-sand/30 text-xs text-brand-olive/75 font-semibold leading-relaxed">
            {currentTip.content}
          </div>
        )}
      </div>

      {/* Developmental Timeline Modal (on demand — keeps Home ultra clean!) */}
      <AnimatePresence>
        {isTimelineModalOpen && (
          <div
            className="fixed inset-0 z-[160] flex items-center justify-center bg-brand-olive/35 backdrop-blur-sm p-4"
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label="ציר זמן התפתחותי"
            onClick={(e) => e.target === e.currentTarget && setIsTimelineModalOpen(false)}
          >
            <motion.div
              ref={timelineModalRef}
              tabIndex={-1}
              initial={{ scale: 0.96, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0, y: 8 }}
              className="bg-white w-full max-w-md rounded-2xl border border-brand-sand/60 shadow-2xl overflow-hidden max-h-[82dvh] flex flex-col outline-none"
            >
              <div className="px-5 py-3.5 flex items-center justify-between border-b border-brand-sand/40">
                <div>
                  <h3 className="font-serif font-bold text-base text-brand-sage">ציר זמן התפתחותי</h3>
                  <p className="text-xs font-bold text-brand-olive/70">
                    {babyAge
                      ? `גיל נוכחי: ${babyAge}${correctedAge ? ` · גיל מתוקן: ${correctedAge}` : ''}`
                      : 'הגדירו תאריך לידה בפרופיל להתאמה מדויקת'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsTimelineModalOpen(false)}
                  aria-label="סגירה"
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-brand-cream text-brand-olive/70 hover:text-brand-olive"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-3">
                {DEVELOPMENTAL_MILESTONES.map((m, idx) => {
                  const isCompleted = ageInMonths !== null && ageInMonths >= m.maxAge;
                  const isActive = ageInMonths !== null && ageInMonths >= m.minAge && ageInMonths < m.maxAge;
                  return (
                    <div
                      key={m.id}
                      className={`p-3.5 rounded-xl border flex items-start gap-3 ${
                        isActive
                          ? 'bg-brand-cream/60 border-brand-sage shadow-soft'
                          : 'bg-white border-brand-sand/50'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-xs font-bold border-2 ${
                          isActive
                            ? 'bg-brand-sage border-brand-sage text-white'
                            : isCompleted
                              ? 'bg-brand-cream border-brand-sage text-brand-sage'
                              : 'bg-white border-brand-sand text-brand-olive/70'
                        }`}
                      >
                        {isCompleted ? <CheckCircle2 size={14} /> : idx + 1}
                      </div>
                      <div className="flex flex-col gap-0.5 text-right">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-brand-olive">{m.title}</span>
                          <span className="text-xs font-bold text-brand-sage bg-brand-cream px-2 py-0.5 rounded">
                            {m.label}
                          </span>
                          {isActive && (
                            <span className="text-xs font-bold text-white bg-brand-sage px-1.5 py-0.5 rounded flex items-center gap-0.5">
                              <Sparkles size={9} /> כעת
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed mt-1">
                          {m.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}

                {ageInMonths === null && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsTimelineModalOpen(false);
                      setActiveTab('settings');
                    }}
                    className="w-full py-2.5 bg-brand-sage text-white rounded-xl text-xs font-bold shadow-soft"
                  >
                    הגדרת תאריך לידה בפרופיל
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
