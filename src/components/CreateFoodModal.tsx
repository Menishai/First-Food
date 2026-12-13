import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { X, Plus, AlertCircle, Sparkles } from 'lucide-react';
import { Category } from '../types';
import { useFoodContext } from '../context';
import { usePremium } from '../premium/PremiumProvider';
import { STAGES_CONFIG, StageNumber } from '../data/stages';
import { useToast } from './ToastProvider';

interface CreateFoodModalProps {
  onClose: () => void;
}

const CATEGORIES: { id: Category; icon: string; label: string }[] = [
  { id: 'ירקות', icon: '🥦', label: 'ירקות' },
  { id: 'פירות', icon: '🍎', label: 'פירות' },
  { id: 'חלבונים', icon: '🍗', label: 'חלבונים' },
  { id: 'דגנים', icon: '🌾', label: 'דגנים' },
  { id: 'אלרגנים', icon: '🥜', label: 'אלרגנים' },
  { id: 'תיבול', icon: '🌿', label: 'תיבול' },
];

// 100% baby-appropriate emojis (removed raw sushi & French fries!)
const QUICK_EMOJIS = ['🥑', '🍐', '🍌', '🍠', '🥕', '🍅', '🥒', '🫐', '🍓', '🥭', '🍑', '🌽', '🥦', '🍗', '🥚', '🧀'];

