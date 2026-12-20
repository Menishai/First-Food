import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles, Calendar, Baby, ShieldAlert, ChevronLeft, ChevronRight, Check, Sprout, UtensilsCrossed } from 'lucide-react';
import { BabySexPicker } from './BabySexPicker';
import { HealthBackgroundFields } from './HealthBackgroundFields';
import { initialFoods } from '../data';
import type { AllergyRisk } from '../types';
import { babyNoun, gendered, type BabySex } from '../utils/gender';
import { MEDICAL_DISCLAIMER_TEXT, MEDICAL_DISCLAIMER_TITLE, recordDisclaimerAccepted } from '../data/legal';
import {
  getBabyAge,
  getBabyAgeInMonths,
  getCurrentMilestone,
  getFeedingBirthDate,
  getLocalDateString,
} from '../utils/babyUtils';
import { useModalA11y } from '../hooks/useModalA11y';

interface OnboardingModalProps {
  initialName?: string;
  onComplete: (
    name: string,
    birthDate?: string,
    sex?: BabySex,
    health?: { gestationalWeeks?: number; earlyIronPrescribed?: boolean; allergyRisk?: AllergyRisk },
    alreadyEatenFoodIds?: string[]
  ) => void;
  onSkip: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  initialName = '',
  onComplete,
  onSkip,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(initialName === 'אריאל' || initialName === 'התינוק/ת' ? '' : initialName);
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<BabySex | undefined>(undefined);
  const [health, setHealth] = useState<{
    gestationalWeeks?: number;
    earlyIronPrescribed?: boolean;
    allergyRisk?: AllergyRisk;
  }>({});
  const [isHealthOpen, setIsHealthOpen] = useState(false);
  const [isAlreadyStartedOpen, setIsAlreadyStartedOpen] = useState<boolean | null>(null);
  const [alreadyEatenIds, setAlreadyEatenIds] = useState<string[]>([]);
  const [acceptedDisclaimer, setAcceptedDisclaimer] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  // Disclaimer acceptance is mandatory, so trap focus without Escape-dismissal.
  useModalA11y(dialogRef);

  const today = getLocalDateString();
  const feedingBirthDate = getFeedingBirthDate(birthDate, health.gestationalWeeks);
  const ageInMonths = getBabyAgeInMonths(feedingBirthDate);
  const previewAge = getBabyAge(birthDate, sex);
  const previewMilestone = getCurrentMilestone(feedingBirthDate);

  const isYoungerThan7m = ageInMonths !== null && ageInMonths < 7;
  const showAlreadyStartedExpanded =
    isAlreadyStartedOpen !== null ? isAlreadyStartedOpen : ageInMonths !== null && ageInMonths >= 6.5;

  const selectableFoods = useMemo(
    () => initialFoods.filter(f => !f.isAromaticOnly && (f.recommendedPhase ?? 1) <= 2),
    []
  );

