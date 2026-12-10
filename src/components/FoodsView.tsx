import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useFoodContext } from '../context';
import { Category } from '../types';
import { getBabyAge, getRecommendedPhaseInfo } from '../utils/babyUtils';
import { STAGES_CONFIG } from '../data/stages';
import { FoodCard } from './FoodCard';
import { FoodListItem } from './FoodListItem';
import { Baby, Search, ListFilter, LayoutGrid, List, Plus, X, RotateCcw, ShieldAlert } from 'lucide-react';
import { initialFoods } from '../data';

interface FoodsViewProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  sortOrder: 'recommended' | 'name-asc' | 'name-desc' | 'status-tried' | 'status-untried' | 'completed';
  setSortOrder: (order: 'recommended' | 'name-asc' | 'name-desc' | 'status-tried' | 'status-untried' | 'completed') => void;
  viewMode: 'grid' | 'list';
  setViewMode: (mode: 'grid' | 'list') => void;
  selectedCategory: Category | 'הכל' | 'רגישויות';
  setSelectedCategory: (category: Category | 'הכל' | 'רגישויות') => void;
  selectedStage: 'all' | 1 | 2 | 3;
  setSelectedStage: (stage: 'all' | 1 | 2 | 3) => void;
  setSelectedFoodId: (id: string | null) => void;
  setIsCreateFoodModalOpen: (open: boolean) => void;
  setIsGuidelinesOpen: (open: boolean) => void;
}

