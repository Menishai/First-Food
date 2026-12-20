import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useFoodContext } from '../context';
import { Category } from '../types';
import { getBabyAge, getFeedingBirthDate, getRecommendedPhaseInfo, usesCorrectedAge } from '../utils/babyUtils';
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

  // Compact 4-column stages (all 4 visible simultaneously — ZERO horizontal swiping needed!)
  const stages: { id: 'all' | 1 | 2 | 3; label: string; sub?: string }[] = [
    { id: 'all', label: 'הכל' },
    { id: 1, label: 'שלב 1', sub: '6+ח׳' },
    { id: 2, label: 'שלב 2', sub: '7–8ח׳' },
    { id: 3, label: 'שלב 3', sub: '9–12ח׳' },
  ];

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

  const feedingBirthDate = getFeedingBirthDate(activeProfile?.birthDate, activeProfile?.gestationalWeeks);
  const isCorrected = usesCorrectedAge(activeProfile?.birthDate, activeProfile?.gestationalWeeks);
  const babyAge = getBabyAge(activeProfile?.birthDate, activeProfile?.sex);
  const correctedAge = isCorrected ? getBabyAge(feedingBirthDate, activeProfile?.sex) : null;

  return (
    <div className="flex flex-col gap-3.5 duration-400">
      {/* Compact Age Tip Banner */}
      {babyAge && (
        <div className="bg-white border border-brand-sand/50 rounded-xl px-3.5 py-2.5 flex gap-2.5 items-center justify-between relative overflow-hidden shadow-soft">
          <div className="absolute top-0 right-0 w-1 h-full bg-brand-sage" />
          <div className="flex gap-2.5 items-center min-w-0">
            <div className="bg-brand-cream p-1.5 rounded-lg border border-brand-sand/30 shrink-0 text-brand-sage">
              <Baby size={16} strokeWidth={2.5} />
            </div>
            <p className="text-brand-olive/75 text-xs leading-snug font-semibold line-clamp-2">
              <strong className="text-brand-sage">
                {correctedAge ? `${babyAge} (מתוקן: ${correctedAge})` : babyAge}:{' '}
              </strong>
              {getRecommendedPhaseInfo(feedingBirthDate).text}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsGuidelinesOpen(true)}
            title="דגשי בטיחות וחירום"
            className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold hover:bg-red-100 transition-colors"
          >
            <ShieldAlert size={12} />
            בטיחות
          </button>
        </div>
      )}

      {/* Search & Controls */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-olive/70" />
            <input
              type="text"
              placeholder="חיפוש מזון..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="חיפוש מזון"
              className="w-full bg-white border border-brand-sand/60 rounded-lg pr-9 pl-8 py-2 text-xs font-semibold text-brand-olive shadow-soft focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage/30 outline-none transition-all placeholder:text-brand-olive/55"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="ניקוי חיפוש"
                className="absolute left-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-brand-olive/70 hover:text-brand-olive"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex bg-white p-1 rounded-lg border border-brand-sand/50 shadow-soft gap-0.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsSortMenuOpen(!isSortMenuOpen)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded transition-all ${
                  isSortMenuOpen
                    ? 'bg-brand-sage text-white shadow-soft'
                    : 'text-brand-olive/70 hover:text-brand-sage hover:bg-brand-cream'
                }`}
                title="מיון"
                aria-label="מיון רשימה"
              >
                <ListFilter size={14} />
                <span className="text-xs font-bold select-none">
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
                      className="absolute left-0 top-full mt-2 w-48 bg-white rounded-xl shadow-xl border border-brand-sand z-50 p-1 overflow-hidden"
                    >
                      {[
                        { id: 'recommended', label: 'סדר מומלץ (ברירת מחדל)', icon: '⭐' },
                        { id: 'name-asc', label: 'א-ת (אלפבית)', icon: 'AZ' },
                        { id: 'name-desc', label: 'ת-א (הפוך)', icon: 'ZA' },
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
                              : 'text-brand-olive/70 hover:bg-brand-cream'
                          }`}
                        >
                          <span>{opt.label}</span>
                          <span className="opacity-45">{opt.icon}</span>
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <div className="w-px h-4 bg-brand-sand self-center mx-0.5" />

            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="תצוגת כרטיסים (2 עמודות)"
              title="כרטיסיות"
              className={`p-1.5 rounded transition-all ${
                viewMode === 'grid'
                  ? 'bg-brand-sage text-white shadow-soft'
                  : 'text-brand-olive/70 hover:text-brand-sage hover:bg-brand-cream'
              }`}
            >
              <LayoutGrid size={15} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="תצוגה צפופה (2 עמודות)"
              title="רשימה צפופה (2 עמודות)"
              className={`p-1.5 rounded transition-all ${
                viewMode === 'list'
                  ? 'bg-brand-sage text-white shadow-soft'
                  : 'text-brand-olive/70 hover:text-brand-sage hover:bg-brand-cream'
              }`}
            >
              <List size={15} />
            </button>
          </div>
        </div>

        {/* Stage Filter: 4-column full-visibility segmented grid (ZERO swiping needed!) */}
        <div className="grid grid-cols-4 gap-1.5">
          {stages.map((st) => {
            const isSelected = selectedStage === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setSelectedStage(st.id)}
                className={`py-1.5 px-1 rounded-xl text-center transition-all border shadow-soft flex flex-col items-center justify-center leading-tight ${
                  isSelected
                    ? 'bg-brand-sage text-white border-brand-sage'
                    : 'bg-white text-brand-olive/75 border-brand-sand/60 hover:bg-brand-cream/60'
                }`}
              >
                <span className="text-xs font-bold">{st.label}</span>
                {st.sub && (
                  <span className={`text-xs font-semibold ${isSelected ? 'text-white/80' : 'text-brand-olive/70'}`}>
                    {st.sub}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Category Filter: 4x2 full-visibility compact pill grid (ALL 8 categories visible at once — ZERO swiping!) */}
        <div className="grid grid-cols-4 gap-1.5">
          {categories.map((cat) => {
            const isAllergen = cat === 'רגישויות' || cat === 'אלרגנים';
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`py-1.5 px-1 rounded-lg text-xs font-bold transition-all border text-center truncate ${
                  isSelected
                    ? isAllergen
                      ? 'bg-red-700 text-white border-red-700 shadow-soft'
                      : 'bg-brand-primary text-white border-brand-primary shadow-soft'
                    : isAllergen
                      ? 'bg-white text-red-700/85 border-red-200 hover:bg-red-50/50'
                      : 'bg-white text-brand-olive/70 border-brand-sand/60 hover:bg-brand-cream'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Active filter bar */}
        {hasActiveFilters && (
          <div className="flex items-center justify-between px-1 text-xs">
            <span className="font-bold text-brand-olive/70">
              מציג {filteredFoods.length} מתוך {foods.length} מזונות
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="flex items-center gap-1 text-brand-sage font-bold hover:underline"
            >
              <RotateCcw size={11} />
              ניקוי סינון
            </button>
          </div>
        )}
      </div>

      {/* Foods Collection — ALWAYS 2 columns on mobile (both visual grid & compact list!) */}
      <div className="flex-1">
        {filteredFoods.length > 0 ? (
          viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {filteredFoods.map(food => (
                <FoodCard key={food.id} food={food} onClick={() => setSelectedFoodId(food.id)} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {filteredFoods.map(food => (
                <FoodListItem key={food.id} food={food} onClick={() => setSelectedFoodId(food.id)} />
              ))}
            </div>
          )
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-14 h-14 bg-white border border-brand-sand/50 rounded-xl flex items-center justify-center mb-3 shadow-soft">
              <Search size={22} strokeWidth={2} className="text-brand-olive/70" />
            </div>
            <h2 className="text-base font-serif font-bold text-brand-olive">
              {hasActiveFilters ? 'אין מזונות התואמים לסינון הנוכחי' : 'לא מצאתם את המאכל?'}
            </h2>
            <p className="text-xs text-brand-olive/70 mt-1 mb-4">
              {hasActiveFilters ? 'אפשר לאפס סינון או להוסיף מאכל מותאם אישית' : 'תוכלו להוסיף אותו ידנית'}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="flex items-center gap-1.5 bg-white border border-brand-sand text-brand-olive px-4 py-2 rounded-lg font-bold text-xs shadow-soft hover:bg-brand-cream"
                >
                  <RotateCcw size={14} />
                  איפוס סינון
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsCreateFoodModalOpen(true)}
                className="flex items-center gap-1.5 bg-brand-sage text-white px-4 py-2 rounded-lg font-bold text-xs shadow-soft"
              >
                <Plus size={15} strokeWidth={2.5} />
                הוספת מאכל חדש
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quick Add Button */}
      {filteredFoods.length > 0 && (
        <div className="flex justify-center mt-1 mb-4">
          <button
            type="button"
            onClick={() => setIsCreateFoodModalOpen(true)}
            className="flex items-center gap-1.5 text-brand-sage font-bold py-2 px-4 rounded-lg border-2 border-dashed border-brand-sage/20 hover:border-brand-sage/40 hover:bg-brand-sage/5 transition-all text-xs"
          >
            <Plus size={15} strokeWidth={2.5} />
            הוספת מאכל מותאם אישית
          </button>
        </div>
      )}
    </div>
  );
};
