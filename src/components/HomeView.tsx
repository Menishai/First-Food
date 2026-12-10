import React from 'react';
import { motion } from 'motion/react';
import { useFoodContext } from '../context';
import { Category, FoodItem, Preparation, Reaction } from '../types';
import {
  getBabyAge,
  getBabyAgeInMonths,
  getCurrentMilestone,
  getLocalDateString,
} from '../utils/babyUtils';
import { DEVELOPMENTAL_MILESTONES, getDailyTip } from '../data/stages';
import { useToast } from './ToastProvider';
import { ChevronLeft, CheckCircle2, Sparkles, AlertTriangle, Calendar, ShieldAlert } from 'lucide-react';

interface HomeViewProps {
  setSelectedCategory: (category: Category | 'הכל' | 'רגישויות') => void;
  setActiveTab: (tab: 'home' | 'foods' | 'calendar' | 'settings') => void;
  setProgressListType: (type: 'הושלם' | 'בתהליך' | null) => void;
  setProgressListCategory: (category: Category | null) => void;
  setSelectedFoodId?: (id: string | null) => void;
  setIsGuidelinesOpen: (open: boolean) => void;
}

const getDefaultPreparationForFood = (food: FoodItem): Preparation => {
  if (food.id === 'f10' || food.id === 'f13') return 'מעוך';
  if (
    food.id === 'f24' ||
    food.id === 'f25' ||
    food.id === 'f45' ||
    food.id === 'f35' ||
    food.id === 'f40' ||
    food.id === 'f28'
  ) {
    return 'אחר';
  }
  if (food.id === 'f42' || food.id === 'f26') return 'מבושל';
  return 'טחון';
};

