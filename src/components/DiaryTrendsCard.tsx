import React, { useMemo } from 'react';
import { useFoodContext } from '../context';
import { getLast7DaysStats, getLocalDateString } from '../utils/babyUtils';
import { babyNoun } from '../utils/gender';
import {
  formatHebrewDaysAgo,
  formatHebrewDaysCount,
  formatHebrewFoodsCount,
  getAllergenCoverage,
  getTryAgainSuggestions,
  getWeeklyIronStats,
  getWeeklyVarietyStats,
  NUTRITION_GROUPS,
  type AllergenCoverageStatus,
} from '../utils/trends';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { AlertTriangle, RefreshCw, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';

interface DiaryTrendsCardProps {
  onSelectFood: (id: string) => void;
}

const ALLERGEN_STATUS_STYLE: Record<
  AllergenCoverageStatus,
  { badge: string; text: string; card: string }
> = {
  reaction: {
    badge: 'bg-red-100 text-red-800 border-red-200',
    text: 'רגישות',
    card: 'bg-red-50/40 border-red-200',
  },
  due: {
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    text: 'להציע השבוע',
    card: 'bg-amber-50/40 border-amber-200',
  },
  maintained: {
    badge: 'bg-brand-on-primary-container text-brand-sage border-brand-sage/25',
    text: 'שמור בתפריט',
    card: 'bg-white border-brand-sand/60',
  },
  'in-progress': {
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    text: 'בתהליך',
    card: 'bg-white border-brand-sand/60',
  },
  untried: {
    badge: 'bg-brand-cream text-brand-olive/70 border-brand-sand',
    text: 'טרם נוסה',
    card: 'bg-brand-cream/25 border-brand-sand/50',
  },
};

export const DiaryTrendsCard: React.FC<DiaryTrendsCardProps> = ({ onSelectFood }) => {
  const { foods, activeProfile } = useFoodContext();
  const today = getLocalDateString();

  const allergenCoverage = useMemo(() => getAllergenCoverage(foods, today), [foods, today]);
  const variety = useMemo(() => getWeeklyVarietyStats(foods, today), [foods, today]);
  const ironStats = useMemo(() => getWeeklyIronStats(foods, today), [foods, today]);
  const tryAgain = useMemo(() => getTryAgainSuggestions(foods, today), [foods, today]);
  const chartData = useMemo(() => getLast7DaysStats(foods), [foods]);

  const hasActivity = foods.some(f => f.attempts.length > 0 || f.introducedPrior);
  if (!hasActivity) {
    return (
      <div className="bg-white rounded-xl p-8 border border-brand-sand/50 shadow-soft flex flex-col items-center text-center gap-2">
        <div className="w-12 h-12 rounded-xl bg-brand-cream border border-brand-sand/50 flex items-center justify-center text-brand-sage mb-1">
          <TrendingUp size={22} />
        </div>
        <h4 className="font-serif font-bold text-base text-brand-olive">עדיין אין נתוני מגמות</h4>
        <p className="text-sm text-brand-olive/75 max-w-xs leading-relaxed">
          ברגע שתתעדו את הטעימות הראשונות, תוכלו לראות כאן כיסוי אלרגנים, גיוון שבועי, מעקב ברזל ורעיונות לניסיון נוסף.
        </p>
      </div>
    );
  }

  const lovedFoods = foods.filter(f => f.attempts.some(a => a.reaction === 'אהב/ה'));
  const sensitiveFoods = foods.filter(f => f.status === 'רגישות/תגובה');
  const introducedAllergensCount = allergenCoverage.filter(
    a => a.status === 'maintained' || a.status === 'due'
  ).length;
  const dueAllergensCount = allergenCoverage.filter(a => a.status === 'due').length;

  return (
    <div className="flex flex-col gap-3.5">
      {/* 1. Weekly Dietary Variety + 7-Day Activity */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-brand-sand/50 shadow-soft flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-serif font-bold text-base text-brand-sage flex items-center gap-1.5">
            <Sparkles size={17} />
            גיוון שבועי (7 ימים אחרונים)
          </h4>
          <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-brand-cream text-brand-sage border border-brand-sand">
            {formatHebrewFoodsCount(variety.distinctFoodsCount)} · {variety.categoriesCovered.length}/{NUTRITION_GROUPS.length} קבוצות
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1.5" aria-label="קבוצות תזונה שנאכלו השבוע">
          {NUTRITION_GROUPS.map(group => {
            const covered = variety.categoriesCovered.includes(group);
            return (
              <div
                key={group}
                className={`py-2 px-1 rounded-lg border text-center text-xs font-bold transition-colors ${
                  covered
                    ? 'bg-brand-on-primary-container border-brand-sage/30 text-brand-sage'
                    : 'bg-brand-cream/35 border-brand-sand/50 text-brand-olive/65'
                }`}
              >
                <span className="block text-sm leading-none mb-1">{covered ? '✓' : '·'}</span>
                <span className="truncate block">{group}</span>
              </div>
            );
          })}
        </div>

        {variety.missingCategories.length > 0 && (
          <p className="text-xs font-semibold text-brand-olive/75 leading-relaxed">
            קבוצות שכדאי לשלב בימים הקרובים: <strong>{variety.missingCategories.join(', ')}</strong>.
          </p>
        )}

        {/* 7-day trend chart */}
        <div className="h-32 w-full bg-brand-cream/30 border border-brand-sand/50 rounded-lg p-2 shadow-soft" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 10, bottom: 0, left: -25 }}>
              <CartesianGrid strokeDasharray="5 5" vertical={false} stroke="#EBE6DD" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }} />
              <Tooltip
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #EFEEEB',
                  fontSize: '11px',
                  fontWeight: 'bold',
                  textAlign: 'right',
                  backgroundColor: '#FFFFFF',
                }}
              />
              <Line
                type="monotone"
                dataKey="מספר טעימות"
                stroke="#475B4C"
                strokeWidth={2}
                dot={{ r: 2.5, fill: '#fff', stroke: '#475B4C', strokeWidth: 1.5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2. Daily Iron-Rich Foods Tracker (Heme vs Non-Heme; excludes spinach) */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-brand-sand/50 shadow-soft flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="font-serif font-bold text-base text-brand-sage">
            🥩 מעקב ברזל יומי (7 ימים)
          </h4>
          <span className="text-xs font-extrabold text-brand-sage bg-brand-cream px-2.5 py-1 rounded-full border border-brand-sand">
            {ironStats.daysWithIron}/7 ימים עם מקור ברזל
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5" aria-label="מקורות ברזל לפי יום">
          {ironStats.days.map(day => {
            const hasHeme = day.hemeCount > 0;
            const hasNonHeme = day.nonHemeCount > 0;
            return (
              <div
                key={day.date}
                title={day.foods.length > 0 ? day.foods.map(f => f.name).join(', ') : 'לא תועד מקור ברזל'}
                className={`rounded-lg border py-2 px-1 flex flex-col items-center gap-1 ${
                  hasHeme
                    ? 'bg-emerald-50 border-emerald-300'
                    : hasNonHeme
                      ? 'bg-amber-50/70 border-amber-200'
                      : 'bg-brand-cream/30 border-brand-sand/50'
                }`}
              >
                <span className="text-xs font-bold text-brand-olive/80">{day.weekdayLabel}</span>
                <div className="flex items-center justify-center gap-0.5 min-h-[18px]">
                  {hasHeme && (
                    <span
                      className="w-2.5 h-2.5 rounded-full bg-brand-sage"
                      aria-label="ברזל מן החי"
                    />
                  )}
                  {hasNonHeme && (
                    <span
                      className="w-2.5 h-2.5 rounded-full bg-amber-500"
                      aria-label="ברזל צמחי"
                    />
                  )}
                  {!hasHeme && !hasNonHeme && (
                    <span className="text-xs font-bold text-brand-olive/40">—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-brand-olive/80">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-brand-sage inline-block" />
            מן החי ({formatHebrewDaysCount(ironStats.daysWithHeme)}): הודו אדום, בקר, כבד עוף, כבש
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
            צמחי ({formatHebrewDaysCount(ironStats.daysWithNonHeme)}): עדשים, חומוס, טחינה, כוסמת, טופו
          </span>
        </div>
        <p className="text-xs font-semibold text-brand-olive/70 leading-relaxed">
          טיפ ספיגה: ברזל מן החי נספג ביעילות גבוהה; לצד ברזל צמחי מומלץ לשלב ויטמין C (עגבנייה, קיווי, תות, תפוז). תרד אינו נספר כמקור ברזל עיקרי בגלל אוקסלטים המעכבים ספיגה.
        </p>
      </div>

      {/* 3. 12-Allergen Clinical Coverage Matrix */}
      <div className="bg-white rounded-xl p-4 sm:p-5 border border-brand-sand/50 shadow-soft flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4 className="font-serif font-bold text-base text-brand-sage flex items-center gap-1.5">
            <ShieldCheck size={17} />
            כיסוי 12 האלרגנים
          </h4>
          <span className="text-xs font-extrabold text-brand-sage bg-brand-cream px-2.5 py-1 rounded-full border border-brand-sand">
            {introducedAllergensCount}/12 בתפריט
            {dueAllergensCount > 0 ? ` · ${dueAllergensCount} לחזרה` : ''}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {allergenCoverage.map(item => {
            const style = ALLERGEN_STATUS_STYLE[item.status];
            return (
              <button
                key={item.id}
                type="button"
                disabled={!item.primaryFoodId}
                onClick={() => item.primaryFoodId && onSelectFood(item.primaryFoodId)}
                className={`p-2.5 rounded-lg border text-right flex flex-col gap-1 transition-all hover:border-brand-sage/50 ${style.card}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-brand-olive truncate">{item.shortName}</span>
                  <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${style.badge}`}>
                    {style.text}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-brand-olive/70 truncate">
                  {item.status === 'reaction'
                    ? 'תועדה תגובה — ייעוץ רופא'
                    : item.status === 'untried'
                      ? 'עוד לא נחשף'
                      : item.daysSince !== null
                        ? item.daysSince === 0
                          ? 'נאכל היום'
                          : formatHebrewDaysAgo(item.daysSince)
                        : 'סומן שכבר בתפריט'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. "Try Again" Refused Foods Card */}
      {tryAgain.length > 0 && (
        <div className="bg-white rounded-xl p-4 sm:p-5 border border-brand-sand/50 shadow-soft flex flex-col gap-3">
          <div className="flex items-center gap-2 text-brand-sage">
            <RefreshCw size={16} />
            <h4 className="font-serif font-bold text-base text-brand-olive">נסו שוב בדרך אחרת</h4>
          </div>
          <div className="flex flex-col gap-2">
            {tryAgain.map(item => (
              <div
                key={item.food.id}
                className="p-3 rounded-xl bg-brand-cream/35 border border-brand-sand/60 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg shrink-0">{item.food.icon}</span>
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-brand-olive truncate block">{item.food.name}</span>
                      <span className="text-xs font-semibold text-brand-olive/70">
                        {item.refusalCount === 1 ? 'סירוב אחד' : `${item.refusalCount} סירובים`} · {formatHebrewDaysAgo(item.daysSinceLast)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectFood(item.food.id)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-brand-sage text-white text-xs font-bold shadow-soft shrink-0"
                  >
                    לנסות שוב
                  </button>
                </div>
                <p className="text-xs font-semibold text-brand-olive/80 leading-relaxed">{item.suggestion}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Loved & Active Sensitivities */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white border border-brand-sand/50 rounded-xl p-4 shadow-soft flex flex-col gap-2">
          <span className="text-xs font-bold text-brand-sage">
            😍 המועדפים של {activeProfile?.name || babyNoun(activeProfile?.sex)}
          </span>
          <div className="flex flex-col gap-1.5">
            {lovedFoods.length > 0 ? (
              lovedFoods.slice(0, 5).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSelectFood(f.id)}
                  className="flex items-center gap-2.5 bg-brand-cream/30 px-3 py-2 rounded-lg border border-brand-sand/40 text-xs font-bold text-brand-olive hover:border-brand-sage/40 transition-colors text-right"
                >
                  {f.image ? (
                    <img src={f.image} alt={f.name} loading="lazy" className="w-6 h-6 rounded object-cover shrink-0" />
                  ) : (
                    <span className="text-base">{f.icon}</span>
                  )}
                  <span className="truncate">{f.name}</span>
                </button>
              ))
            ) : (
              <span className="text-xs text-brand-olive/70 italic font-medium">עדיין אין מאכלים אהובים...</span>
            )}
          </div>
        </div>

        <div className="bg-white border border-brand-sand/50 rounded-xl p-4 shadow-soft flex flex-col gap-2">
          <span className="text-xs font-bold text-red-800 flex items-center gap-1">
            <AlertTriangle size={14} /> רגישויות שדורשות ייעוץ רפואי
          </span>
          <div className="flex flex-col gap-1.5">
            {sensitiveFoods.length > 0 ? (
              sensitiveFoods.map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSelectFood(f.id)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border bg-red-50/40 text-xs font-bold border-red-200 text-red-900 hover:bg-red-50 transition-colors text-right"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-base">{f.icon}</span>
                    <span className="truncate">{f.name}</span>
                  </div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-red-100 text-red-800 border border-red-200 shrink-0">
                    רגישות
                  </span>
                </button>
              ))
            ) : (
              <span className="text-xs text-brand-olive/70 italic font-medium">לא תועדו תגובות אלרגיות</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
