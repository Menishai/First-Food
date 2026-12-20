import React, { useState } from 'react';
import { Star, AlertTriangle, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { FoodItem } from '../types';
import { countEatenExposures, REQUIRED_EXPOSURES } from '../utils/security';

const statusStyles = {
  'נעול': {
    wrapper: 'bg-white border-brand-sand/70 shadow-soft hover:border-brand-sage/40',
    badge: 'bg-white/90 text-brand-olive/70 border-brand-sand',
    iconText: 'טרם נוסה',
    icon: null,
  },
  'בתהליך': {
    wrapper: 'bg-white border-brand-sage/40 shadow-soft',
    badge: 'bg-brand-cream/95 text-brand-sage border-brand-sage/25',
    iconText: 'בתהליך',
    icon: 'stars',
  },
  'הושלם': {
    wrapper: 'bg-white border-brand-sage border shadow-soft',
    badge: 'bg-brand-on-primary-container/95 text-brand-sage border-brand-sage/25',
    iconText: 'הושלם',
    icon: '✓',
  },
  'רגישות/תגובה': {
    wrapper: 'bg-red-50/40 border-red-300 border shadow-soft',
    badge: 'bg-red-100/95 text-red-700 border-red-200',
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
  const eatenExposures = countEatenExposures(food.attempts);
  const requiredStars = REQUIRED_EXPOSURES;

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`relative overflow-hidden flex flex-col items-start rounded-xl border text-right w-full h-full transition-all ${style.wrapper} ${
        food.isAllergen && food.status === 'נעול' ? 'border-amber-300/80' : ''
      }`}
    >
      {/* Compact Visual Photo Header */}
      <div className="relative w-full aspect-[16/10] bg-brand-cream overflow-hidden border-b border-brand-sand/40 shrink-0">
        {food.image && !imgError ? (
          <img
            src={food.image}
            alt={food.name}
            loading="lazy"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-4xl select-none bg-brand-cream">
            {food.icon}
          </div>
        )}

        {/* Top Status Pill */}
        {food.status !== 'נעול' && (
          <span
            className={`absolute top-1.5 right-1.5 text-xs font-bold px-1.5 py-0.5 rounded-md border backdrop-blur-sm shadow-soft flex items-center gap-0.5 ${style.badge}`}
          >
            {food.status === 'הושלם' && <Check size={9} strokeWidth={3} />}
            {food.status === 'רגישות/תגובה' && <AlertTriangle size={9} strokeWidth={2.5} />}
            <span>{style.iconText}</span>
          </span>
        )}

        {/* Allergen Tag */}
        {food.isAllergen && (
          <span className="absolute top-1.5 left-1.5 text-xs bg-amber-100/95 border border-amber-300 text-amber-900 px-1.5 py-0.5 rounded-md font-bold shadow-soft">
            אלרגן
          </span>
        )}
      </div>

      {/* Compact Card Body */}
      <div className="p-2.5 flex flex-col flex-1 w-full gap-1">
        <div className="flex items-center justify-between gap-1 w-full">
          <span className="font-serif font-bold text-sm leading-tight text-brand-olive truncate">
            {food.name}
          </span>
          {style.icon === 'stars' && (
            <span className="flex gap-0.5 shrink-0" title={`${eatenExposures} מתוך ${requiredStars} טעימות שנאכלו`}>
              {Array.from({ length: requiredStars }).map((_, idx) => (
                <Star
                  key={idx}
                  size={9}
                  className={
                    idx < eatenExposures
                      ? 'fill-brand-sage text-brand-sage'
                      : 'text-brand-sand fill-brand-cream'
                  }
                />
              ))}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-1 w-full mt-auto">
          <span className="text-xs text-brand-olive/70 font-bold truncate">
            {food.attempts.length > 0
              ? `${food.attempts.length} טעימות`
              : food.introducedPrior
                ? 'כבר בתפריט'
                : food.category}
          </span>
          {food.recommendedPhase && (
            <span className="text-xs bg-brand-cream border border-brand-sand text-brand-sage px-1.5 py-0.5 rounded font-bold shrink-0">
              שלב {food.recommendedPhase}
            </span>
          )}
        </div>
      </div>
    </motion.button>
  );
};
