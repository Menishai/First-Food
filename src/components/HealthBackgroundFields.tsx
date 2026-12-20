import React from 'react';
import type { AllergyRisk } from '../types';
import { PRETERM_BEFORE_WEEKS } from '../utils/babyUtils';

interface HealthBackgroundFieldsProps {
  gestationalWeeks?: number;
  earlyIronPrescribed?: boolean;
  allergyRisk?: AllergyRisk;
  onChange: (update: {
    gestationalWeeks?: number;
    earlyIronPrescribed?: boolean;
    allergyRisk?: AllergyRisk;
  }) => void;
}

const RISK_OPTIONS: { key: keyof AllergyRisk; label: string }[] = [
  { key: 'eczema', label: 'אקזמה (אטופיק דרמטיטיס) בינונית או קשה' },
  { key: 'foodAllergy', label: 'אלרגיה ידועה למזון' },
  { key: 'familyHistory', label: 'אלרגיה למזון, אסתמה או אקזמה אצל הורה, אח או אחות' },
];

/** Optional questions that change the guidance: allergy risk and prematurity. */
export const HealthBackgroundFields: React.FC<HealthBackgroundFieldsProps> = ({
  gestationalWeeks,
  earlyIronPrescribed,
  allergyRisk,
  onChange,
}) => {
  const bornEarly = gestationalWeeks !== undefined && gestationalWeeks < PRETERM_BEFORE_WEEKS;

  const toggleRisk = (key: keyof AllergyRisk, checked: boolean) => {
    const next: AllergyRisk = { ...allergyRisk, [key]: checked || undefined };
    const hasAny = Object.values(next).some(Boolean);
    onChange({ allergyRisk: hasAny ? next : undefined });
  };

  return (
    <div className="flex flex-col gap-2.5">
      {RISK_OPTIONS.map(option => (
        <label key={option.key} className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(allergyRisk?.[option.key])}
            onChange={e => toggleRisk(option.key, e.target.checked)}
            className="mt-0.5 w-5 h-5 accent-[#475B4C] shrink-0"
          />
          <span className="text-sm font-semibold text-brand-olive leading-snug">{option.label}</span>
        </label>
      ))}

      <label className="flex items-start gap-2.5 cursor-pointer">
        <input
          type="checkbox"
          checked={bornEarly}
          onChange={e =>
            onChange(
              e.target.checked
                ? { gestationalWeeks: 34 }
                : { gestationalWeeks: undefined, earlyIronPrescribed: undefined }
            )
          }
          className="mt-0.5 w-5 h-5 accent-[#475B4C] shrink-0"
        />
        <span className="text-sm font-semibold text-brand-olive leading-snug">נולד/ה לפני שבוע 37 (פג/ה)</span>
      </label>

      {bornEarly && (
        <div className="flex flex-col gap-2 pr-7">
          <div className="flex items-center gap-2 flex-wrap">
            <label htmlFor="gestational-weeks" className="text-xs font-bold text-brand-olive/70">
              נולד/ה בשבוע
            </label>
            <select
              id="gestational-weeks"
              value={gestationalWeeks}
              onChange={e => onChange({ gestationalWeeks: Number(e.target.value) })}
              className="p-2 bg-brand-cream/40 border border-brand-sand rounded-lg font-semibold text-brand-olive"
            >
              {Array.from({ length: PRETERM_BEFORE_WEEKS - 23 }, (_, i) => 23 + i).map(week => (
                <option key={week} value={week}>
                  {week}
                </option>
              ))}
            </select>
            <span className="text-xs font-semibold text-brand-olive/70">— שלבי הטעימות יחושבו לפי הגיל המתוקן</span>
          </div>

          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(earlyIronPrescribed)}
              onChange={e => onChange({ earlyIronPrescribed: e.target.checked || undefined })}
              className="mt-0.5 w-4 h-4 accent-[#475B4C] shrink-0"
            />
            <span className="text-xs font-bold text-brand-olive/85 leading-snug">
              ברזל לפי הנחיית הרופא לפני גיל 4 חודשים (מסונכרן לשני ההורים)
            </span>
          </label>
        </div>
      )}
    </div>
  );
};

/** Any parent-reported risk factor means allergen introduction should be planned with the doctor. */
export const hasAllergyRisk = (risk?: AllergyRisk): boolean =>
  Boolean(risk?.eczema || risk?.foodAllergy || risk?.familyHistory);
