import React from 'react';
import { ChevronLeft, Crown } from 'lucide-react';
import { usePremium } from '../premium/PremiumProvider';

/** Compact Premium status / upgrade row at the top of Settings. */
export const PremiumCard: React.FC = () => {
  const premium = usePremium();
  return (
    <button
      type="button"
      onClick={() => premium.openPaywall('settings')}
      className="w-full bg-white rounded-xl px-4 py-3 border border-brand-sand/50 shadow-soft flex items-center justify-between gap-3 text-right"
    >
      <span className="flex items-center gap-2.5 min-w-0">
        <span className="w-9 h-9 rounded-full bg-brand-sage text-white flex items-center justify-center shrink-0">
          <Crown size={17} />
        </span>
        <span className="flex flex-col min-w-0">
          <span className="text-sm font-bold text-brand-olive">
            {premium.isPremium ? 'Premium פעיל' : 'טעימלי Premium'}
          </span>
          <span className="text-xs font-semibold text-brand-olive/70 truncate">
            {premium.isPremium
              ? premium.source === 'family'
                ? 'דרך המשפחה המשותפת'
                : premium.inTrial
                  ? 'בתקופת ניסיון'
                  : 'תודה שאתם איתנו 💚'
              : 'דו"ח מפורט, כמה ילדים, תמונות ומאכלים משלכם'}
          </span>
        </span>
      </span>
      <ChevronLeft size={18} className="text-brand-olive/60 shrink-0" />
    </button>
  );
};
