import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Sparkles, Calendar, Baby, ShieldAlert } from 'lucide-react';
import { BabySexPicker } from './BabySexPicker';
import { HealthBackgroundFields } from './HealthBackgroundFields';
import type { AllergyRisk } from '../types';
import type { BabySex } from '../utils/gender';
import { MEDICAL_DISCLAIMER_TEXT, MEDICAL_DISCLAIMER_TITLE, recordDisclaimerAccepted } from '../data/legal';
import { getBabyAge, getCurrentMilestone, getFeedingBirthDate, getLocalDateString } from '../utils/babyUtils';

interface OnboardingModalProps {
  initialName?: string;
  onComplete: (
    name: string,
    birthDate?: string,
    sex?: BabySex,
    health?: { gestationalWeeks?: number; allergyRisk?: AllergyRisk }
  ) => void;
  onSkip: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  initialName = '',
  onComplete,
  onSkip,
}) => {
  const [name, setName] = useState(initialName === 'אריאל' || initialName === 'התינוק/ת' ? '' : initialName);
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<BabySex | undefined>(undefined);
  const [health, setHealth] = useState<{ gestationalWeeks?: number; allergyRisk?: AllergyRisk }>({});
  const [isHealthOpen, setIsHealthOpen] = useState(false);
  const [acceptedDisclaimer, setAcceptedDisclaimer] = useState(false);

  const today = getLocalDateString();
  const feedingBirthDate = getFeedingBirthDate(birthDate, health.gestationalWeeks);
  const previewAge = getBabyAge(birthDate, sex);
  const previewMilestone = getCurrentMilestone(feedingBirthDate);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedDisclaimer) return;
    recordDisclaimerAccepted();
    const finalName = name.trim() || 'הקטנטן/ה';
    onComplete(finalName, birthDate || undefined, sex, health);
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
        initial={{ scale: 0.95, opacity: 0, y: 14 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 10 }}
        className="bg-white w-full max-w-md rounded-2xl border border-brand-sand/60 shadow-2xl overflow-hidden text-right"
      >
        {/* Top Hero Banner */}
        <div className="bg-brand-sage text-white p-6 flex flex-col items-center text-center gap-2.5">
          <img
            src="/pwa-192x192.png"
            alt="טעימלי"
            className="w-16 h-16 rounded-2xl shadow-lg border-2 border-white/25"
          />
          <div>
            <h1 className="font-serif text-2xl font-bold tracking-tight">ברוכים הבאים לטעימלי!</h1>
            <p className="text-xs text-white/80 font-semibold mt-1">
              היומן האישי והבטוח למעקב טעימות ראשונות ואלרגנים
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed text-center">
            בואו נתאים את האפליקציה לתינוק/ת שלכם ב-10 שניות (כל הנתונים נשמרים מקומית במכשיר בלבד):
          </p>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="onboarding-name" className="text-xs font-bold text-brand-olive/70 flex items-center gap-1.5">
              <Baby size={14} className="text-brand-sage" />
              שם התינוק/ת
            </label>
            <input
              id="onboarding-name"
              type="text"
              autoFocus
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="למשל: אריאל, נועה, לביא..."
              className="p-3 bg-brand-cream/40 border border-brand-sand rounded-xl text-sm font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/20 focus:border-brand-sage"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-brand-olive/70">איך לפנות לתינוק/ת באפליקציה?</span>
            <BabySexPicker value={sex} onChange={setSex} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="onboarding-dob" className="text-xs font-bold text-brand-olive/70 flex items-center gap-1.5">
              <Calendar size={14} className="text-brand-sage" />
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
              <span className="text-xs text-brand-olive/75 font-semibold leading-relaxed">
                {previewMilestone.desc}
              </span>
            </div>
          )}

          <div className="border border-brand-sand rounded-xl">
            <button
              type="button"
              onClick={() => setIsHealthOpen(open => !open)}
              aria-expanded={isHealthOpen}
              className="w-full flex items-center justify-between p-3.5 text-right"
            >
              <span className="text-sm font-bold text-brand-olive">שאלות רפואיות קצרות (מומלץ)</span>
              <span className="text-xs font-bold text-brand-sage">{isHealthOpen ? 'סגירה' : 'פתיחה'}</span>
            </button>
            {isHealthOpen && (
              <div className="px-3.5 pb-3.5 flex flex-col gap-2">
                <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed">
                  התשובות נשמרות רק במכשיר, ומשנות את ההמלצות: חשיפה לאלרגנים בתיאום עם הרופא, וגיל מתוקן לפגים.
                </p>
                <HealthBackgroundFields
                  gestationalWeeks={health.gestationalWeeks}
                  allergyRisk={health.allergyRisk}
                  onChange={update => setHealth(prev => ({ ...prev, ...update }))}
                />
              </div>
            )}
          </div>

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

          <div className="flex flex-col gap-2 mt-2">
            <button
              type="submit"
              disabled={!acceptedDisclaimer}
              className="w-full py-3.5 bg-brand-sage text-white rounded-xl font-bold text-sm shadow-soft hover:bg-brand-sage/95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Sparkles size={16} />
              מתחילים במסע הטעימות
            </button>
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
        </form>
      </motion.div>
    </motion.div>
  );
};
