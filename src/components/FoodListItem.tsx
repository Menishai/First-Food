import React, { useState } from 'react';
import { Star, AlertTriangle, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { FoodItem } from '../types';
import { countEatenExposures, REQUIRED_EXPOSURES } from '../utils/security';

const statusStyles = {
  'נעול': {
    wrapper: 'bg-white border-brand-sand/60 shadow-soft hover:border-brand-sage/40',
    dot: 'bg-brand-sand',
  },
  'בתהליך': {
    wrapper: 'bg-white border-brand-sage/35 shadow-soft',
    dot: 'bg-brand-sage',
  },
  'הושלם': {
    wrapper: 'bg-white border-brand-sage/60 shadow-soft',
    dot: 'bg-brand-sage',
  },
  'רגישות/תגובה': {
    wrapper: 'bg-red-50/50 border-red-300 shadow-soft',
    dot: 'bg-red-600',
  },
};

interface FoodListItemProps {
  food: FoodItem;
  onClick: () => void;
}

/** Ultra-compact tile designed for 2-column dense food list view */
export const FoodListItem: React.FC<FoodListItemProps> = ({ food, onClick }) => {
  const [imgError, setImgError] = useState(false);
  const style = statusStyles[food.status];
  const eatenExposures = countEatenExposures(food.attempts);
  const requiredStars = REQUIRED_EXPOSURES;

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`relative overflow-hidden flex items-center p-2 rounded-xl border text-right w-full gap-2.5 transition-all ${style.wrapper} ${
        food.isAllergen && food.status === 'נעול' ? 'border-amber-300/80' : ''
      }`}
    >
      <div className="w-10 h-10 bg-brand-cream rounded-lg overflow-hidden flex items-center justify-center text-xl shrink-0 border border-brand-sand/50">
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
        <div className="flex items-center gap-1">
          <span className="font-serif font-bold text-xs truncate text-brand-olive">
            {food.name}
          </span>
          {food.status === 'הושלם' && (
            <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-brand-on-primary-container text-brand-sage shrink-0">
              <Check size={9} strokeWidth={3} />
            </span>
          )}
          {food.status === 'רגישות/תגובה' && (
            <AlertTriangle size={11} className="text-red-600 shrink-0" />
          )}
        </div>

        <div className="flex items-center gap-1 mt-0.5">
          {food.status === 'בתהליך' ? (
            <div className="flex gap-0.5">
              {Array.from({ length: requiredStars }).map((_, idx) => (
                <Star
                  key={idx}
                  size={8}
                  className={
                    idx < eatenExposures
                      ? 'fill-brand-sage text-brand-sage'
                      : 'text-brand-sand fill-brand-cream'
                  }
                />
              ))}
            </div>
          ) : (
            <span className="text-[9px] font-bold text-brand-olive/50 truncate">
              שלב {food.recommendedPhase || 1}
              {food.isAllergen ? ' • אלרגן' : ''}
            </span>
          )}
        </div>
      </div>
    </motion.button>
  );
};