  const toggleAlreadyEaten = (foodId: string) => {
    setAlreadyEatenIds(prev =>
      prev.includes(foodId) ? prev.filter(id => id !== foodId) : [...prev, foodId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      setStep(2);
      return;
    }
    if (!acceptedDisclaimer) return;
    recordDisclaimerAccepted();
    const finalName = name.trim() || babyNoun(sex);
    onComplete(finalName, birthDate || undefined, sex, health, alreadyEatenIds);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[220] flex items-center justify-center bg-brand-olive/45 backdrop-blur-sm p-4 overflow-y-auto"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="ברוכים הבאים לטעימלי"
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        initial={{ scale: 0.95, opacity: 0, y: 14 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 10 }}
        className="bg-white w-full max-w-md rounded-2xl border border-brand-sand/60 shadow-2xl overflow-hidden text-right max-h-[90dvh] flex flex-col outline-none"
      >
        {/* Top Hero Banner */}
        <div className="bg-brand-sage text-white px-6 py-5 flex flex-col items-center text-center gap-2 shrink-0">
          <img
            src="/pwa-192x192.png"
            alt="טעימלי"
            className="w-14 h-14 rounded-2xl shadow-lg border-2 border-white/25"
          />
          <div>
            <h1 className="font-serif text-2xl font-bold tracking-tight">ברוכים הבאים לטעימלי!</h1>
            <p className="text-xs text-white/85 font-semibold mt-0.5">
              היומן האישי והבטוח למעקב טעימות ראשונות ואלרגנים
            </p>
          </div>
          {/* Step indicator */}
          <div className="flex items-center gap-2 mt-1" aria-label={`שלב ${step} מתוך 2`}>
            <span className={`h-1.5 w-8 rounded-full transition-colors ${step === 1 ? 'bg-white' : 'bg-white/45'}`} />
            <span className={`h-1.5 w-8 rounded-full transition-colors ${step === 2 ? 'bg-white' : 'bg-white/45'}`} />
            <span className="text-xs font-bold text-white/90 mr-1">שלב {step} מתוך 2</span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4 overflow-y-auto flex-1">
          {step === 1 ? (
            <>
              <p className="text-sm text-brand-olive/80 font-semibold leading-relaxed text-center">
                נתאים את האפליקציה ל{babyNoun(sex)} שלכם בכמה שניות (המידע נשמר מקומית במכשיר):
              </p>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="onboarding-name" className="text-sm font-bold text-brand-olive flex items-center gap-1.5">
                  <Baby size={15} className="text-brand-sage" />
                  שם {babyNoun(sex)}
                </label>
                <input
                  id="onboarding-name"
                  type="text"
                  autoFocus
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="למשל: אריאל, נועה, לביא..."
                  className="p-3 bg-brand-cream/40 border border-brand-sand rounded-xl text-sm font-semibold text-brand-olive placeholder:text-brand-olive/60 outline-none focus:ring-2 focus:ring-brand-sage/20 focus:border-brand-sage"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-bold text-brand-olive">איך לפנות ל{babyNoun(sex)} באפליקציה?</span>
                <BabySexPicker value={sex} onChange={setSex} />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="onboarding-dob" className="text-sm font-bold text-brand-olive flex items-center gap-1.5">
                  <Calendar size={15} className="text-brand-sage" />
                  תאריך לידה (להתאמת שלבי הטעימות)
                </label>
                <input
                  id="onboarding-dob"
                  type="date"
                  max={today}
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="p-3 bg-brand-cream/40 border border-brand-sand rounded-xl text-sm font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/20 focus:border-brand-sage"
                />
              </div>

              {previewAge && previewMilestone && (
                <div className="bg-brand-cream/60 border border-brand-sand rounded-xl p-3 flex flex-col gap-1">
                  <span className="text-xs font-bold text-brand-sage">
                    ✨ {previewAge} • {previewMilestone.label}
                  </span>
                  <span className="text-xs text-brand-olive/80 font-semibold leading-relaxed">
                    {previewMilestone.desc}
                  </span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3.5 mt-1 bg-brand-sage text-white rounded-xl font-bold text-sm shadow-soft hover:bg-brand-sage/95 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                <span>המשך לשלב הבא</span>
                <ChevronLeft size={16} />
              </button>
            </>
          ) : (
            <>
              {/* Readiness signs for babies under 7 months */}
              {isYoungerThan7m && (
                <div className="bg-brand-cream/55 border border-brand-sand rounded-xl p-3.5 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 text-brand-sage">
                    <Sprout size={15} className="shrink-0" />
                    <span className="text-xs font-bold text-brand-olive">לפני שמתחילים — 3 סימני מוכנות</span>
                  </div>
                  <ul className="list-disc list-inside text-xs text-brand-olive/80 font-semibold space-y-1 leading-relaxed">
                    <li>
                      {gendered(sex, {
                        m: 'יושב עם תמיכה קלה ומחזיק ראש יציב',
                        f: 'יושבת עם תמיכה קלה ומחזיקה ראש יציב',
                        n: 'יושב/ת עם תמיכה קלה ומחזיק/ה ראש יציב',
                      })}
                    </li>
                    <li>
                      {gendered(sex, {
                        m: 'מגלה עניין באוכל ופותח פה מול כפית',
                        f: 'מגלה עניין באוכל ופותחת פה מול כפית',
                        n: 'מגלה עניין באוכל ופותח/ת פה מול כפית',
                      })}
                    </li>
                    <li>
                      {gendered(sex, {
                        m: 'אינו דוחף החוצה כל אוכל בלשון באופן אוטומטי',
                        f: 'אינה דוחפת החוצה כל אוכל בלשון באופן אוטומטי',
                        n: 'אינו/ה דוחף/ת החוצה כל אוכל בלשון באופן אוטומטי',
                      })}
                    </li>
                  </ul>
                </div>
              )}

              {/* "Already started solids?" quick multi-select */}
              <div className="border border-brand-sand rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsAlreadyStartedOpen(!showAlreadyStartedExpanded)}
                  aria-expanded={showAlreadyStartedExpanded}
                  className="w-full flex items-center justify-between p-3.5 text-right hover:bg-brand-cream/40 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <UtensilsCrossed size={15} className="text-brand-sage shrink-0" />
                    <span className="text-sm font-bold text-brand-olive">
                      כבר התחלנו טעימות?
                      {alreadyEatenIds.length > 0 && (
                        <span className="text-xs text-brand-sage mr-1.5">({alreadyEatenIds.length} נבחרו)</span>
                      )}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-brand-sage shrink-0">
                    {showAlreadyStartedExpanded ? 'סגירה' : 'בחירת מזונות'}
                  </span>
                </button>
                {showAlreadyStartedExpanded && (
                  <div className="px-3.5 pb-3.5 flex flex-col gap-2 border-t border-brand-sand/40 pt-2.5">
                    <p className="text-xs text-brand-olive/75 font-semibold leading-relaxed">
                      סמנו מזונות ש{name.trim() || babyNoun(sex)}{' '}
                      {gendered(sex, { m: 'כבר אוכל', f: 'כבר אוכלת', n: 'כבר אוכל/ת' })} באופן קבוע — הם יסומנו כ"כבר בתפריט" (תמיד אפשר לעדכן).
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-0.5">
                      {selectableFoods.map(food => {
                        const selected = alreadyEatenIds.includes(food.id);
                        return (
                          <button
                            key={food.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => toggleAlreadyEaten(food.id)}
                            className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg border text-right text-xs font-bold transition-all ${
                              selected
                                ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                                : 'bg-brand-cream/35 text-brand-olive border-brand-sand/70 hover:bg-brand-cream'
                            }`}
                          >
                            <span className="flex items-center gap-1.5 min-w-0 truncate">
                              <span className="shrink-0">{food.icon}</span>
                              <span className="truncate">{food.name}</span>
                            </span>
                            {selected && <Check size={13} className="shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Recommended medical background */}
              <div className="border border-brand-sand rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsHealthOpen(open => !open)}
                  aria-expanded={isHealthOpen}
                  className="w-full flex items-center justify-between p-3.5 text-right hover:bg-brand-cream/40 transition-colors"
                >
                  <span className="text-sm font-bold text-brand-olive">שאלות רפואיות קצרות (מומלץ)</span>
                  <span className="text-xs font-bold text-brand-sage">{isHealthOpen ? 'סגירה' : 'פתיחה'}</span>
                </button>
                {isHealthOpen && (
                  <div className="px-3.5 pb-3.5 flex flex-col gap-2 border-t border-brand-sand/40 pt-2.5">
                    <p className="text-xs text-brand-olive/75 font-semibold leading-relaxed">
                      התשובות נשמרות רק במכשיר, ומשנות את ההמלצות: חשיפה לאלרגנים בתיאום עם הרופא, וגיל מתוקן לפגים.
                    </p>
                    <HealthBackgroundFields
                      gestationalWeeks={health.gestationalWeeks}
                      earlyIronPrescribed={health.earlyIronPrescribed}
                      allergyRisk={health.allergyRisk}
                      onChange={update => setHealth(prev => ({ ...prev, ...update }))}
                    />
                  </div>
                )}
              </div>

              {/* Mandatory disclaimer */}
              <div className="bg-brand-cream/60 border border-brand-sand rounded-xl p-3.5 flex flex-col gap-2">
                <div className="flex items-center gap-2 text-brand-sage">
                  <ShieldAlert size={15} className="shrink-0" />
                  <span className="text-xs font-bold text-brand-olive">{MEDICAL_DISCLAIMER_TITLE}</span>
                </div>
                <p className="text-xs text-brand-olive/80 font-semibold leading-relaxed">{MEDICAL_DISCLAIMER_TEXT}</p>
                <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedDisclaimer}
                    onChange={(e) => setAcceptedDisclaimer(e.target.checked)}
                    className="mt-0.5 w-5 h-5 accent-[#475B4C] shrink-0"
                  />
                  <span className="text-xs font-bold text-brand-olive leading-relaxed">קראתי והבנתי</span>
                </label>
              </div>

              <div className="flex flex-col gap-2 mt-1">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="px-4 py-3.5 bg-brand-cream text-brand-olive border border-brand-sand rounded-xl font-bold text-sm hover:bg-brand-sand/40 transition-colors flex items-center gap-1 shrink-0"
                  >
                    <ChevronRight size={16} />
                    <span>חזרה</span>
                  </button>
                  <button
                    type="submit"
                    disabled={!acceptedDisclaimer}
                    className="flex-1 py-3.5 bg-brand-sage text-white rounded-xl font-bold text-sm shadow-soft hover:bg-brand-sage/95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Sparkles size={16} />
                    <span>מתחילים במסע הטעימות</span>
                  </button>
                </div>
                <button
                  type="button"
                  disabled={!acceptedDisclaimer}
                  onClick={() => {
                    if (!acceptedDisclaimer) return;
                    recordDisclaimerAccepted();
                    onSkip();
                  }}
                  className="w-full py-2 text-xs font-bold text-brand-olive/70 hover:text-brand-olive transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  דלג בינתיים (אפשר להגדיר בכל עת)
                </button>
              </div>
            </>
          )}
        </form>
      </motion.div>
    </motion.div>
  );
};
