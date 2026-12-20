import React from 'react';
import { Bell, CheckCircle2, Pill, RotateCcw, ShieldAlert, Sprout } from 'lucide-react';
import type { FoodItem, Profile, Reaction } from '../types';
import { formatLocalDateHe, getLocalDateString } from '../utils/babyUtils';
import { formatClockHHMM } from '../utils/allergenWatch';
import { babyNoun, gendered, reactionLabel } from '../utils/gender';
import { AllergenUpkeepItem, getSupplementPlan } from '../utils/insights';

const cardBase = 'bg-white rounded-xl p-4 border shadow-soft flex flex-col gap-2.5 text-right';

/** 4–6 months (corrected), nothing logged yet: readiness signs instead of a daily food. */
export const ReadinessCard: React.FC<{ sex?: Profile['sex']; onStart: () => void }> = ({ sex, onStart }) => (
  <div className={`${cardBase} border-brand-sand/50`}>
    <div className="flex items-center gap-2 text-brand-sage">
      <Sprout size={18} className="shrink-0" />
      <h4 className="font-serif font-bold text-base text-brand-olive">מתי מתחילים? סימני מוכנות</h4>
    </div>
    <p className="text-sm text-brand-olive/80 font-semibold leading-relaxed">
      ההמלצה היא להתחיל במזון משלים סביב גיל 6 חודשים, ולא לפני גיל 4 חודשים. לפני שמתחילים, בדקו ש{babyNoun(sex)}:
    </p>
    <ul className="list-disc list-inside text-sm text-brand-olive/80 font-semibold space-y-1">
      <li>
        {gendered(sex, {
          m: 'יושב עם מעט תמיכה ומחזיק ראש יציב',
          f: 'יושבת עם מעט תמיכה ומחזיקה ראש יציב',
          n: 'יושב/ת עם מעט תמיכה ומחזיק/ה ראש יציב',
        })}
      </li>
      <li>
        {gendered(sex, {
          m: 'מתעניין באוכל ופותח פה מול כפית',
          f: 'מתעניינת באוכל ופותחת פה מול כפית',
          n: 'מתעניין/ת באוכל ופותח/ת פה מול כפית',
        })}
      </li>
      <li>
        {gendered(sex, {
          m: 'כבר לא דוחף החוצה כל אוכל עם הלשון',
          f: 'כבר לא דוחפת החוצה כל אוכל עם הלשון',
          n: 'כבר לא דוחף/ת החוצה כל אוכל עם הלשון',
        })}
      </li>
    </ul>
    <p className="text-xs text-brand-olive/70 font-semibold">כדאי להתייעץ עם אחות טיפת חלב לפני ההתחלה.</p>
    <button
      type="button"
      onClick={onStart}
      className="self-start px-4 py-2.5 bg-brand-sage text-white rounded-lg font-bold text-sm shadow-soft"
    >
      התחלנו — לספריית המזונות
    </button>
  </div>
);

/** Parent reported eczema / food allergy / family history: plan allergens with the doctor. */
export const AllergyRiskCard: React.FC<{
  doctorApproved?: boolean;
  onToggleDoctorApproved?: (approved: boolean) => void;
}> = ({ doctorApproved, onToggleDoctorApproved }) => (
  <div className={`${cardBase} border-amber-300 bg-amber-50/60`}>
    <div className="flex items-center gap-2 text-amber-800">
      <ShieldAlert size={18} className="shrink-0" />
      <h4 className="font-serif font-bold text-base text-amber-950">לתכנן את האלרגנים עם הרופא</h4>
    </div>
    <p className="text-sm text-amber-950/90 font-semibold leading-relaxed">
      בגלל הרקע הרפואי שציינתם, משרד הבריאות ממליץ לתכנן את החשיפה למזונות אלרגניים עם רופא הילדים ותזונאית — רצוי לפני
      גיל 6 חודשים. עד לאישור הרופא, ההמלצה היומית תדלג על אלרגנים.
    </p>
    {onToggleDoctorApproved && (
      <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
        <input
          type="checkbox"
          checked={Boolean(doctorApproved)}
          onChange={e => onToggleDoctorApproved(e.target.checked)}
          className="mt-0.5 w-5 h-5 accent-[#475B4C] shrink-0"
        />
        <span className="text-xs font-bold text-amber-950 leading-snug">
          התייעצתי עם הרופא — אפשר לכלול אלרגנים בהמלצה היומית
        </span>
      </label>
    )}
  </div>
);

