import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { X, Plus, AlertCircle, Sparkles, Image as ImageIcon, Trash2 } from 'lucide-react';
import { AllergenGroup, Category } from '../types';
import { useFoodContext } from '../context';
import { STAGES_CONFIG, StageNumber } from '../data/stages';
import { CLINICAL_ALLERGEN_GROUPS } from '../reports/doctorReport';
import { compressImage } from '../utils/security';
import { useToast } from './ToastProvider';
import { useModalA11y } from '../hooks/useModalA11y';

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

// 100% baby-appropriate emojis (no whole choking hazards)
const QUICK_EMOJIS = ['🥑', '🍐', '🍌', '🍠', '🥕', '🍅', '🥒', '🍓', '🥭', '🍑', '🌽', '🥦', '🍗', '🥚', '🧀', '🥣'];

export const CreateFoodModal: React.FC<CreateFoodModalProps> = ({ onClose }) => {
  const { foods, addCustomFood } = useFoodContext();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category>('ירקות');
  const [icon, setIcon] = useState('🥑');
  const [recommendedPhase, setRecommendedPhase] = useState<StageNumber>(1);
  const [isAllergen, setIsAllergen] = useState(false);
  const [allergenGroup, setAllergenGroup] = useState<AllergenGroup | ''>('');
  const [servingSuggestion, setServingSuggestion] = useState('');
  const [image, setImage] = useState<string | undefined>(undefined);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);

  const modalRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  useModalA11y(modalRef, onClose);

  const effectiveIsAllergen = isAllergen || category === 'אלרגנים';

  useEffect(() => {
    if (category === 'אלרגנים') {
      setIsAllergen(true);
    }
  }, [category]);

  useEffect(() => {
    if (!effectiveIsAllergen && allergenGroup) {
      setAllergenGroup('');
    }
  }, [effectiveIsAllergen, allergenGroup]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsCompressingPhoto(true);
    try {
      const dataUrl = await compressImage(file, 480, 0.78, 120_000);
      setImage(dataUrl);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'שגיאה בעיבוד התמונה';
      showToast(message, { type: 'error' });
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    const alreadyExists = foods.some(f => f.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (alreadyExists) {
      showToast(`המאכל "${trimmed}" כבר קיים בספרייה!`, { type: 'warning' });
      return;
    }

    addCustomFood(trimmed, category, icon, {
      isAllergen: effectiveIsAllergen,
      ...(effectiveIsAllergen && allergenGroup ? { allergenGroup } : {}),
      recommendedPhase,
      servingSuggestion: servingSuggestion.trim() || undefined,
      ...(image ? { image } : {}),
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
        ref={modalRef}
        tabIndex={-1}
        initial={{ scale: 0.98, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.98, opacity: 0, y: 5 }}
        className="bg-white w-full max-w-md rounded-xl shadow-xl flex flex-col max-h-[90dvh] relative z-10 overflow-hidden border border-brand-sand/50 m-4 touch-pan-y outline-none"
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
            <label htmlFor="create-food-name" className="text-xs font-bold text-brand-olive/75">שם המאכל</label>
            <input
              id="create-food-name"
              type="text"
              required
              autoFocus
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="למשל: חלבה ביתית, דלעת ערמונים, ארטישוק..."
              className="p-3 bg-brand-cream/30 border border-brand-sand/60 rounded-lg w-full text-brand-olive focus:ring-2 focus:ring-brand-sage/15 focus:border-brand-sage focus:outline-none transition-all font-semibold text-sm placeholder:text-brand-olive/60"
            />
          </div>

          {/* Optional Custom Photo Upload */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-brand-olive/75">תמונה (אופציונלי — נשמרת במכשיר)</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoChange}
              className="hidden"
              aria-label="העלאת תמונת מאכל"
            />
            {image ? (
              <div className="flex items-center gap-3 p-2.5 bg-brand-cream/35 border border-brand-sand/60 rounded-lg">
                <img
                  src={image}
                  alt={name || 'תמונת מאכל'}
                  className="w-14 h-14 rounded-lg object-cover border border-brand-sand shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-brand-sage">התמונה מוכנה לשמירה</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs font-bold text-brand-olive underline"
                    >
                      החלפה
                    </button>
                    <button
                      type="button"
                      onClick={() => setImage(undefined)}
                      className="inline-flex items-center gap-1 text-xs font-bold text-red-700 hover:underline"
                    >
                      <Trash2 size={12} />
                      הסרה
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={isCompressingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-3 py-2.5 rounded-lg border border-dashed border-brand-sand bg-brand-cream/25 hover:bg-brand-cream/50 text-brand-sage text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <ImageIcon size={15} />
                <span>{isCompressingPhoto ? 'מעבד תמונה...' : 'העלאת תמונה מהמכשיר'}</span>
              </button>
            )}
          </div>

          {/* Icon Picker */}
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between items-center">
              <span className="text-xs font-bold text-brand-olive/75">אייקון / אמוג׳י</span>
              <div className="bg-brand-cream border border-brand-sand/60 px-3 py-0.5 rounded-lg text-lg shadow-soft font-bold">
                {icon}
              </div>
            </div>
            <div className="grid grid-cols-8 gap-2 mt-1">
              {QUICK_EMOJIS.map(emoji => (
                <button
                  key={emoji}
                  type="button"
                  aria-pressed={icon === emoji}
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
            <span className="text-xs font-bold text-brand-olive/75">קטגוריה</span>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={category === cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`flex items-center gap-2 p-2 rounded-lg border transition-all ${
                    category === cat.id
                      ? 'bg-brand-cream border-brand-sage shadow-soft font-bold'
                      : 'bg-white border-brand-sand/50 hover:bg-brand-cream'
                  }`}
                >
                  <span className="text-xs p-1 rounded bg-white border border-brand-sand/30 shadow-soft">{cat.icon}</span>
                  <span className={`text-xs font-bold ${category === cat.id ? 'text-brand-sage' : 'text-brand-olive/75'}`}>
                    {cat.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Stage Selector */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-brand-olive/75">שלב מומלץ</span>
            <div className="grid grid-cols-3 gap-2">
              {([1, 2, 3] as StageNumber[]).map(stageNum => {
                const st = STAGES_CONFIG[stageNum];
                return (
                  <button
                    key={stageNum}
                    type="button"
                    aria-pressed={recommendedPhase === stageNum}
                    onClick={() => setRecommendedPhase(stageNum)}
                    className={`py-2 px-2 rounded-lg border text-center transition-all ${
                      recommendedPhase === stageNum
                        ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                        : 'bg-white border-brand-sand/60 text-brand-olive/75 hover:bg-brand-cream'
                    }`}
                  >
                    <div className="text-xs font-bold">{st.label}</div>
                    <div className={`text-xs font-semibold ${recommendedPhase === stageNum ? 'text-white/85' : 'text-brand-olive/75'}`}>
                      {st.ageBadge}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Independent Allergen Toggle + Clinical Allergen Group Selector */}
          <div className="flex flex-col gap-2.5 p-3 bg-amber-50/55 border border-amber-200 rounded-xl">
            <label className="flex items-center justify-between cursor-pointer">
              <div className="flex items-center gap-2">
                <AlertCircle size={15} className="text-amber-700 shrink-0" />
                <span className="text-xs font-bold text-amber-950">מכיל אלרגן / לסמן כמזון אלרגני</span>
              </div>
              <input
                type="checkbox"
                checked={effectiveIsAllergen}
                disabled={category === 'אלרגנים'}
                onChange={(e) => setIsAllergen(e.target.checked)}
                className="w-5 h-5 accent-amber-700"
              />
            </label>

            {effectiveIsAllergen && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-amber-200/70">
                <label htmlFor="create-food-allergen-group" className="text-xs font-bold text-amber-950">
                  שיוך לקבוצת אלרגן (אופציונלי — מומלץ)
                </label>
                <select
                  id="create-food-allergen-group"
                  value={allergenGroup}
                  onChange={(e) => setAllergenGroup(e.target.value as AllergenGroup | '')}
                  className="p-2.5 bg-white border border-amber-300 rounded-lg text-sm font-semibold text-brand-olive focus:outline-none focus:border-brand-sage"
                >
                  <option value="">אלרגן כללי (ללא שיוך לקבוצה)</option>
                  {CLINICAL_ALLERGEN_GROUPS.map(group => (
                    <option key={group.id} value={group.id}>
                      {group.name}
                    </option>
                  ))}
                </select>
                <p className="text-xs font-semibold text-amber-900/80 leading-snug">
                  שיוך לקבוצה (למשל שומשום, בוטנים או חלב) מבטיח שהמאכל ייכלל במרווחי האלרגנים, במגמות ובדו"ח לרופא.
                </p>
              </div>
            )}
          </div>

          {/* Optional serving note */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="create-food-serving" className="text-xs font-bold text-brand-olive/75">הצעת הגשה (אופציונלי)</label>
            <input
              id="create-food-serving"
              type="text"
              maxLength={300}
              value={servingSuggestion}
              onChange={(e) => setServingSuggestion(e.target.value)}
              placeholder="למשל: אידוי עד ריכוך מלא ומעיכה במזלג"
              className="p-2.5 bg-brand-cream/20 border border-brand-sand/60 rounded-lg w-full text-sm text-brand-olive font-semibold placeholder:text-brand-olive/60 outline-none focus:border-brand-sage"
            />
          </div>

          <div className="mt-1 space-y-2.5">
            <button
              type="submit"
              disabled={isCompressingPhoto}
              className="w-full py-3 bg-brand-sage text-white rounded-lg font-bold text-sm shadow-soft hover:bg-brand-sage/90 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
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
