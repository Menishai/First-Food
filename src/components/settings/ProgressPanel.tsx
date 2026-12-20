import React, { useState } from 'react';
import { Award, CheckCircle2, AlertCircle, ChevronDown, Lock } from 'lucide-react';
import { useFoodContext } from '../../context';
import { getProgressStats } from '../../utils/insights';
import { STAGES_CONFIG } from '../../data/stages';
import { gendered } from '../../utils/gender';
import { TexturesAndSkillsCard } from './TexturesAndSkillsCard';

export const ProgressPanel: React.FC = () => {
  const { foods, activeProfile } = useFoodContext();
  const [expandedStage, setExpandedStage] = useState<1 | 2 | 3 | null>(null);

  const sex = activeProfile?.sex;
  // Unified progress stats — matches HomeView 100%
  const progress = getProgressStats(foods);
  const completedFoods = foods.filter(f => f.status === 'הושלם');
  const avoidFoods = foods.filter(f => f.status === 'רגישות/תגובה');
  const progressPercentage = progress.completedPct;

  const badges = [
    {
      title: gendered(sex, { m: 'גיבור אלרגנים', f: 'גיבורת אלרגנים', n: 'גיבור/ת אלרגנים' }),
      desc: '3 אלרגנים',
      icon: '🛡️',
      current: foods.filter(f => f.isAllergen && f.status === 'הושלם').length,
      target: 3,
    },
    {
      title: gendered(sex, { m: 'אוהב ירקות', f: 'אוהבת ירקות', n: 'אוהב/ת ירקות' }),
      desc: '5 ירקות',
      icon: '🥬',
      current: foods.filter(f => f.category === 'ירקות' && f.status === 'הושלם').length,
      target: 5,
    },
    {
      title: gendered(sex, { m: 'חובב פירות', f: 'חובבת פירות', n: 'חובב/ת פירות' }),
      desc: '5 פירות',
      icon: '🍎',
      current: foods.filter(f => f.category === 'פירות' && f.status === 'הושלם').length,
      target: 5,
    },
    {
      title: 'חלבון חזק',
      desc: '3 חלבונים',
      icon: '🍗',
      current: foods.filter(f => f.category === 'חלבונים' && f.status === 'הושלם').length,
      target: 3,
    },
    {
      title: gendered(sex, { m: 'טועם מתמיד', f: 'טועמת מתמידה', n: 'טועם/ת מתמיד/ה' }),
      desc: '10 טעימות',
      icon: '🏆',
      // Only actual logged tastes count toward the tasting streak badge (not introducedPrior marks)
      current: foods.reduce((acc, f) => acc + f.attempts.length, 0),
      target: 10,
    },
    {
      title: 'חצי מהדרך',
      desc: '25 מזונות',
      icon: '🌟',
      current: completedFoods.length,
      target: 25,
    },
  ];
  const unlockedBadgesCount = badges.filter(b => b.current >= b.target).length;

  return (
    <div className="flex flex-col gap-3.5 duration-300">
      {/* Compact 3-Column Stats Strip — unified with HomeView */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white rounded-xl p-3 border border-brand-sand/50 shadow-soft flex flex-col justify-between text-right">
          <div className="flex items-center justify-between gap-1">
            <span className="text-xs font-bold text-brand-olive/75">הוכנסו</span>
            <span className="text-xs font-extrabold text-brand-sage">{progressPercentage}%</span>
          </div>
          <div className="mt-1">
            <span className="font-serif text-xl font-bold text-brand-olive leading-none">
              {progress.completed}
            </span>
            <span className="text-xs font-bold text-brand-olive/75 mr-0.5">/{progress.total}</span>
          </div>
          <div className="w-full h-1.5 bg-brand-sand/60 rounded-full overflow-hidden mt-1.5">
            <div
              className="h-full bg-brand-sage rounded-full transition-all"
              style={{ width: `${progressPercentage}%` }}
            />
          </div>
          <span className="text-xs font-semibold text-brand-olive/75 mt-1">{progress.tried} נוסו</span>
        </div>

        <div className="bg-white rounded-xl p-3 border border-brand-sand/50 shadow-soft flex flex-col justify-between text-right">
          <div className="flex items-center gap-1 text-brand-sage">
            <CheckCircle2 size={13} className="shrink-0" />
            <span className="text-xs font-bold text-brand-olive/75">בתהליך</span>
          </div>
          <span className="font-serif text-xl font-bold text-brand-olive leading-none mt-1">
            {progress.inProgress}
          </span>
          <span className="text-xs font-bold text-brand-olive/75 mt-1">1–2 טעימות</span>
        </div>

        <div
          className={`rounded-xl p-3 border shadow-soft flex flex-col justify-between text-right ${
            avoidFoods.length > 0 ? 'bg-red-50/50 border-red-200' : 'bg-white border-brand-sand/50'
          }`}
        >
          <div className="flex items-center gap-1 text-red-600">
            <AlertCircle size={13} className="shrink-0" />
            <span className="text-xs font-bold text-brand-olive/75">רגישויות</span>
          </div>
          <span
            className={`font-serif text-xl font-bold leading-none mt-1 ${
              avoidFoods.length > 0 ? 'text-red-700' : 'text-brand-olive'
            }`}
          >
            {avoidFoods.length}
          </span>
          <span className="text-xs font-bold text-brand-olive/75 mt-1">זוהתה תגובה</span>
        </div>
      </div>

      {/* Balanced 3x2 Milestone Badges Grid (no truncation or tiny sub-12px text at 360px!) */}
      <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 text-right">
        <div className="flex justify-between items-center">
          <h3 className="font-serif text-sm font-bold text-[#2D2D2D] flex items-center gap-1.5">
            <Award className="text-brand-sage" size={16} />
            הישגים ומדליות
          </h3>
          <span className="text-xs font-bold bg-brand-cream text-brand-sage border border-brand-sand/60 px-2 py-0.5 rounded-full">
            {unlockedBadgesCount}/{badges.length} הושגו
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {badges.map((badge, idx) => {
            const isUnlocked = badge.current >= badge.target;
            const pct = Math.min(Math.round((badge.current / badge.target) * 100), 100);
            return (
              <div
                key={idx}
                className={`p-3 border rounded-xl flex flex-col items-center text-center gap-1 relative overflow-hidden ${
                  isUnlocked
                    ? 'bg-brand-cream/45 border-brand-sage/35 text-brand-olive'
                    : 'bg-gray-50/75 border-gray-200/90 text-brand-olive/70'
                }`}
              >
                <span className={`text-xl leading-none ${isUnlocked ? '' : 'grayscale opacity-75'}`}>{badge.icon}</span>
                <span
                  className={`text-xs font-bold leading-snug ${
                    isUnlocked ? 'text-brand-sage' : 'text-brand-olive/80'
                  }`}
                >
                  {badge.title}
                </span>
                <span className="text-xs font-semibold text-brand-olive/75 leading-none">{badge.desc}</span>
                <div className="w-full mt-1">
                  <div className="w-full h-1.5 bg-brand-sand/60 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isUnlocked ? 'bg-brand-sage' : 'bg-brand-olive/35'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-brand-olive/75 mt-1 block">
                    {Math.min(badge.current, badge.target)}/{badge.target}
                  </span>
                </div>
                {!isUnlocked && (
                  <div className="absolute top-2 left-2 text-brand-olive/45" aria-hidden="true">
                    <Lock size={11} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Textures & Self-Feeding Skills Tracker */}
      <TexturesAndSkillsCard />

      {/* Collapsible Compact Stage Progress */}
      <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-2 text-right">
        <div className="flex items-center justify-between mb-1">
          <h3 className="font-serif text-sm font-bold text-[#2D2D2D]">התקדמות לפי שלבי חשיפה</h3>
          <span className="text-xs font-bold text-brand-olive/75">לחצו לפירוט</span>
        </div>

        {([1, 2, 3] as const).map((stageNum) => {
          const stage = STAGES_CONFIG[stageNum];
          const totalInStage = foods.filter(f => (f.recommendedPhase || 1) === stageNum).length;
          const completedInStage = completedFoods.filter(f => (f.recommendedPhase || 1) === stageNum);
          const stagePct = totalInStage > 0 ? Math.round((completedInStage.length / totalInStage) * 100) : 0;
          const isOpen = expandedStage === stageNum;

          return (
            <div
              key={stageNum}
              className="border border-brand-sand/50 rounded-xl overflow-hidden bg-brand-cream/20"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setExpandedStage(isOpen ? null : stageNum)}
                className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-right hover:bg-brand-cream/50 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded shrink-0 ${
                      completedInStage.length > 0
                        ? 'bg-brand-sage text-white'
                        : 'bg-brand-sand/60 text-brand-olive/80'
                    }`}
                  >
                    {stage.label}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-brand-olive truncate">{stage.title}</div>
                    <div className="text-xs font-semibold text-brand-olive/75">{stage.ageBadge}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex flex-col items-end gap-0.5">
                    <span className="text-xs font-extrabold text-brand-sage">
                      {completedInStage.length}/{totalInStage}
                    </span>
                    <div className="w-12 h-1.5 bg-brand-sand/70 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand-sage rounded-full"
                        style={{ width: `${stagePct}%` }}
                      />
                    </div>
                  </div>
                  <ChevronDown
                    size={15}
                    className={`text-brand-sage transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </div>
              </button>

              {isOpen && (
                <div className="px-3 pb-3 pt-2 bg-white border-t border-brand-sand/40 flex flex-col gap-2">
                  <p className="text-xs text-brand-olive/80 font-semibold leading-relaxed">
                    {stage.description}
                  </p>
                  {completedInStage.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {completedInStage.map(f => (
                        <span
                          key={f.id}
                          className="text-xs bg-brand-cream border border-brand-sand/60 text-brand-sage px-2 py-0.5 rounded font-bold flex items-center gap-1"
                        >
                          <span>{f.icon}</span>
                          <span>{f.name}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-brand-olive/75 font-bold">
                      טרם הושלמו מזונות משלב זה
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