/** Daily vitamin D / iron check-off, by chronological age (plus preemie early-iron override). Shows each supplement's exact logged time to prevent two-parent double dosing. */
export const SupplementsCard: React.FC<{
  profile: Profile;
  onToggle: (key: 'vitaminD' | 'iron') => void;
  onHide: () => void;
  onOpenNotifications?: () => void;
}> = ({ profile, onToggle, onHide, onOpenNotifications }) => {
  const basePlan = getSupplementPlan(profile.birthDate);
  if (!basePlan) return null;
  const isPreemie = Boolean(profile.gestationalWeeks && profile.gestationalWeeks < 37);
  const preemieEarlyIron = Boolean(isPreemie && profile.earlyIronPrescribed);
  const plan = {
    vitaminD: basePlan.vitaminD,
    iron: basePlan.iron || preemieEarlyIron,
  };
  const today = profile.supplementLog?.[getLocalDateString()] ?? {};
  const vitDClock = today.vitaminD && (today.vitaminDAt ?? today.at) ? formatClockHHMM((today.vitaminDAt ?? today.at)!) : null;
  const ironClock = today.iron && (today.ironAt ?? today.at) ? formatClockHHMM((today.ironAt ?? today.at)!) : null;
  const items = [
    plan.vitaminD && { key: 'vitaminD' as const, label: 'ויטמין D', done: Boolean(today.vitaminD), clock: vitDClock },
    plan.iron && { key: 'iron' as const, label: 'ברזל', done: Boolean(today.iron), clock: ironClock },
  ].filter(Boolean) as { key: 'vitaminD' | 'iron'; label: string; done: boolean; clock: string | null }[];
  const givenItems = items.filter(i => i.done);

  return (
    <div className={`${cardBase} border-brand-sand/50`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-brand-sage">
          <Pill size={18} className="shrink-0" />
          <h4 className="font-serif font-bold text-base text-brand-olive">תוספים להיום</h4>
        </div>
        <div className="flex items-center gap-2">
          {onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label="הגדרת תזכורת יומית לתוספים"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-brand-cream border border-brand-sand text-xs font-bold text-brand-sage hover:bg-brand-sand/40 transition-colors"
            >
              <Bell size={12} />
              <span>תזכורת</span>
            </button>
          )}
          <button type="button" onClick={onHide} className="text-xs font-bold text-brand-olive/70 underline">
            הסתרה
          </button>
        </div>
      </div>

      {givenItems.length > 0 && (
        <div className="text-xs font-bold text-brand-sage bg-brand-on-primary-container/75 border border-brand-sage/25 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
          <CheckCircle2 size={14} className="shrink-0" />
          <span className="leading-snug">
            סומן היום:{' '}
            {givenItems.map((i, idx) => (
              <React.Fragment key={i.key}>
                {idx > 0 && <span aria-hidden="true"> · </span>}
                <span dir="rtl" className="inline-block">
                  <bdi>{i.label}</bdi>
                  {i.clock && (
                    <>
                      {' '}
                      <span dir="ltr" className="inline-block">
                        ({i.clock})
                      </span>
                    </>
                  )}
                </span>
              </React.Fragment>
            ))}
          </span>
        </div>
      )}

      <div className={`grid ${items.length === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
        {items.map(item => (
          <button
            key={item.key}
            type="button"
            aria-pressed={item.done}
            onClick={() => onToggle(item.key)}
            className={`py-3 px-2 rounded-lg border font-bold text-sm flex items-center justify-center gap-1.5 transition-all ${
              item.done
                ? 'bg-brand-on-primary-container border-brand-sage/40 text-brand-sage'
                : 'bg-white border-brand-sand text-brand-olive/80'
            }`}
          >
            {item.done && <CheckCircle2 size={16} className="shrink-0" />}
            <bdi>{item.label}</bdi>
            {item.done && (
              <span className="text-xs font-extrabold opacity-85">
                {item.clock ? (
                  <>
                    · <span dir="ltr" className="inline-block">{item.clock}</span>
                  </>
                ) : (
                  '— ניתן'
                )}
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed">
        משרד הבריאות ממליץ על ויטמין D מלידה עד גיל שנה ועל ברזל מגיל 4 חודשים עד 18 חודשים. תנו את המינון שקיבלתם בטיפת
        חלב{profile.gestationalWeeks ? ' — לפגים יש לעיתים הנחיות אחרות' : ''}.
      </p>
    </div>
  );
};

/** Allergens already introduced that have not been offered for a week. */
export const AllergenUpkeepCard: React.FC<{
  items: AllergenUpkeepItem[];
  sex?: Profile['sex'];
  onLog: (food: FoodItem, reaction: Reaction) => void;
  onOpen: (food: FoodItem) => void;
}> = ({ items, sex, onLog, onOpen }) => {
  const due = items.filter(i => i.due).slice(0, 3);
  if (due.length === 0) return null;
  return (
    <div className={`${cardBase} border-brand-sand/50`}>
      <div className="flex items-center gap-2 text-brand-sage">
        <RotateCcw size={18} className="shrink-0" />
        <h4 className="font-serif font-bold text-base text-brand-olive">אלרגנים לחזרה</h4>
      </div>
      <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed">
        אחרי שאלרגן הוכנס לתפריט, חשוב להמשיך להציע אותו באופן קבוע, בלי הפסקות ארוכות.
      </p>
      {due.map(({ food, lastEaten, daysSince }) => (
        <div key={food.id} className="flex items-center justify-between gap-2 border-t border-brand-sand/50 pt-2">
          <button type="button" onClick={() => onOpen(food)} className="flex items-center gap-2 min-w-0 text-right">
            <span className="text-xl shrink-0">{food.icon}</span>
            <span className="flex flex-col min-w-0">
              <span className="text-sm font-bold text-brand-olive truncate">{food.name}</span>
              <span className="text-xs font-semibold text-brand-olive/70">
                {lastEaten && daysSince !== null
                  ? `לפני ${daysSince} ימים (${formatLocalDateHe(lastEaten)})`
                  : 'סומן שכבר בתפריט — הציעו השבוע'}
              </span>
            </span>
          </button>
          <div className="flex gap-1.5 shrink-0">
            {(['אהב/ה', 'סירב/ה'] as Reaction[]).map(r => (
              <button
                key={r}
                type="button"
                onClick={() => onLog(food, r)}
                className="px-2.5 py-2 rounded-lg border border-brand-sand bg-white text-xs font-bold text-brand-olive"
              >
                {r === 'אהב/ה' ? '😍' : '🙅'} {reactionLabel(r, sex)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
