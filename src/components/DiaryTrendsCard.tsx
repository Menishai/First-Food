import React from 'react';
import { useFoodContext } from '../context';
import { getLast7DaysStats } from '../utils/babyUtils';
import { babyNoun } from '../utils/gender';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp } from 'lucide-react';

interface DiaryTrendsCardProps {
  onSelectFood: (id: string) => void;
}

export const DiaryTrendsCard: React.FC<DiaryTrendsCardProps> = ({ onSelectFood }) => {
  const { foods, activeProfile } = useFoodContext();

  const hasAttempts = foods.some(f => f.attempts.length > 0);
  if (!hasAttempts) {
    return (
      <div className="bg-white rounded-xl p-8 border border-brand-sand/50 shadow-soft flex flex-col items-center text-center gap-2">
        <div className="w-12 h-12 rounded-xl bg-brand-cream border border-brand-sand/50 flex items-center justify-center text-brand-sage mb-1">
          <TrendingUp size={22} />
        </div>
        <h4 className="font-serif font-bold text-base text-brand-olive">עדיין אין נתוני מגמות</h4>
        <p className="text-xs text-brand-olive/70 max-w-xs leading-relaxed">
          ברגע שתתעדו את הטעימות הראשונות, תוכלו לראות כאן גרף שבועי, מאכלים אהובים ומעקב רגישויות.
        </p>
      </div>
    );
  }

  const lovedFoods = foods.filter(f => f.attempts.some(a => a.reaction === 'אהב/ה'));
  const activeSensitivitiesOrRefusals = foods.filter(f => {
    if (f.status === 'רגישות/תגובה') return true;
    if (f.status === 'הושלם') return false;
    return f.attempts[0]?.reaction === 'סירב/ה';
  });

  return (
    <div className="bg-white rounded-xl p-5 border border-brand-sand/50 shadow-soft flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h4 className="font-serif font-bold text-base text-brand-sage flex items-center gap-1.5">
          <TrendingUp className="text-brand-primary-container" size={17} />
          מגמות וסיכום 7 ימים
        </h4>
        <span className="text-xs font-bold text-brand-olive/70">פעילות אחרונה</span>
      </div>

      {/* 7-day chart */}
      <div className="h-36 w-full bg-brand-cream/30 border border-brand-sand/50 rounded-lg p-2 shadow-soft" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={getLast7DaysStats(foods)} margin={{ top: 10, right: 10, bottom: 0, left: -25 }}>
            <CartesianGrid strokeDasharray="5 5" vertical={false} stroke="#EBE6DD" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 500 }} />
            <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 500 }} />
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

      {/* Loved vs Active Sensitivities */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-brand-cream/25 border border-brand-sand/60 rounded-lg p-3.5 flex flex-col gap-2">
          <span className="text-xs font-bold text-brand-sage">
            😍 המועדפים של {activeProfile?.name || babyNoun(activeProfile?.sex)}
          </span>
          <div className="flex flex-col gap-1.5">
            {lovedFoods.length > 0 ? (
              lovedFoods.slice(0, 4).map(f => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSelectFood(f.id)}
                  className="flex items-center gap-2.5 bg-white px-3 py-1.5 rounded-lg border border-brand-sand/40 text-xs font-bold text-brand-olive shadow-soft hover:border-brand-sage/40 transition-colors text-right"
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

        <div className="bg-brand-cream/25 border border-brand-sand/60 rounded-lg p-3.5 flex flex-col gap-2">
          <span className="text-xs font-bold text-brand-olive/75">⚠️ רגישויות וסירובים פעילים</span>
          <div className="flex flex-col gap-1.5">
            {activeSensitivitiesOrRefusals.length > 0 ? (
              activeSensitivitiesOrRefusals.slice(0, 4).map(f => {
                const hasAllergy = f.status === 'רגישות/תגובה';
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectFood(f.id)}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg border bg-white text-xs font-bold shadow-soft border-brand-sand/40 text-brand-olive hover:border-brand-sage/40 transition-colors text-right"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {f.image ? (
                        <img src={f.image} alt={f.name} loading="lazy" className="w-6 h-6 rounded object-cover shrink-0" />
                      ) : (
                        <span className="text-base">{f.icon}</span>
                      )}
                      <span className="truncate">{f.name}</span>
                    </div>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded shrink-0 ${
                        hasAllergy
                          ? 'bg-red-100 text-red-700 border border-red-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {hasAllergy ? 'רגישות' : 'סירוב אחרון'}
                    </span>
                  </button>
                );
              })
            ) : (
              <span className="text-xs text-brand-olive/70 italic font-medium">לא נרשמו רגישויות או סירובים פעילים</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