export const CreateFoodModal: React.FC<CreateFoodModalProps> = ({ onClose }) => {
  const { foods, addCustomFood } = useFoodContext();
  const { showToast } = useToast();
  const premium = usePremium();

  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('ירקות');
  const [icon, setIcon] = useState('🥑');
  const [recommendedPhase, setRecommendedPhase] = useState<StageNumber>(1);
  const [isAllergen, setIsAllergen] = useState(false);
  const [servingSuggestion, setServingSuggestion] = useState('');

  useEffect(() => {
    if (category === 'אלרגנים') {
      setIsAllergen(true);
    }
  }, [category]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    // Custom foods are Premium (the entry points check too; this covers a direct link).
    if (!premium.requirePremium('customFood')) return;

    const alreadyExists = foods.some(f => f.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (alreadyExists) {
      showToast(`המאכל "${trimmed}" כבר קיים בספרייה!`, { type: 'warning' });
      return;
    }

    addCustomFood(trimmed, category, icon, {
      isAllergen: isAllergen || category === 'אלרגנים',
      recommendedPhase,
      servingSuggestion: servingSuggestion.trim() || undefined,
    });
    showToast(`המאכל "${trimmed}" נוסף לספרייה!`, { type: 'success' });
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-brand-olive/30 backdrop-blur-sm overflow-x-hidden overflow-y-auto"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="הוספת מאכל חדש"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ scale: 0.98, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.98, opacity: 0, y: 5 }}
        className="bg-white w-full max-w-md rounded-xl shadow-xl flex flex-col max-h-[90dvh] relative z-10 overflow-hidden border border-brand-sand/50 m-4 touch-pan-y"
      >
        <div className="px-5 py-3.5 flex justify-between items-center bg-white border-b border-brand-sand/40 relative select-none">
          <div className="flex items-center gap-3">
            <div className="bg-brand-cream text-brand-sage p-2 rounded-lg border border-brand-sand/30 shadow-soft">
              <Plus size={18} strokeWidth={2.5} />
            </div>
            <div className="flex flex-col">
              <h2 className="text-base font-serif font-bold text-brand-olive leading-none">הוספת מאכל חדש</h2>
              <p className="text-xs font-bold text-brand-olive/70 mt-0.5">יצירת מאכל שאינו מופיע ברשימה</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת חלון"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-brand-cream text-brand-olive/70 transition-colors active:scale-90"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4 overflow-y-auto no-scrollbar">
          {/* Name Input */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-brand-olive/70">שם המאכל</label>
            <input
              type="text"
              required
              autoFocus
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="למשל: דלעת ערמונים, ארטישוק ירושלמי..."
              className="p-3 bg-brand-cream/30 border border-brand-sand/60 rounded-lg w-full text-brand-olive focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage focus:outline-none transition-all font-semibold text-sm placeholder:text-brand-olive/55"
            />
          </div>

          {/* Icon Picker */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-bold text-brand-olive/70">אייקון / אמוג׳י</label>
              <div className="bg-brand-cream border border-brand-sand/60 px-3 py-0.5 rounded-lg text-lg shadow-soft font-bold">
                {icon}
              </div>
            </div>
            <div className="grid grid-cols-8 gap-2 mt-1">
              {QUICK_EMOJIS.map(emoji => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setIcon(emoji)}
                  className={`text-xl p-1.5 rounded-lg border transition-all ${
                    icon === emoji
                      ? 'bg-brand-cream border-brand-sage shadow-soft scale-105'
                      : 'bg-white border-brand-sand/50 hover:bg-brand-cream'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {/* Category Picker */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-brand-olive/70">קטגוריה</label>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`flex items-center gap-2 p-2 rounded-lg border transition-all ${
                    category === cat.id
                      ? 'bg-brand-cream border-brand-sage shadow-soft font-bold'
                      : 'bg-white border-brand-sand/50 hover:bg-brand-cream'
                  }`}
                >
                  <span className="text-xs p-1 rounded bg-white border border-brand-sand/30 shadow-soft">{cat.icon}</span>
                  <span className={`text-xs font-bold ${category === cat.id ? 'text-brand-sage' : 'text-brand-olive/70'}`}>
                    {cat.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Stage Selector */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-brand-olive/70">שלב מומלץ</label>
            <div className="grid grid-cols-3 gap-2">
              {([1, 2, 3] as StageNumber[]).map(stageNum => {
                const st = STAGES_CONFIG[stageNum];
                return (
                  <button
                    key={stageNum}
                    type="button"
                    onClick={() => setRecommendedPhase(stageNum)}
                    className={`py-2 px-2 rounded-lg border text-center transition-all ${
                      recommendedPhase === stageNum
                        ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                        : 'bg-white border-brand-sand/60 text-brand-olive/70 hover:bg-brand-cream'
                    }`}
                  >
                    <div className="text-xs font-bold">{st.label}</div>
                    <div className={`text-xs font-semibold ${recommendedPhase === stageNum ? 'text-white/80' : 'text-brand-olive/70'}`}>
                      {st.ageBadge}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Independent Allergen Toggle */}
          <label className="flex items-center justify-between p-3 bg-amber-50/50 border border-amber-200 rounded-lg cursor-pointer">
            <div className="flex items-center gap-2">
              <AlertCircle size={15} className="text-amber-700 shrink-0" />
              <span className="text-xs font-bold text-amber-950">סמן כמזון אלרגני</span>
            </div>
            <input
              type="checkbox"
              checked={isAllergen || category === 'אלרגנים'}
              disabled={category === 'אלרגנים'}
              onChange={(e) => setIsAllergen(e.target.checked)}
              className="w-4 h-4 accent-amber-700"
            />
          </label>

          {/* Optional serving note */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-brand-olive/70">הצעת הגשה (אופציונלי)</label>
            <input
              type="text"
              maxLength={300}
              value={servingSuggestion}
              onChange={(e) => setServingSuggestion(e.target.value)}
              placeholder="למשל: אידוי עד ריכוך מלא ומעיכה במזלג"
              className="p-2.5 bg-brand-cream/20 border border-brand-sand/60 rounded-lg w-full text-xs text-brand-olive font-semibold outline-none focus:border-brand-sage"
            />
          </div>

          <div className="mt-1 space-y-2.5">
            <button
              type="submit"
              className="w-full py-3 bg-brand-sage text-white rounded-lg font-bold text-sm shadow-soft hover:bg-brand-sage/90 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              <Sparkles size={16} />
              הוספת המאכל וסגירה
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
};