export const HomeView: React.FC<HomeViewProps> = ({
  setSelectedCategory,
  setActiveTab,
  setProgressListType,
  setProgressListCategory,
  setSelectedFoodId,
  setIsGuidelinesOpen,
}) => {
  const { foods, activeProfile, addAttempt, deleteAttempt } = useFoodContext();
  const { showToast } = useToast();

  const completedCount = foods.filter(f => f.status === 'הושלם').length;
  const inProgressCount = foods.filter(f => f.status === 'בתהליך').length;
  const sensitiveCount = foods.filter(f => f.status === 'רגישות/תגובה').length;

  const currentTip = getDailyTip();

  const birthDateStr = activeProfile?.birthDate;
  const ageInMonths = getBabyAgeInMonths(birthDateStr);
  const babyAge = getBabyAge(birthDateStr);
  const currentMilestone = getCurrentMilestone(birthDateStr);
  const isPreSolids = ageInMonths !== null && ageInMonths < 4;

  // Age-aware Next Recommended Taste
  const recommendedStage = currentMilestone?.recommendedStage || 1;
  const eligibleNextFoods = foods.filter(
    f =>
      !f.id.startsWith('custom-') &&
      !f.isAromaticOnly &&
      (f.status === 'נעול' || f.status === 'בתהליך')
  );
  const nextFood =
    eligibleNextFoods.find(f => (f.recommendedPhase || 1) <= (recommendedStage || 1)) ||
    eligibleNextFoods[0] ||
    null;

  const handleFastLog = (food: FoodItem, reaction: Reaction) => {
    if (food.isAllergen && !food.allergenWarningAcknowledged && setSelectedFoodId) {
      showToast(`${food.name} הוא אלרגן — פתחנו את מסך הפרטים והאזהרות לפני החשיפה הראשונה.`, {
        type: 'warning',
      });
      setSelectedFoodId(food.id);
      return;
    }

    const today = getLocalDateString();
    const prep = getDefaultPreparationForFood(food);
    const createdAttemptId = addAttempt(food.id, {
      date: today,
      amount: 'טעימה',
      reaction,
      preparation: prep,
      notes: '',
    });

    showToast(`נרשמה טעימה של ${food.name} (${reaction})`, {
      type: 'success',
      actionLabel: 'ביטול',
      onAction: () => {
        deleteAttempt(food.id, createdAttemptId);
        showToast(`הטעימה של ${food.name} בוטלה`, { type: 'info' });
      },
    });
  };

  const categorySummaries: { label: string; icon: string; text: string; cat: Category; done: number; total: number }[] = [
    {
      label: 'ירקות',
      icon: '🥦',
      text: 'text-brand-sage',
      cat: 'ירקות',
      done: foods.filter(f => f.category === 'ירקות' && f.status === 'הושלם').length,
      total: foods.filter(f => f.category === 'ירקות').length,
    },
    {
      label: 'פירות',
      icon: '🍎',
      text: 'text-brand-sage',
      cat: 'פירות',
      done: foods.filter(f => f.category === 'פירות' && f.status === 'הושלם').length,
      total: foods.filter(f => f.category === 'פירות').length,
    },
    {
      label: 'חלבונים',
      icon: '🍗',
      text: 'text-brand-sage',
      cat: 'חלבונים',
      done: foods.filter(f => f.category === 'חלבונים' && f.status === 'הושלם').length,
      total: foods.filter(f => f.category === 'חלבונים').length,
    },
    {
      label: 'אלרגנים',
      icon: '🥜',
      text: 'text-amber-800',
      cat: 'אלרגנים',
      done: foods.filter(f => (f.isAllergen || f.category === 'אלרגנים') && f.status === 'הושלם').length,
      total: foods.filter(f => f.isAllergen || f.category === 'אלרגנים').length,
    },
    {
      label: 'דגנים',
      icon: '🌾',
      text: 'text-brand-sage',
      cat: 'דגנים',
      done: foods.filter(f => f.category === 'דגנים' && f.status === 'הושלם').length,
      total: foods.filter(f => f.category === 'דגנים').length,
    },
    {
      label: 'תיבול',
      icon: '🌿',
      text: 'text-brand-sage',
      cat: 'תיבול',
      done: foods.filter(f => f.category === 'תיבול' && f.status === 'הושלם').length,
      total: foods.filter(f => f.category === 'תיבול').length,
    },
  ];

  return (
    <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* 1. Primary Action: Next Recommended Taste (or Pre-Solids card) */}
      {isPreSolids ? (
        <div className="bg-white rounded-xl p-5 border border-brand-sand/50 shadow-soft flex flex-col gap-3 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-1.5 h-full bg-brand-sage" />
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-brand-cream border border-brand-sand flex items-center justify-center text-2xl shrink-0">
              🍼
            </div>
            <div className="flex flex-col text-right">
              <span className="text-[10px] font-bold text-brand-sage">מתכוננים לשלב הטעימות</span>
              <h4 className="font-serif font-bold text-lg text-brand-olive">עוד קצת ומתחילים!</h4>
            </div>
          </div>
          <p className="text-xs text-brand-olive/75 font-semibold leading-relaxed">
            בגיל {babyAge} התזונה מבוססת על הנקה או תמ"ל בלבד. מומלץ להתחיל טעימות סביב גיל 6 חודשים בהתאם לסימני מוכנות ולהנחיית רופא/טיפת חלב.
          </p>
        </div>
      ) : nextFood ? (
        <div className="bg-white rounded-xl p-5 border border-brand-sand/50 shadow-soft flex flex-col gap-4 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-1.5 h-full bg-brand-sage" />

          <div className="flex justify-between items-start gap-2">
            <div className="flex items-center gap-3 min-w-0">
              {nextFood.image ? (
                <div className="w-14 h-14 rounded-xl overflow-hidden border border-brand-sand/60 bg-brand-cream flex items-center justify-center shrink-0">
                  <img src={nextFood.image} alt={nextFood.name} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-14 h-14 bg-brand-cream rounded-xl flex items-center justify-center text-3xl shadow-soft shrink-0 border border-brand-sand/50">
                  {nextFood.icon}
                </div>
              )}
              <div className="flex flex-col text-right min-w-0">
                <span className="text-[10px] font-bold text-brand-sage">הטעימה המומלצת להיום</span>
                <h4 className="font-serif font-bold text-xl leading-tight text-brand-olive mt-0.5 truncate">
                  {nextFood.name}
                </h4>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="text-[9px] bg-brand-cream text-brand-sage px-2 py-0.5 rounded font-bold border border-brand-sand/40">
                    {nextFood.category}
                  </span>
                  {nextFood.recommendedPhase && (
                    <span className="text-[9px] bg-brand-cream text-brand-sage px-2 py-0.5 rounded font-bold border border-brand-sand/40">
                      שלב {nextFood.recommendedPhase}
                    </span>
                  )}
                  {nextFood.isAllergen && (
                    <span className="text-[9px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded font-bold border border-amber-300 flex items-center gap-0.5">
                      <AlertTriangle size={9} className="text-amber-700" /> אלרגן
                    </span>
                  )}
                </div>
              </div>
            </div>

            {setSelectedFoodId && (
              <button
                type="button"
                onClick={() => setSelectedFoodId(nextFood.id)}
                className="text-[11px] font-bold text-brand-sage hover:bg-brand-sand/40 bg-brand-cream px-3 py-1.5 rounded-lg border border-brand-sand shadow-soft transition-all shrink-0"
              >
                פרטים ורישום
              </button>
            )}
          </div>

          <div className="h-px bg-brand-sand/40 w-full" />

          <div className="flex flex-col gap-2">
            <span className="text-[10px] font-bold text-brand-olive/50 text-right">
              דיווח מהיר (היום • כמות: טעימה • {getDefaultPreparationForFood(nextFood)})
            </span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'אהב/ה', label: 'אהב/ה', emoji: '😍', colorClass: 'hover:bg-green-50 text-green-700 border-green-200' },
                { id: 'ניטרלי', label: 'ניטרלי', emoji: '😐', colorClass: 'hover:bg-blue-50 text-blue-700 border-blue-200' },
                { id: 'סירב/ה', label: 'סירב/ה', emoji: '🙅', colorClass: 'hover:bg-amber-50 text-amber-800 border-amber-200' },
              ].map((r) => (
                <motion.button
                  key={r.id}
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleFastLog(nextFood, r.id as Reaction)}
                  className={`py-2.5 px-2 bg-white border rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 shadow-soft transition-all border-brand-sand/60 ${r.colorClass}`}
                >
                  <span className="text-base">{r.emoji}</span>
                  <span>{r.label}</span>
                </motion.button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl p-6 border border-brand-sand/50 shadow-soft flex flex-col items-center justify-center text-center gap-2">
          <span className="text-4xl">🏆</span>
          <h4 className="font-serif font-bold text-lg text-brand-olive">כל הכבוד!</h4>
          <p className="text-xs text-brand-olive/60 font-semibold">סיימתם את כל המזונות המומלצים בספרייה!</p>
        </div>
      )}

      {/* 2. Compact Overall Progress + All 6 Categories */}
      <div className="bg-white rounded-xl p-5 border border-brand-sand/50 shadow-soft">
        <div className="flex justify-between items-start mb-4 gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              setProgressListCategory(null);
              setProgressListType('הושלם');
            }}
            className="cursor-pointer group text-right"
          >
            <h3 className="font-serif font-bold text-xl text-brand-sage leading-none mb-1.5 group-hover:text-brand-primary-container transition-colors">
              מסע הטעימות
            </h3>
            <p className="text-brand-olive/60 text-xs font-semibold flex items-center gap-1">
              הושלמו {completedCount} מתוך {foods.length} מזונות
              <ChevronLeft size={12} className="opacity-45 group-hover:opacity-100 transition-opacity" />
            </p>
          </motion.button>

          <div className="bg-brand-cream p-1 rounded-lg flex items-center gap-1 border border-brand-sand shadow-soft shrink-0">
            <button
              type="button"
              onClick={() => {
                setProgressListCategory(null);
                setProgressListType('בתהליך');
              }}
              className="flex flex-col items-center px-2.5 py-1 rounded-md hover:bg-white transition-colors"
            >
              <span className="text-[10px] font-bold text-brand-sage leading-none mb-0.5 opacity-70">בתהליך</span>
              <span className="font-bold text-brand-sage text-sm">{inProgressCount}</span>
            </button>
            <div className="w-px h-6 bg-brand-sand" />
            <button
              type="button"
              onClick={() => {
                setProgressListCategory(null);
                setProgressListType('הושלם');
              }}
              className="flex flex-col items-center px-2.5 py-1 rounded-md hover:bg-white transition-colors"
            >
              <span className="text-[10px] font-bold text-brand-sage leading-none mb-0.5 opacity-70">הושלם</span>
              <span className="font-bold text-brand-sage text-sm">
                {foods.length > 0 ? Math.round((completedCount / foods.length) * 100) : 0}%
              </span>
            </button>
          </div>
        </div>

        <div className="w-full h-2.5 bg-brand-sand rounded-full overflow-hidden mb-4">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${foods.length > 0 ? (completedCount / foods.length) * 100 : 0}%` }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="h-full bg-brand-sage rounded-full"
          />
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
          {categorySummaries.map((item) => (
            <motion.button
              key={item.cat}
              type="button"
              whileHover={{ y: -1, backgroundColor: '#FFFFFF' }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                setProgressListType('הושלם');
                setProgressListCategory(item.cat);
              }}
              className="bg-brand-cream/35 border border-brand-sand/60 rounded-lg p-2.5 flex flex-col items-center gap-0.5 shadow-soft cursor-pointer transition-all"
            >
              <span className="text-lg">{item.icon}</span>
              <span className={`text-[10px] font-bold ${item.text}`}>{item.label}</span>
              <span className="text-xs font-extrabold text-brand-olive">
                {item.done}/{item.total}
              </span>
            </motion.button>
          ))}
        </div>
      </div>

      {/* 3. Developmental Milestone Timeline */}
      <div className="bg-white rounded-xl p-5 border border-brand-sand/50 shadow-soft flex flex-col gap-3.5 text-right">
        <div className="flex justify-between items-center gap-2">
          <h4 className="font-serif font-bold text-base text-brand-sage">ציר זמן התפתחותי</h4>
          <span className="text-[10px] font-bold text-brand-olive/50">
            {babyAge ? babyAge : 'לא הוגדר תאריך לידה'}
          </span>
        </div>

        {ageInMonths === null ? (
          <div className="bg-brand-cream/40 border border-brand-sand p-3.5 rounded-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Calendar size={18} className="text-brand-sage shrink-0" />
              <p className="text-xs text-brand-olive/75 font-semibold">
                הזינו תאריך לידה כדי להתאים את ציר הזמן וההמלצות לגיל המדויק.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="px-3 py-1.5 bg-brand-sage text-white rounded-lg text-[11px] font-bold shrink-0 shadow-soft"
            >
              הגדרת גיל
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-5 gap-1.5 relative mt-1">
              <div className="absolute top-4 left-[10%] right-[10%] h-0.5 bg-brand-sand -z-0" />

              {DEVELOPMENTAL_MILESTONES.map((m, idx) => {
                const isCompleted = ageInMonths >= m.maxAge;
                const isActive = ageInMonths >= m.minAge && ageInMonths < m.maxAge;

                return (
                  <div key={m.id} className="flex flex-col items-center text-center gap-1.5 relative z-10">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all shadow-soft text-xs ${
                        isActive
                          ? 'bg-brand-sage border-brand-sage text-white scale-110 ring-4 ring-brand-sage/10 font-bold'
                          : isCompleted
                            ? 'bg-brand-cream border-brand-sage text-brand-sage'
                            : 'bg-white border-brand-sand text-brand-olive/35'
                      }`}
                    >
                      {isCompleted ? <CheckCircle2 size={14} className="text-brand-sage" /> : <span>{idx + 1}</span>}
                    </div>
                    <div className="flex flex-col">
                      <span className={`text-[9px] font-bold leading-tight ${isActive ? 'text-brand-sage' : 'text-brand-olive/60'}`}>
                        {m.title}
                      </span>
                      <span className={`text-[8px] leading-tight ${isActive ? 'font-bold text-brand-olive/80' : 'text-brand-olive/45'}`}>
                        {m.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {currentMilestone && (
              <div className="bg-brand-cream/35 border border-brand-sand p-3.5 rounded-lg flex gap-2.5 items-start shadow-soft">
                <Sparkles size={15} className="text-brand-sage shrink-0 mt-0.5" />
                <div className="flex flex-col gap-0.5 text-right">
                  <span className="text-[10px] font-bold text-brand-sage">
                    מה כדאי להציע כעת? ({currentMilestone.title})
                  </span>
                  <p className="text-xs text-brand-olive/80 leading-relaxed font-semibold">
                    {currentMilestone.desc}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* 4. Rotating Daily Tip */}
      <div className={`bg-white rounded-xl p-5 border ${currentTip.border} flex flex-col sm:flex-row gap-3.5 items-center`}>
        <div className="w-13 h-13 bg-brand-cream rounded-xl flex items-center justify-center text-2xl shadow-soft shrink-0 border border-brand-sand/50">
          {currentTip.icon}
        </div>
        <div className="flex flex-col text-center sm:text-right">
          <span className="text-[10px] font-bold text-brand-olive/45 mb-0.5">{currentTip.sub}</span>
          <h4 className="font-serif font-bold text-base leading-tight text-brand-sage mb-1">{currentTip.title}</h4>
          <p className="text-xs leading-relaxed text-brand-olive/75 font-medium">{currentTip.content}</p>
        </div>
      </div>

      {/* 5. Quick Actions — including 1-tap Safety & Emergency Guidelines */}
      <div className="flex flex-col gap-2.5">
        <h4 className="font-serif font-bold text-base text-brand-sage px-1">גישה מהירה</h4>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setIsGuidelinesOpen(true)}
            className="bg-red-50/70 border border-red-200 p-3.5 rounded-xl flex flex-col items-center gap-1.5 shadow-soft transition-all"
          >
            <ShieldAlert size={22} className="text-red-600" />
            <span className="text-[11px] font-bold text-red-900">בטיחות וחירום</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              setSelectedCategory('אלרגנים');
              setActiveTab('foods');
            }}
            className="bg-white border border-amber-200 p-3.5 rounded-xl flex flex-col items-center gap-1.5 shadow-soft transition-all"
          >
            <span className="text-xl leading-none">🥜</span>
            <span className="text-[11px] font-bold text-brand-olive">אלרגנים</span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              setSelectedCategory('רגישויות');
              setActiveTab('foods');
            }}
            className="bg-white border border-brand-sand/60 p-3.5 rounded-xl flex flex-col items-center gap-1.5 shadow-soft transition-all"
          >
            <span className="text-xl leading-none">🔍</span>
            <span className="text-[11px] font-bold text-brand-olive">
              רגישויות {sensitiveCount > 0 ? `(${sensitiveCount})` : ''}
            </span>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              setSelectedCategory('הכל');
              setActiveTab('foods');
            }}
            className="bg-white border border-brand-sand/60 p-3.5 rounded-xl flex flex-col items-center gap-1.5 shadow-soft transition-all"
          >
            <span className="text-xl leading-none">📖</span>
            <span className="text-[11px] font-bold text-brand-olive">כל המזונות</span>
          </motion.button>
        </div>
      </div>
    </div>
  );
};