export const FoodsView: React.FC<FoodsViewProps> = ({
  searchQuery,
  setSearchQuery,
  sortOrder,
  setSortOrder,
  viewMode,
  setViewMode,
  selectedCategory,
  setSelectedCategory,
  selectedStage,
  setSelectedStage,
  setSelectedFoodId,
  setIsCreateFoodModalOpen,
  setIsGuidelinesOpen,
}) => {
  const { foods, activeProfile } = useFoodContext();
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);

  const categories: (Category | 'הכל' | 'רגישויות')[] = [
    'הכל',
    'ירקות',
    'פירות',
    'חלבונים',
    'אלרגנים',
    'דגנים',
    'תיבול',
    'רגישויות',
  ];

  const stages: { id: 'all' | 1 | 2 | 3; label: string; badge?: string }[] = [
    { id: 'all', label: 'כל השלבים' },
    { id: 1, label: STAGES_CONFIG[1].label, badge: STAGES_CONFIG[1].ageBadge },
    { id: 2, label: STAGES_CONFIG[2].label, badge: STAGES_CONFIG[2].ageBadge },
    { id: 3, label: STAGES_CONFIG[3].label, badge: STAGES_CONFIG[3].ageBadge },
  ];

  // Category & allergen filtering (matches ALL isAllergen foods under 'אלרגנים', including gluten grains!)
  let filteredFoods =
    selectedCategory === 'הכל'
      ? foods
      : selectedCategory === 'רגישויות'
        ? foods.filter(f => f.status === 'רגישות/תגובה')
        : selectedCategory === 'אלרגנים'
          ? foods.filter(f => f.isAllergen || f.category === 'אלרגנים')
          : foods.filter(f => f.category === selectedCategory);

  if (selectedStage !== 'all') {
    filteredFoods = filteredFoods.filter(f => (f.recommendedPhase || 1) === selectedStage);
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  if (normalizedQuery) {
    filteredFoods = filteredFoods.filter(
      f =>
        f.name.toLowerCase().includes(normalizedQuery) ||
        f.category.toLowerCase().includes(normalizedQuery)
    );
  }

  const hasActiveFilters =
    selectedCategory !== 'הכל' || selectedStage !== 'all' || normalizedQuery.length > 0;

  const resetFilters = () => {
    setSelectedCategory('הכל');
    setSelectedStage('all');
    setSearchQuery('');
  };

  filteredFoods = [...filteredFoods].sort((a, b) => {
    switch (sortOrder) {
      case 'recommended': {
        const indexA = initialFoods.findIndex(f => f.id === a.id);
        const indexB = initialFoods.findIndex(f => f.id === b.id);
        const valA = indexA === -1 ? 9999 : indexA;
        const valB = indexB === -1 ? 9999 : indexB;
        return valA - valB;
      }
      case 'name-asc':
        return a.name.localeCompare(b.name, 'he');
      case 'name-desc':
        return b.name.localeCompare(a.name, 'he');
      case 'status-tried': {
        const scoreA = a.status !== 'נעול' ? 0 : 1;
        const scoreB = b.status !== 'נעול' ? 0 : 1;
        return scoreA - scoreB || a.name.localeCompare(b.name, 'he');
      }
      case 'status-untried': {
        const scoreA = a.status === 'נעול' ? 0 : 1;
        const scoreB = b.status === 'נעול' ? 0 : 1;
        return scoreA - scoreB || a.name.localeCompare(b.name, 'he');
      }
      case 'completed': {
        const scoreA = a.status === 'הושלם' ? 0 : 1;
        const scoreB = b.status === 'הושלם' ? 0 : 1;
        return scoreA - scoreB || a.name.localeCompare(b.name, 'he');
      }
      default:
        return 0;
    }
  });

  const babyAge = getBabyAge(activeProfile?.birthDate);

  return (
    <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {babyAge && (
        <div className="bg-white border border-brand-sand/50 rounded-xl p-4 flex gap-3.5 items-start justify-between relative overflow-hidden shadow-soft">
          <div className="absolute top-0 right-0 w-1 h-full bg-brand-sage" />
          <div className="flex gap-3 items-start">
            <div className="bg-brand-cream p-2 rounded-lg border border-brand-sand/30 shadow-soft shrink-0 text-brand-sage">
              <Baby size={20} strokeWidth={2.5} />
            </div>
            <div className="flex flex-col gap-0.5">
              <h4 className="font-bold text-brand-sage text-sm">המלצה לגיל {babyAge}</h4>
              <p className="text-brand-olive/70 text-xs leading-relaxed font-semibold">
                {getRecommendedPhaseInfo(activeProfile?.birthDate).text}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsGuidelinesOpen(true)}
            title="דגשי בטיחות וחירום"
            className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold hover:bg-red-100 transition-colors"
          >
            <ShieldAlert size={13} />
            בטיחות
          </button>
        </div>
      )}

      {/* Search & Controls */}
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-brand-olive/40" />
            <input
              type="text"
              placeholder="חיפוש מזון..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="חיפוש מזון"
              className="w-full bg-white border border-brand-sand/60 rounded-lg pr-10 pl-9 py-2.5 text-sm font-semibold text-brand-olive shadow-soft focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage/30 outline-none transition-all placeholder:text-brand-olive/30"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="ניקוי חיפוש"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-brand-olive/40 hover:text-brand-olive hover:bg-brand-cream transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex bg-white p-1 rounded-lg border border-brand-sand/40 shadow-soft gap-1">
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSortMenuOpen(!isSortMenuOpen)}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded transition-all ${
                  isSortMenuOpen
                    ? 'bg-brand-sage text-white shadow-soft'
                    : 'text-brand-olive/60 hover:text-brand-sage hover:bg-brand-cream'
                }`}
                title="סינון ומיון"
                aria-label="מיון רשימה"
              >
                <ListFilter size={16} />
                <span className="text-[11px] font-bold select-none">
                  {sortOrder === 'recommended' && 'מומלץ'}
                  {sortOrder === 'name-asc' && 'א-ת'}
                  {sortOrder === 'name-desc' && 'ת-א'}
                  {sortOrder === 'status-tried' && 'נוסה'}
                  {sortOrder === 'status-untried' && 'טרם נוסה'}
                  {sortOrder === 'completed' && 'הושלם'}
                </span>
              </button>

              <AnimatePresence>
                {isSortMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsSortMenuOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 5, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 5, scale: 0.98 }}
                      className="absolute left-0 top-full mt-2 w-48 bg-white rounded-lg shadow-xl border border-brand-sand z-50 p-1 overflow-hidden"
                    >
                      {[
                        { id: 'recommended', label: 'סדר מומלץ (ברירת מחדל)', icon: '⭐' },
                        { id: 'name-asc', label: 'א-ת (אלפבית נורמלי)', icon: 'AZ' },
                        { id: 'name-desc', label: 'ת-א (אלפבית הפוך)', icon: 'ZA' },
                        { id: 'status-tried', label: 'נוסה תחילה', icon: '✔' },
                        { id: 'status-untried', label: 'טרם נוסה תחילה', icon: '❓' },
                        { id: 'completed', label: 'הושלם תחילה', icon: '🏆' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSortOrder(opt.id as FoodsViewProps['sortOrder']);
                            setIsSortMenuOpen(false);
                          }}
                          className={`w-full text-right px-3 py-2 text-xs font-bold rounded transition-colors flex items-center justify-between ${
                            sortOrder === opt.id
                              ? 'bg-brand-cream text-brand-sage'
                              : 'text-brand-olive/60 hover:bg-brand-cream'
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span className="opacity-40">{opt.icon}</span>
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <div className="w-px h-5 bg-brand-sand self-center mx-0.5" />

            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="תצוגת רשת"
              className={`p-2 rounded transition-all ${
                viewMode === 'grid'
                  ? 'bg-brand-sage text-white shadow-soft'
                  : 'text-brand-olive/40 hover:text-brand-sage hover:bg-brand-cream'
              }`}
            >
              <LayoutGrid size={17} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="תצוגת רשימה"
              className={`p-2 rounded transition-all ${
                viewMode === 'list'
                  ? 'bg-brand-sage text-white shadow-soft'
                  : 'text-brand-olive/40 hover:text-brand-sage hover:bg-brand-cream'
              }`}
            >
              <List size={17} />
            </button>
          </div>
        </div>

        {/* Stage Filter Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar shrink-0 snap-x">
          {stages.map((st) => {
            const isSelected = selectedStage === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStage(st.id)}
                className={`whitespace-nowrap px-3.5 py-2 rounded-xl text-xs font-bold transition-all border snap-start flex items-center gap-1.5 shadow-soft ${
                  isSelected
                    ? 'bg-brand-sage text-white border-brand-sage'
                    : 'bg-white text-brand-olive/70 border-brand-sand/60 hover:bg-brand-cream/60'
                }`}
              >
                <span>{st.label}</span>
                {st.badge && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-brand-sand/40 text-brand-olive/60'
                    }`}
                  >
                    {st.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Category Chips */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar shrink-0 snap-x">
          {categories.map((cat) => {
            const isAllergen = cat === 'רגישויות' || cat === 'אלרגנים';
            return (
              <motion.button
                key={cat}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => setSelectedCategory(cat)}
                className={`whitespace-nowrap px-5 py-2 rounded-lg text-xs font-bold transition-all border snap-start ${
                  selectedCategory === cat
                    ? isAllergen
                      ? 'bg-red-700 text-white border-red-700 shadow-soft'
                      : 'bg-brand-primary text-white border-brand-primary shadow-soft'
                    : isAllergen
                      ? 'bg-white text-red-700/80 border-red-200 hover:bg-red-50/50'
                      : 'bg-white text-brand-olive/60 border-brand-sand/60 hover:bg-brand-cream'
                }`}
              >
                {cat}
              </motion.button>
            );
          })}
        </div>

        {/* Active filter results bar */}
        {hasActiveFilters && (
          <div className="flex items-center justify-between px-1 text-xs">
            <span className="font-bold text-brand-olive/60">
              מציג {filteredFoods.length} מתוך {foods.length} מזונות
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="flex items-center gap-1 text-brand-sage font-bold hover:underline"
            >
              <RotateCcw size={12} />
              ניקוי סינון
            </button>
          </div>
        )}
      </div>

      <div className="flex-1">
        {filteredFoods.length > 0 ? (
          viewMode === 'grid' ? (
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredFoods.map(food => (
                <FoodCard key={food.id} food={food} onClick={() => setSelectedFoodId(food.id)} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredFoods.map(food => (
                <FoodListItem key={food.id} food={food} onClick={() => setSelectedFoodId(food.id)} />
              ))}
            </div>
          )
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-16 h-16 bg-white border border-brand-sand/50 rounded-xl flex items-center justify-center mb-4 shadow-soft">
              <Search size={24} strokeWidth={2} className="text-brand-olive/30" />
            </div>
            <h2 className="text-lg font-serif font-bold text-brand-olive">
              {hasActiveFilters ? 'אין מזונות התואמים לסינון הנוכחי' : 'לא מצאתם את המאכל?'}
            </h2>
            <p className="text-xs text-brand-olive/50 mt-1 mb-5">
              {hasActiveFilters
                ? 'ניתן לאפס את הסינון או להוסיף מאכל מותאם אישית'
                : 'תוכלו להוסיף אותו ידנית ולעקוב אחריו'}
            </p>

            <div className="flex flex-wrap justify-center gap-2.5">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="flex items-center gap-2 bg-white border border-brand-sand text-brand-olive px-5 py-2.5 rounded-lg font-bold text-xs shadow-soft hover:bg-brand-cream transition-all"
                >
                  <RotateCcw size={15} />
                  איפוס סינון
                </button>
              )}
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setIsCreateFoodModalOpen(true)}
                className="flex items-center gap-2 bg-brand-sage text-white px-5 py-2.5 rounded-lg font-bold text-xs shadow-soft transition-all"
              >
                <Plus size={16} strokeWidth={2.5} />
                הוספת מאכל חדש
              </motion.button>
            </div>
          </div>
        )}
      </div>

      {/* Quick Add Button */}
      {filteredFoods.length > 0 && (
        <div className="flex justify-center mt-2 mb-20 lg:mb-4">
          <button
            type="button"
            onClick={() => setIsCreateFoodModalOpen(true)}
            className="flex items-center gap-2 text-brand-sage font-bold py-2.5 px-5 rounded-lg border-2 border-dashed border-brand-sage/20 hover:border-brand-sage/40 hover:bg-brand-sage/5 transition-all text-xs"
          >
            <Plus size={16} strokeWidth={2.5} />
            לא מצאתם מה שחיפשתם? הוסיפו ידנית
          </button>
        </div>
      )}
    </div>
  );
};
