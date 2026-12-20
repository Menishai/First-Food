import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, Crown, RotateCcw } from 'lucide-react';
import { FoodItem } from '../types';
import { getBlwGuidance, getScientificDetails } from '../data/foodDetails';
import { useFoodContext } from '../context';
import { usePremium } from '../premium/PremiumProvider';
import { isPremiumGuideFood } from '../premium/config';
import { hasAllergyRisk } from './HealthBackgroundFields';
import { getLastEatenDate } from '../utils/insights';
import { daysBetween, getLocalDateString } from '../utils/babyUtils';
import { countEatenExposures, REQUIRED_EXPOSURES } from '../utils/security';
import { gendered } from '../utils/gender';
import { useToast } from './ToastProvider';

export const FOOD_STATUS_LABELS: Record<FoodItem['status'], { text: string; bg: string }> = {
  'נעול': { text: 'טרם נוסה', bg: 'bg-brand-sand/50 text-brand-olive/70 border border-brand-sand' },
  'בתהליך': { text: 'בתהליך חשיפה', bg: 'bg-brand-cream text-brand-sage border border-brand-sand shadow-soft' },
  'הושלם': { text: 'נאכל 3 פעמים', bg: 'bg-brand-on-primary-container text-brand-sage border border-brand-sage/20 shadow-soft' },
  'רגישות/תגובה': { text: 'חשד לתגובה', bg: 'bg-red-50 text-red-700 border border-red-200 shadow-soft' },
};

interface FoodDetailsViewProps {
  food: FoodItem;
}

