import React, { useState } from 'react';
import { Star, AlertTriangle, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { FoodItem } from '../types';

const statusStyles = {
  'נעול': {
    wrapper: 'bg-white border-brand-sand/70 shadow-soft hover:border-brand-sage/40',
    badge: 'bg-brand-cream text-brand-olive/60 border-brand-sand',
    iconText: 'טרם נוסה',
    icon: null,
  },
  'בתהליך': {
    wrapper: 'bg-white border-brand-sage/35 shadow-soft',
    badge: 'bg-brand-cream text-brand-sage border-brand-sage/20',
    iconText: 'בתהליך',
    icon: 'stars',
  },
  'הושלם': {
    wrapper: 'bg-white border-brand-sage border shadow-soft',
    badge: 'bg-brand-on-primary-container text-brand-sage border-brand-sage/20',
    iconText: 'הושלם',
    icon: '✓',
  },
  'רגישות/תגובה': {
    wrapper: 'bg-red-50/40 border-red-300 border shadow-soft',
    badge: 'bg-red-100 text-red-700 border-red-200',
    iconText: 'רגישות',
    icon: '⚠️',
  },
};

interface FoodCardProps {
  food: FoodItem;
  onClick: () => void;
}

export const FoodCard: React.FC<FoodCardProps> = ({ food, onClick }) => {
  const [imgError, setImgError] = useState(false);
  const style = statusStyles[food.status];
  const hasRefusal = food.attempts.some(a => a.reaction === 'סירב/ה');
  const requiredStars = hasRefusal ? 4 : 3;

  return (
    <motion.button
      type="button"
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`relative overflow-hidden flex flex-col items-start rounded-xl border text-right w-full h-full transition-all ${style.wrapper} ${
        food.isAllergen && food.status === 'נעול' ? 'border-amber-300/80' : ''
      }`}
    >
      {/* Visual Photo Header */}
      <div className="relative w-full aspect-[4/3] bg-brand-cream overflow-hidden border-b border-brand-sand/40 shrink-0">
        {food.image && !imgError ? (
          <img
            src={food.image}
            alt={food.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-5xl select-none bg-brand-cream">
            {food.icon}
          </div>
        )}

        {/* Top Status Overlay Pill */}
        <div className="absolute top-2 right-2 flex items-center gap-1">
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border backdrop-blur-sm shadow-soft flex items-center gap-1 ${style.badge}`}
          >
            {food.status === 'הושלם' && <Check size={10} strokeWidth={3} />}
            {food.status === 'רגישות/תגובה' && <AlertTriangle size={10} strokeWidth={2.5} />}
            <span>{style.iconText}</span>
          </span>
        </div>

        {/* Allergen Tag */}
        {food.isAllergen && (
          <span className="absolute top-2 left-2 text-[9px] bg-amber-100/95 border border-amber-300 text-amber-900 px-1.5 py-0.5 rounded-md font-bold shadow-soft">
            אלרגן
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="p-3.5 flex flex-col flex-1 w-full gap-1.5">
        <div className="flex items-start justify-between gap-2 w-full">
          <span className="font-serif font-bold text-base leading-tight text-brand-olive truncate">
            {food.name}
          </span>
          {style.icon === 'stars' && (
            <span className="flex gap-0.5 shrink-0 mt-1" title={`${food.attempts.length} מתוך ${requiredStars} חשיפות`}>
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
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 w-full mt-auto pt-1">
          <span className="text-[10px] text-brand-olive/50 font-bold truncate">
            {food.attempts.length > 0 ? `${food.attempts.length} טעימות` : food.category}
          </span>
          {food.recommendedPhase && (
            <span className="text-[9px] bg-brand-cream border border-brand-sand text-brand-sage px-2 py-0.5 rounded-md font-bold shrink-0">
              שלב {food.recommendedPhase}
            </span>
          )}
        </div>
      </div>
    </motion.button>
  );
};
