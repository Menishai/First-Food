import React from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, Pill, RotateCcw, Ruler, ShieldAlert, Sprout } from 'lucide-react';
import type { FoodItem, Profile, Reaction } from '../types';
import { formatLocalDateHe, getLocalDateString } from '../utils/babyUtils';
import { babyNoun, gendered, reactionLabel } from '../utils/gender';
import { AllergenUpkeepItem, getSupplementPlan } from '../utils/insights';
import { formatGrowthValue, formatPercentile, GROWTH_KINDS, GROWTH_LABELS, growthSignals, latestByKind } from '../growth/growth';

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
export const AllergyRiskCard: React.FC = () => (
  <div className={`${cardBase} border-amber-300 bg-amber-50/60`}>
    <div className="flex items-center gap-2 text-amber-800">
      <ShieldAlert size={18} className="shrink-0" />
      <h4 className="font-serif font-bold text-base text-amber-950">לתכנן את האלרגנים עם הרופא</h4>
    </div>
    <p className="text-sm text-amber-950/90 font-semibold leading-relaxed">
      בגלל הרקע הרפואי שציינתם, משרד הבריאות ממליץ לתכנן את החשיפה למזונות אלרגניים עם רופא הילדים ותזונאית — רצוי לפני
      גיל 6 חודשים. חשוב לא לדחות את החשיפה, אלא לעשות אותה לפי תוכנית.
    </p>
  </div>
);

/** Daily vitamin D / iron check-off, by chronological age. */
export const SupplementsCard: React.FC<{
  profile: Profile;
  onToggle: (key: 'vitaminD' | 'iron') => void;
  onHide: () => void;
}> = ({ profile, onToggle, onHide }) => {
  const plan = getSupplementPlan(profile.birthDate);
  if (!plan) return null;
  const today = profile.supplementLog?.[getLocalDateString()] ?? {};
  const items = [
    plan.vitaminD && { key: 'vitaminD' as const, label: 'ויטמין D', done: Boolean(today.vitaminD) },
    plan.iron && { key: 'iron' as const, label: 'ברזל', done: Boolean(today.iron) },
  ].filter(Boolean) as { key: 'vitaminD' | 'iron'; label: string; done: boolean }[];

  return (
    <div className={`${cardBase} border-brand-sand/50`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-brand-sage">
          <Pill size={18} className="shrink-0" />
          <h4 className="font-serif font-bold text-base text-brand-olive">תוספים להיום</h4>
        </div>
        <button type="button" onClick={onHide} className="text-xs font-bold text-brand-olive/70 underline">
          הסתרה
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {items.map(item => (
          <button
            key={item.key}
            type="button"
            aria-pressed={item.done}
            onClick={() => onToggle(item.key)}
            className={`py-3 rounded-lg border font-bold text-sm flex items-center justify-center gap-2 transition-all ${
              item.done
                ? 'bg-brand-on-primary-container border-brand-sage/40 text-brand-sage'
                : 'bg-white border-brand-sand text-brand-olive/80'
            }`}
          >
            {item.done && <CheckCircle2 size={16} />}
            {item.label}
            {item.done ? ' — ניתן' : ''}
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
                לפני {daysSince} ימים ({formatLocalDateHe(lastEaten)})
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

/** Latest weight, length and head size with WHO percentiles; opens the growth screen. */
export const GrowthCard: React.FC<{ profile: Profile; onOpen: () => void }> = ({ profile, onOpen }) => {
  const latest = latestByKind(profile);
  const hasData = Object.keys(latest).length > 0;
  const needsAttention = growthSignals(profile).length > 0;
  return (
    <button type="button" onClick={onOpen} className={`${cardBase} border-brand-sand/50 w-full`}>
      <div className="flex items-center justify-between gap-2 w-full">
        <div className="flex items-center gap-2 text-brand-sage">
          <Ruler size={18} className="shrink-0" />
          <h4 className="font-serif font-bold text-base text-brand-olive">גדילה</h4>
          {needsAttention && (
            <span className="flex items-center gap-1 text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
              <AlertTriangle size={11} /> כדאי לבדוק
            </span>
          )}
        </div>
        <span className="flex items-center text-xs font-bold text-brand-sage">
          {hasData ? 'גרף ומדידות' : 'הוספת מדידה'}
          <ChevronLeft size={14} />
        </span>
      </div>
      {hasData ? (
        <div className="grid grid-cols-3 gap-2 w-full">
          {GROWTH_KINDS.map(kind => {
            const item = latest[kind];
            return (
              <div key={kind} className="flex flex-col">
                <span className="text-xs font-bold text-brand-olive/65">{GROWTH_LABELS[kind].name}</span>
                <span className="text-sm font-bold text-brand-olive">{item ? formatGrowthValue(kind, item.value) : '—'}</span>
                {item?.point && (
                  <span className="text-xs font-semibold text-brand-sage">אחוזון {formatPercentile(item.point.percentile)}</span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed">
          רשמו משקל, אורך והיקף ראש מטיפת חלב ותראו את האחוזונים לפי עקומות ארגון הבריאות העולמי.
        </p>
      )}
    </button>
  );
};