export const FoodDetailsView: React.FC<FoodDetailsViewProps> = ({ food }) => {
  const scientific = getScientificDetails(food);
  const premium = usePremium();
  const { showToast } = useToast();
  // Every food can be logged and keeps its safety card for free; the full guide of a few advanced foods is Premium.
  const guideLocked = isPremiumGuideFood(food) && !premium.isPremium;
  const { activeProfile, setIntroducedPrior } = useFoodContext();
  const babySex = activeProfile?.sex;
  const feedingStyle = activeProfile?.feedingStyle ?? 'mixed';
  const blwGuidance = getBlwGuidance(food, scientific);
  const [isBlwOpen, setIsBlwOpen] = useState(feedingStyle === 'blw' || feedingStyle === 'mixed');
  const eatenExposures = countEatenExposures(food.attempts);
  const isPriorOnly = Boolean(food.introducedPrior) && eatenExposures < REQUIRED_EXPOSURES && food.status === 'הושלם';
  const showRiskNote =
    food.isAllergen && food.attempts.length === 0 && !food.introducedPrior && hasAllergyRisk(activeProfile?.allergyRisk);
  const lastEaten = food.isAllergen ? getLastEatenDate(food) : null;
  const daysSinceEaten = lastEaten ? daysBetween(lastEaten, getLocalDateString()) : null;
  const statusLabel = isPriorOnly
    ? { text: 'דווח שכבר בתפריט', bg: 'bg-brand-on-primary-container text-brand-sage border border-brand-sage/20 shadow-soft' }
    : FOOD_STATUS_LABELS[food.status] || { text: food.status, bg: 'bg-brand-sand text-brand-olive' };

  const canTogglePrior = food.status !== 'רגישות/תגובה' && eatenExposures < REQUIRED_EXPOSURES;

  const handleTogglePrior = () => {
    const next = !food.introducedPrior;
    setIntroducedPrior(food.id, next);
    showToast(
      next
        ? `${food.name} סומן שכבר נאכל בתפריט.`
        : `בוטל הסימון של ${food.name} כ"כבר בתפריט".`,
      { type: next ? 'success' : 'info' }
    );
  };

  return (
    <div className="flex flex-col gap-4 text-right duration-200">
      {/* Hero Image */}
      <div className="relative w-full aspect-[16/10] overflow-hidden rounded-xl border border-brand-sand/65 shadow-soft shrink-0">
        {food.image ? (
          <img src={food.image} alt={food.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-brand-cream flex items-center justify-center text-7xl select-none">
            {food.icon}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
        <div className="absolute bottom-3 right-4 flex items-center gap-2">
          {food.recommendedPhase && (
            <span className="px-2.5 py-0.5 rounded-lg bg-brand-cream text-brand-sage font-bold text-xs border border-brand-sand shadow-soft">
              שלב {food.recommendedPhase}
            </span>
          )}
          {food.isAllergen && (
            <span className="px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 font-bold text-xs border border-amber-300 shadow-soft">
              אלרגן
            </span>
          )}
        </div>
      </div>

      {/* "Already eats this" toggle for parents who started solids before using TeimaLI */}
      {canTogglePrior && (
        <button
          type="button"
          aria-pressed={Boolean(food.introducedPrior)}
          onClick={handleTogglePrior}
          className={`w-full py-2.5 px-3.5 rounded-xl font-bold text-xs border transition-all flex items-center justify-center gap-2 shadow-soft ${
            food.introducedPrior
              ? 'bg-brand-on-primary-container/70 text-brand-sage border-brand-sage/30 hover:bg-brand-on-primary-container'
              : 'bg-white text-brand-sage border-brand-sand hover:bg-brand-cream'
          }`}
        >
          {food.introducedPrior ? (
            <>
              <RotateCcw size={14} />
              <span>סומן שכבר בתפריט · לחצו לביטול</span>
            </>
          ) : (
            <>
              <CheckCircle2 size={15} />
              <span>
                {gendered(babySex, {
                  m: `כבר אוכל ${food.name} (הוכנס לפני האפליקציה)`,
                  f: `כבר אוכלת ${food.name} (הוכנס לפני האפליקציה)`,
                  n: `כבר אוכל/ת ${food.name} (הוכנס לפני האפליקציה)`,
                })}
              </span>
            </>
          )}
        </button>
      )}

      {/* Title & Description */}
      <div className="bg-white p-5 rounded-xl border border-brand-sand/40 shadow-soft flex flex-col gap-2">
        <div className="flex justify-between items-center gap-2">
          <h1 className="font-serif text-lg font-bold text-brand-olive">{food.name}</h1>
          <span className={`px-2.5 py-0.5 rounded-lg font-bold text-xs shrink-0 ${statusLabel.bg}`}>
            {statusLabel.text}
          </span>
        </div>
        <p className="text-sm text-brand-olive/80 font-semibold leading-relaxed">
          {scientific.description}
        </p>
        {food.servingSuggestion && (
          <div className="mt-1 pt-2.5 border-t border-brand-sand/40 text-sm text-brand-sage font-bold leading-relaxed">
            🥄 הגשה מהירה: <span className="text-brand-olive/80 font-semibold">{food.servingSuggestion}</span>
          </div>
        )}
        {food.status === 'רגישות/תגובה' && (
          <div className="mt-1 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 font-bold leading-relaxed">
            תועדה תגובה חשודה למזון הזה. אל תציעו אותו שוב לפני שתתייעצו עם רופא הילדים.
          </div>
        )}
        {food.isAllergen && food.status !== 'רגישות/תגובה' && (food.attempts.length > 0 || food.introducedPrior) && (
          <div className="mt-1 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 font-bold leading-relaxed">
            אחרי שהאלרגן הוכנס לתפריט, המשיכו להציע אותו באופן קבוע, בלי הפסקות ארוכות.
            {daysSinceEaten !== null ? (
              <span className="block mt-1 font-semibold">
                {daysSinceEaten === 0 ? 'נאכל לאחרונה היום.' : `נאכל לאחרונה לפני ${daysSinceEaten} ימים.`}
              </span>
            ) : (
              food.introducedPrior && (
                <span className="block mt-1 font-semibold">
                  סומן שכבר בתפריט — כדאי להציע השבוע כדי לשמור על הסבילות.
                </span>
              )
            )}
          </div>
        )}
        {showRiskNote && (
          <div className="mt-1 p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950 font-bold leading-relaxed">
            ציינתם רקע של אקזמה או אלרגיה. לפני החשיפה הראשונה למזון הזה, תאמו את התוכנית עם רופא הילדים.
          </div>
        )}
      </div>

      {guideLocked ? (
        <button
          type="button"
          onClick={() => premium.openPaywall('guide')}
          className="p-4 rounded-xl bg-brand-cream/60 border border-brand-sand flex items-center gap-3 text-right shadow-soft"
        >
          <span className="w-10 h-10 rounded-full bg-brand-sage text-white flex items-center justify-center shrink-0">
            <Crown size={18} />
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-bold text-brand-olive">המדריך המלא ל{food.name} — ב-Premium</span>
            <span className="text-xs font-semibold text-brand-olive/70">
              רכיבים תזונתיים והכנה לפי גיל. כרטיס הבטיחות וההגשה המהירה כאן חינם תמיד.
            </span>
          </span>
        </button>
      ) : (
        <>
        {/* Notable nutrients — names only. Quantities are not shown until they are
            sourced per infant serving and reviewed by a dietitian. */}
        {scientific.highlights.length > 0 && (
          <div>
            <h3 className="font-serif text-xs font-bold text-brand-olive/70 mb-2 mr-1">רכיבים תזונתיים בולטים</h3>
            <div className="flex flex-wrap gap-2">
              {scientific.highlights.map((h, i) => (
                <span
                  key={i}
                  className="px-3 py-1.5 bg-white border border-brand-sand/55 rounded-lg text-xs font-bold text-brand-sage shadow-soft"
                >
                  {h.label}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Age-Based Preparation Guide */}
        <div className="flex flex-col gap-2.5">
          <h3 className="font-serif text-xs font-bold text-brand-olive/75 mb-0.5 mr-1">מדריך הכנה והגשה בטוחה לפי גיל</h3>

          {/* BLW / Finger-Food Highlight Card (prominent for BLW & Mixed styles; 1-tap toggle for Purees) */}
          <div className="rounded-xl bg-brand-cream/45 border border-brand-sage/30 shadow-soft overflow-hidden text-right">
            <button
              type="button"
              aria-expanded={isBlwOpen}
              onClick={() => setIsBlwOpen(open => !open)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-brand-cream/70 transition-colors"
            >
              <span className="text-xs font-bold text-brand-sage flex items-center gap-1.5">
                <span>🖐️</span>
                <span>איך מגישים כאוכל אצבעות (BLW)?</span>
                {feedingStyle === 'blw' && (
                  <span className="px-1.5 py-0.5 rounded bg-brand-sage text-white text-[11px] font-bold">מומלץ לגישה שלך</span>
                )}
              </span>
              <ChevronDown
                size={15}
                className={`text-brand-sage shrink-0 transition-transform ${isBlwOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {isBlwOpen && (
              <div className="px-3.5 pb-3.5 pt-2 bg-white/80 border-t border-brand-sand/50 flex flex-col gap-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-extrabold text-brand-sage">6–8 חודשים (אחיזת כף יד)</span>
                  <p className="text-xs text-brand-olive/80 font-semibold leading-relaxed">{blwGuidance.age6m}</p>
                </div>
                <div className="flex flex-col gap-0.5 pt-1.5 border-t border-brand-sand/40">
                  <span className="text-xs font-extrabold text-brand-sage">9+ חודשים (אחיזת פינצטה)</span>
                  <p className="text-xs text-brand-olive/80 font-semibold leading-relaxed">{blwGuidance.age9m}</p>
                </div>
              </div>
            )}
          </div>

          {[
            { badge: '6ח׳', title: 'גיל 6 חודשים (חשיפה ראשונית)', body: scientific.preparation.age6m },
            { badge: '9ח׳', title: 'גיל 9 חודשים (התקדמות במרקמים)', body: scientific.preparation.age9m },
            { badge: '12+', title: 'גיל 12 חודשים ומעלה (פעוטות)', body: scientific.preparation.age12m },
          ].map((step) => (
            <div key={step.badge} className="p-3.5 rounded-xl bg-white border border-brand-sand/50 shadow-soft flex gap-3 items-start text-right">
              <div className="w-10 h-10 rounded-full bg-brand-cream border border-brand-sand flex items-center justify-center shrink-0 text-brand-sage font-extrabold text-xs shadow-soft">
                {step.badge}
              </div>
              <div className="flex flex-col gap-0.5">
                <h4 className="text-xs font-bold text-brand-sage">{step.title}</h4>
                <p className="text-xs text-brand-olive/75 mt-1 font-semibold leading-relaxed">{step.body}</p>
              </div>
            </div>
          ))}
        </div>

        </>
      )}

      {/* Safety & Allergies Card */}
      <div
        className={`p-4 rounded-xl border flex flex-col gap-2 shadow-soft ${
          food.isAllergen ? 'bg-red-50/45 border-red-200' : 'bg-brand-cream/35 border-brand-sand'
        }`}
      >
        <div className="flex items-center gap-2">
          <AlertCircle className={food.isAllergen ? 'text-red-600' : 'text-brand-sage'} size={17} />
          <h4 className={`font-serif text-xs font-bold ${food.isAllergen ? 'text-red-800' : 'text-brand-sage'}`}>
            דגשי בטיחות ואלרגיות
          </h4>
        </div>
        <p className="text-xs text-brand-olive/80 font-semibold leading-relaxed">
          {scientific.safety.overview}
        </p>
        <div className="flex flex-col gap-1.5 mt-1 border-t border-brand-sand/40 pt-2">
          {scientific.safety.tips.map((tip, idx) => (
            <div key={idx} className="flex items-start gap-1.5 text-xs text-brand-olive/75 font-semibold leading-relaxed">
              <span className="text-brand-sage mt-0.5">•</span>
              <span>{tip}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
