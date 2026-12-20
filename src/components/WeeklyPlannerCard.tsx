import React, { useMemo, useState } from 'react';
import { CalendarDays, Crown, Lock, RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { useFoodContext } from '../context';
import { usePremium } from '../premium/PremiumProvider';
import { getCurrentMilestone, getFeedingBirthDate, getLocalDateString } from '../utils/babyUtils';
import { buildWeeklyFeedingPlan, type WeeklyPlanSlot, type WeeklySlotKind } from '../utils/weeklyPlanner';

interface WeeklyPlannerCardProps {
  onSelectFood: (foodId: string) => void;
}

const SLOT_META: Record<WeeklySlotKind, { label: string; badgeClass: string }> = {
  'new-allergen': {
    label: 'אלרגן חדש',
    badgeClass: 'bg-amber-100 text-amber-950 border-amber-300',
  },
  'new-food': {
    label: 'מזון חדש',
    badgeClass: 'bg-brand-on-primary-container text-brand-sage border-brand-sage/25',
  },
  'allergen-upkeep': {
    label: 'שמירת אלרגן',
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-200',
  },
  'iron-rich': {
    label: 'מקור ברזל',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  },
};

const SlotRow: React.FC<{ slot: WeeklyPlanSlot; onSelectFood: (id: string) => void }> = ({
  slot,
  onSelectFood,
}) => {
  const meta = SLOT_META[slot.kind];
  return (
    <button
      type="button"
      onClick={() => onSelectFood(slot.food.id)}
      className="w-full p-2.5 rounded-lg border border-brand-sand/55 bg-white hover:border-brand-sage/45 active:bg-brand-cream/40 transition-all text-right flex items-center gap-2.5"
    >
      <div className="w-9 h-9 rounded-lg bg-brand-cream border border-brand-sand/50 overflow-hidden flex items-center justify-center text-lg shrink-0">
        {slot.food.image ? (
          <img src={slot.food.image} alt={slot.food.name} loading="lazy" className="w-full h-full object-cover" />
        ) : (
          slot.food.icon
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center flex-wrap gap-1.5">
          <span className="text-sm font-bold text-brand-olive truncate">{slot.food.name}</span>
          <span
            className={`text-[11px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
              slot.isContinuation
                ? 'bg-orange-50 text-orange-950 border-orange-300'
                : meta.badgeClass
            }`}
          >
            {slot.badgeLabel ?? meta.label}
          </span>
          {slot.timeBadge && (
            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 shrink-0">
              ☀️ {slot.timeBadge}
            </span>
          )}
        </div>
        <p className="text-xs font-semibold text-brand-olive/75 mt-0.5 leading-snug">{slot.reason}</p>
      </div>
    </button>
  );
};

export const WeeklyPlannerCard: React.FC<WeeklyPlannerCardProps> = ({ onSelectFood }) => {
  const { foods, activeProfile } = useFoodContext();
  const { isPremium, openPaywall } = usePremium();
  const [rotationOffset, setRotationOffset] = useState(0);

  const today = getLocalDateString();
  const feedingBirthDate = getFeedingBirthDate(activeProfile?.birthDate, activeProfile?.gestationalWeeks);
  const milestone = getCurrentMilestone(feedingBirthDate);
  const recommendedStage = milestone?.recommendedStage || 1;

  const plan = useMemo(
    () =>
      buildWeeklyFeedingPlan({
        foods,
        recommendedStage,
        today,
        allergyRisk: activeProfile?.allergyRisk,
        allergyRiskDoctorApproved: activeProfile?.allergyRiskDoctorApproved,
        feedingStyle: activeProfile?.feedingStyle,
        rotationOffset,
      }),
    [
      foods,
      recommendedStage,
      today,
      activeProfile?.allergyRisk,
      activeProfile?.allergyRiskDoctorApproved,
      activeProfile?.feedingStyle,
      rotationOffset,
    ]
  );

  const visibleDays = isPremium ? plan.days : plan.days.slice(0, 1);
  const lockedDaysCount = isPremium ? 0 : Math.max(0, plan.days.length - 1);

  return (
    <div className="flex flex-col gap-3.5">
      {/* Header & Summary */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-brand-sand/50 shadow-soft flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="font-serif font-bold text-base text-brand-sage flex items-center gap-1.5">
              <CalendarDays size={18} />
              תכנית האכלה שבועית חכמה
            </h4>
            <p className="text-xs font-semibold text-brand-olive/75 mt-0.5 leading-relaxed">
              מזון חדש אחד לכל היותר ביום, אלרגנים בבוקר בלבד במרווח 3 ימים, ושילוב חזרות ומקורות ברזל.
            </p>
          </div>
          {isPremium && (
            <button
              type="button"
              onClick={() => setRotationOffset(v => v + 1)}
              aria-label="הצעת חלופה שבועית אחרת"
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-brand-cream border border-brand-sand text-brand-sage text-xs font-bold flex items-center gap-1.5 shrink-0 hover:bg-brand-sand/40 transition-colors"
            >
              <RefreshCw size={13} />
              <span>רענון</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="bg-brand-cream/45 border border-brand-sand/60 rounded-lg py-2 px-2">
            <div className="font-serif font-bold text-base text-brand-sage">{plan.summary.newFoods + plan.summary.newAllergens}</div>
            <div className="text-xs font-bold text-brand-olive/75">מזונות חדשים</div>
          </div>
          <div className="bg-amber-50/55 border border-amber-200 rounded-lg py-2 px-2">
            <div className="font-serif font-bold text-base text-amber-900">{plan.summary.newAllergens}</div>
            <div className="text-xs font-bold text-amber-900/80">אלרגנים בבוקר</div>
          </div>
          <div className="bg-emerald-50/55 border border-emerald-200 rounded-lg py-2 px-2">
            <div className="font-serif font-bold text-base text-emerald-900">{plan.summary.upkeepSlots}</div>
            <div className="text-xs font-bold text-emerald-900/80">חזרות אלרגנים</div>
          </div>
        </div>

        {plan.allergensBlockedByRisk && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2 text-xs font-bold text-amber-950 leading-relaxed">
            <ShieldAlert size={16} className="text-amber-700 shrink-0 mt-0.5" />
            <span>
              סומן רקע אלרגי בפרופיל — התכנית מדלגת על אלרגנים חדשים עד שתאשרו במסך הבית או בהגדרות שהרופא אישר חשיפה.
            </span>
          </div>
        )}

        {!plan.hasCompletedIronFoods && (
          <p className="text-xs font-semibold text-brand-olive/75 bg-brand-cream/40 border border-brand-sand/50 rounded-lg px-3 py-2 leading-relaxed">
            ברגע שיושלמו מקורות ברזל (כגון הודו אדום, בקר, עדשים או טחינה), הם ישובצו אוטומטית כעוגן יומי בלי להתנגש עם מזונות חדשים.
          </p>
        )}
      </div>

      {/* Visible Days */}
      <div className="flex flex-col gap-2.5">
        {visibleDays.map(day => (
          <section
            key={day.date}
            className="bg-white rounded-xl p-3.5 border border-brand-sand/55 shadow-soft flex flex-col gap-2"
          >
            <div className="flex items-center justify-between px-0.5">
              <h5 className="font-serif font-bold text-sm text-brand-sage">{day.weekdayLabel}</h5>
              <span className="text-xs font-bold text-brand-olive/70">{day.shortDate}</span>
            </div>

            {day.dayIndex === 0 && plan.newFoodsLoggedToday.length > 0 && (
              <div className="text-xs font-bold text-brand-sage bg-brand-on-primary-container/70 border border-brand-sage/25 rounded-lg px-3 py-2 leading-snug">
                ✓ היום כבר תועד מזון חדש ({plan.newFoodsLoggedToday.map(f => f.name).join(', ')})
                {plan.newAllergensLoggedToday.length > 0
                  ? ' — להמשך היום ומחר מתמקדים במזונות מוכרים לשמירה על מעקב אלרגן נקי.'
                  : ' — להמשך היום מומלץ להציע מזונות מוכרים שכבר הושלמו.'}
              </div>
            )}

            {day.slots.length > 0 ? (
              <div className="flex flex-col gap-1.5">
                {day.slots.map(slot => (
                  <SlotRow key={`${day.date}-${slot.kind}-${slot.food.id}`} slot={slot} onSelectFood={onSelectFood} />
                ))}
              </div>
            ) : (
              <p className="text-xs font-semibold text-brand-olive/70 bg-brand-cream/30 rounded-lg px-3 py-2">
                יום רגוע לגיוון ממזונות שכבר הוכנסו לתפריט.
              </p>
            )}
          </section>
        ))}
      </div>

      {/* Premium Upsell Card for Days 2–7 when not subscribed */}
      {!isPremium && lockedDaysCount > 0 && (
        <div className="bg-white rounded-xl p-5 border-2 border-brand-sage/30 shadow-soft flex flex-col items-center text-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-brand-cream border border-brand-sand flex items-center justify-center text-brand-sage">
            <Lock size={20} />
          </div>
          <div>
            <h5 className="font-serif font-bold text-base text-brand-olive">
              עוד {lockedDaysCount} ימים מתוכננים מחכים לכם
            </h5>
            <p className="text-xs font-semibold text-brand-olive/75 mt-1 max-w-sm leading-relaxed">
              ב-טעימלי Premium תקבלו תכנית שבועית מלאה ומותאמת אישית לגיל, לרקע האלרגי, לגישת ההאכלה ולמקורות הברזל שלכם — כולל רענון חלופות בנגיעה.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openPaywall('planner')}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-sage text-white font-bold text-sm shadow-soft hover:bg-brand-sage/95 active:scale-[0.98] transition-all flex items-center gap-2"
          >
            <Crown size={16} />
            <span>פתיחת התכנית השבועית המלאה</span>
            <Sparkles size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
