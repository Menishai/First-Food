import React, { useState } from 'react';
import { Star, ChevronLeft, AlertTriangle, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { FoodItem } from '../types';

const statusStyles = {
  'נעול': {
    wrapper: 'bg-white border-brand-sand/60 shadow-soft hover:border-brand-sage/40',
    text: 'text-brand-olive/50',
    iconText: 'טרם נוסה',
    dot: 'bg-brand-sand',
  },
  'בתהליך': {
    wrapper: 'bg-white border-brand-sage/30 shadow-soft',
    text: 'text-brand-sage',
    iconText: 'בתהליך',
    dot: 'bg-brand-sage',
  },
  'הושלם': {
    wrapper: 'bg-white border-brand-sage/50 shadow-soft',
    text: 'text-brand-sage',
    iconText: 'הושלם',
    dot: 'bg-brand-sage',
  },
  'רגישות/תגובה': {
    wrapper: 'bg-red-50/50 border-red-300 shadow-soft',
    text: 'text-red-700',
    iconText: 'רגישות',
    dot: 'bg-red-600',
  },
};

interface FoodListItemProps {
  food: FoodItem;
  onClick: () => void;
}

export const FoodListItem: React.FC<FoodListItemProps> = ({ food, onClick }) => {
  const [imgError, setImgError] = useState(false);
  const style = statusStyles[food.status];
  const hasRefusal = food.attempts.some(a => a.reaction === 'סירב/ה');
  const requiredStars = hasRefusal ? 4 : 3;

  return (
    <motion.button
      type="button"
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.99 }}
      onClick={onClick}
      className={`relative overflow-hidden flex items-center p-3.5 rounded-xl border text-right w-full gap-3.5 transition-all ${style.wrapper} ${
        food.isAllergen && food.status === 'נעול' ? 'border-amber-300/80' : ''
      }`}
    >
      <div className="w-13 h-13 bg-brand-cream rounded-lg overflow-hidden flex items-center justify-center text-2xl shrink-0 border border-brand-sand/50">
        {food.image && !imgError ? (
          <img
            src={food.image}
            alt={food.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          food.icon
        )}
      </div>

      <div className="flex flex-col flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="font-serif font-bold text-base truncate text-brand-olive">
            {food.name}
          </span>
          <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
        </div>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className={`text-[10px] font-bold ${style.text}`}>
            {style.iconText}
          </span>
          <span className="text-[10px] text-brand-sand">•</span>
          <span className="text-[10px] text-brand-olive/50 font-bold truncate">
            {food.attempts.length > 0
              ? `${food.attempts.length} טעימות`
              : food.category}
          </span>
        </div>
      </div>

      <div className="flex flex-col items-end gap-1.5 shrink-0">
        <div className="flex gap-1">
          {food.recommendedPhase && (
            <span className="text-[9px] bg-brand-cream text-brand-sage px-2 py-0.5 rounded font-bold border border-brand-sand">
              שלב {food.recommendedPhase}
            </span>
          )}
          {food.isAllergen && (
            <span className="text-[9px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded font-bold border border-amber-300">
              אלרגן
            </span>
          )}
        </div>

        {food.status === 'בתהליך' && (
          <div className="flex gap-0.5" title={`${food.attempts.length} מתוך ${requiredStars} חשיפות`}>
            {Array.from({ length: requiredStars }).map((_, idx) => (
              <Star
                key={idx}
                size={10}
                className={
                  idx < food.attempts.length
                    ? 'fill-brand-sage text-brand-sage'
                    : 'text-brand-sand fill-brand-cream'
                }
              />
            ))}
          </div>
        )}

        {food.status === 'הושלם' && (
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-brand-on-primary-container text-brand-sage">
            <Check size={12} strokeWidth={3} />
          </span>
        )}

        {food.status === 'רגישות/תגובה' && (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-100 px-1.5 py-0.5 rounded border border-red-200">
            <AlertTriangle size={11} />
          </span>
        )}

        {food.status === 'נעול' && <ChevronLeft size={16} className="text-brand-olive/30" />}
      </div>
    </motion.button>
  );
};
