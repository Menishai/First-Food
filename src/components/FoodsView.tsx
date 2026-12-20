import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useFoodContext } from '../context';
import { Category, Status } from '../types';
import { getBabyAge, getFeedingBirthDate, getRecommendedPhaseInfo, usesCorrectedAge } from '../utils/babyUtils';
import { matchesFoodSearch } from '../utils/foodSearch';
import { FoodCard } from './FoodCard';
import { FoodListItem } from './FoodListItem';
import { Baby, Search, SlidersHorizontal, LayoutGrid, List, Plus, X, RotateCcw, ShieldAlert } from 'lucide-react';
import { initialFoods } from '../data';

export type FoodSortOrder =
  | 'recommended'
  | 'name-asc'
  | 'name-desc'
  | 'status-tried'
  | 'status-untried'
  | 'completed';

export type FoodStatusFilter = 'all' | Status;

interface FoodsViewProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  sortOrder: FoodSortOrder;
  setSortOrder: (order: FoodSortOrder) => void;
  viewMode: 'grid' | 'list';
  setViewMode: (mode: 'grid' | 'list') => void;
  selectedCategory: Category | 'הכל';
  setSelectedCategory: (category: Category | 'הכל') => void;
  selectedStage: 'all' | 1 | 2 | 3;
  setSelectedStage: (stage: 'all' | 1 | 2 | 3) => void;
  selectedStatus: FoodStatusFilter;
  setSelectedStatus: (status: FoodStatusFilter) => void;
  setSelectedFoodId: (id: string | null) => void;
  setIsCreateFoodModalOpen: (open: boolean) => void;
  setIsGuidelinesOpen: (open: boolean) => void;
}

const CATEGORIES: (Category | 'הכל')[] = [
  'הכל',
  'ירקות',
  'פירות',
  'חלבונים',
  'אלרגנים',
  'דגנים',
  'תיבול',
];

const STAGES: { id: 'all' | 1 | 2 | 3; label: string; sub?: string }[] = [
  { id: 'all', label: 'הכל' },
  { id: 1, label: 'שלב 1', sub: '6+ח׳' },
  { id: 2, label: 'שלב 2', sub: '7–8ח׳' },
  { id: 3, label: 'שלב 3', sub: '9–12ח׳' },
];

const STATUS_FILTERS: { id: FoodStatusFilter; label: string }[] = [
  { id: 'all', label: 'הכל' },
  { id: 'נעול', label: 'טרם נוסה' },
  { id: 'בתהליך', label: 'בתהליך' },
  { id: 'הושלם', label: 'הושלם' },
  { id: 'רגישות/תגובה', label: 'רגישויות' },
];

const SORT_OPTIONS: { id: FoodSortOrder; label: string; short: string }[] = [
  { id: 'recommended', label: 'מומלץ (ברירת מחדל)', short: 'מומלץ' },
  { id: 'name-asc', label: 'א-ת', short: 'א-ת' },
  { id: 'name-desc', label: 'ת-א', short: 'ת-א' },
  { id: 'status-tried', label: 'נוסה תחילה', short: 'נוסה' },
  { id: 'status-untried', label: 'טרם נוסה תחילה', short: 'טרם נוסה' },
  { id: 'completed', label: 'הושלם תחילה', short: 'הושלם' },
];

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
  selectedStatus,
  setSelectedStatus,
  setSelectedFoodId,
  setIsCreateFoodModalOpen,
  setIsGuidelinesOpen,
}) => {
  const { foods, activeProfile } = useFoodContext();
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);

  let filteredFoods =
    selectedCategory === 'הכל'
      ? foods
      : selectedCategory === 'אלרגנים'
        ? foods.filter(f => f.isAllergen || f.category === 'אלרגנים')
        : foods.filter(f => f.category === selectedCategory);

  if (selectedStage !== 'all') {
    filteredFoods = filteredFoods.filter(f => (f.recommendedPhase || 1) === selectedStage);
  }

  if (selectedStatus !== 'all') {
    filteredFoods = filteredFoods.filter(f => f.status === selectedStatus);
  }

  const normalizedQuery = searchQuery.trim();
  const hasFacetFilter =
    selectedStage !== 'all' || selectedCategory !== 'הכל' || selectedStatus !== 'all';

  if (normalizedQuery) {
    filteredFoods = filteredFoods.filter(f => matchesFoodSearch(f, normalizedQuery));
  }

  // Count matches across all foods when a search runs inside a narrowed facet filter.
  const totalSearchMatches = normalizedQuery
    ? foods.filter(f => matchesFoodSearch(f, normalizedQuery)).length
    : 0;
  const matchesOutsideFilter =
    normalizedQuery && hasFacetFilter ? Math.max(0, totalSearchMatches - filteredFoods.length) : 0;

  const activePanelFilterCount =
    (selectedStage !== 'all' ? 1 : 0) +
    (selectedCategory !== 'הכל' ? 1 : 0) +
    (selectedStatus !== 'all' ? 1 : 0) +
    (sortOrder !== 'recommended' ? 1 : 0);

  const hasActiveFilters = activePanelFilterCount > 0 || normalizedQuery.length > 0;

  const clearFacetFiltersKeepSearch = () => {
    setSelectedCategory('הכל');
    setSelectedStage('all');
    setSelectedStatus('all');
  };

  const resetFilters = () => {
    setSelectedCategory('הכל');
    setSelectedStage('all');
    setSelectedStatus('all');
    setSortOrder('recommended');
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

  const activeStatusLabel = STATUS_FILTERS.find(s => s.id === selectedStatus)?.label;
  const activeSortShort = SORT_OPTIONS.find(s => s.id === sortOrder)?.short;

  return (
    <div className="flex flex-col gap-3 duration-400">
      {/* Compact Age Tip Banner */}
      {babyAge && (
        <div className="bg-white border border-brand-sand/50 rounded-xl px-3.5 py-2.5 flex gap-2.5 items-center justify-between relative overflow-hidden shadow-soft">
          <div className="absolute top-0 right-0 w-1 h-full bg-brand-sage" />
          <div className="flex gap-2.5 items-center min-w-0">
            <div className="bg-brand-cream p-1.5 rounded-lg border border-brand-sand/30 shrink-0 text-brand-sage">
              <Baby size={16} strokeWidth={2.5} />
            </div>
            <p className="text-brand-olive/80 text-xs leading-snug font-semibold line-clamp-2">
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
            className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold hover:bg-red-100 transition-colors"
          >
            <ShieldAlert size={13} />
            בטיחות
          </button>
        </div>
      )}

      {/* Compact Single-Row Search + Collapsible Filter & Sort Trigger */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-olive/70" />
            <input
              type="search"
              placeholder="חיפוש מזון (אבוקדו, אגוזים, דג...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="חיפוש מזון"
              className="w-full bg-white border border-brand-sand/70 rounded-xl pr-9 pl-8 py-2.5 text-sm font-semibold text-brand-olive shadow-soft focus:ring-2 focus:ring-brand-sage/15 focus:border-brand-sage outline-none transition-all placeholder:text-brand-olive/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="ניקוי חיפוש"
                className="absolute left-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-full text-brand-olive/75 hover:bg-brand-cream hover:text-brand-olive"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsFiltersOpen(open => !open)}
            aria-expanded={isFiltersOpen}
            aria-controls="foods-filter-panel"
            className={`shrink-0 flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-bold shadow-soft transition-all ${
              isFiltersOpen || activePanelFilterCount > 0
                ? 'bg-brand-sage text-white border-brand-sage'
                : 'bg-white text-brand-olive border-brand-sand/70 hover:bg-brand-cream'
            }`}
          >
            <SlidersHorizontal size={15} />
            <span>סינון ומיון</span>
            {activePanelFilterCount > 0 && (
              <span
                className={`min-w-[18px] h-[18px] px-1 rounded-full text-xs font-extrabold flex items-center justify-center ${
                  isFiltersOpen || activePanelFilterCount > 0
                    ? 'bg-white text-brand-sage'
                    : 'bg-brand-sage text-white'
                }`}
              >
                {activePanelFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Removable Active Filter Chips Row — ALWAYS visible so parents never forget a filter is active */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-1.5 px-0.5" aria-label="סינונים פעילים">
            {selectedStage !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedStage('all')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-sage text-white text-xs font-bold shadow-soft"
              >
                <span>שלב {selectedStage}</span>
                <X size={12} />
              </button>
            )}
            {selectedCategory !== 'הכל' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('הכל')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold shadow-soft ${
                  selectedCategory === 'אלרגנים' ? 'bg-amber-700 text-white' : 'bg-brand-primary text-white'
                }`}
              >
                <span>{selectedCategory}</span>
                <X size={12} />
              </button>
            )}
            {selectedStatus !== 'all' && activeStatusLabel && (
              <button
                type="button"
                onClick={() => setSelectedStatus('all')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold shadow-soft ${
                  selectedStatus === 'רגישות/תגובה' ? 'bg-red-700 text-white' : 'bg-brand-olive text-white'
                }`}
              >
                <span>{activeStatusLabel}</span>
                <X size={12} />
              </button>
            )}
            {sortOrder !== 'recommended' && activeSortShort && (
              <button
                type="button"
                onClick={() => setSortOrder('recommended')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-brand-olive border border-brand-sand text-xs font-bold shadow-soft"
              >
                <span>מיון: {activeSortShort}</span>
                <X size={12} />
              </button>
            )}
            <span className="text-xs font-bold text-brand-olive/75 mr-auto">
              {filteredFoods.length} מתוך {foods.length}
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-sage hover:underline px-1.5 py-1"
            >
              <RotateCcw size={12} />
              <span>ניקוי הכל</span>
            </button>
          </div>
        )}

        {/* Collapsible Filter & Sort Panel — ZERO horizontal scrolling, all grids fully visible */}
        <AnimatePresence initial={false}>
          {isFiltersOpen && (
            <motion.div
              id="foods-filter-panel"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-white border border-brand-sand/70 rounded-xl p-3.5 shadow-soft flex flex-col gap-3">
                {/* Stages: 4-col grid */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-brand-olive/75">שלב התפתחותי</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {STAGES.map(st => {
                      const isSelected = selectedStage === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedStage(st.id)}
                          className={`py-1.5 px-1 rounded-lg text-center transition-all border flex flex-col items-center justify-center leading-tight ${
                            isSelected
                              ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                              : 'bg-brand-cream/40 text-brand-olive border-brand-sand/60 hover:bg-brand-cream'
                          }`}
                        >
                          <span className="text-xs font-bold">{st.label}</span>
                          {st.sub && (
                            <span className={`text-[11px] font-semibold ${isSelected ? 'text-white/85' : 'text-brand-olive/70'}`}>
                              {st.sub}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Categories: full wrap grid, no horizontal swipe */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-brand-olive/75">קטגוריה</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CATEGORIES.map(cat => {
                      const isAllergen = cat === 'אלרגנים';
                      const isSelected = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedCategory(cat)}
                          className={`py-2 px-1 rounded-lg text-xs font-bold transition-all border text-center truncate ${
                            isSelected
                              ? isAllergen
                                ? 'bg-amber-700 text-white border-amber-700 shadow-soft'
                                : 'bg-brand-primary text-white border-brand-primary shadow-soft'
                              : isAllergen
                                ? 'bg-amber-50/60 text-amber-900 border-amber-200 hover:bg-amber-50'
                                : 'bg-brand-cream/40 text-brand-olive border-brand-sand/60 hover:bg-brand-cream'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Status Filter (separate from Categories!) */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-bold text-brand-olive/75">סטטוס</span>
                  <div className="flex flex-wrap gap-1.5">
                    {STATUS_FILTERS.map(st => {
                      const isSelected = selectedStatus === st.id;
                      const isSensitive = st.id === 'רגישות/תגובה';
                      return (
                        <button
                          key={st.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedStatus(st.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                            isSelected
                              ? isSensitive
                                ? 'bg-red-700 text-white border-red-700 shadow-soft'
                                : 'bg-brand-sage text-white border-brand-sage shadow-soft'
                              : isSensitive
                                ? 'bg-red-50/60 text-red-800 border-red-200 hover:bg-red-50'
                                : 'bg-brand-cream/40 text-brand-olive border-brand-sand/60 hover:bg-brand-cream'
                          }`}
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sort & View Mode */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-brand-sand/40">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-brand-olive/75">מיון ותצוגה</span>
                    <div className="flex bg-brand-cream/60 p-0.5 rounded-lg border border-brand-sand/60 gap-0.5">
                      <button
                        type="button"
                        aria-pressed={viewMode === 'grid'}
                        onClick={() => setViewMode('grid')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold transition-all ${
                          viewMode === 'grid'
                            ? 'bg-brand-sage text-white shadow-soft'
                            : 'text-brand-olive/75 hover:text-brand-olive'
                        }`}
                      >
                        <LayoutGrid size={13} />
                        <span>כרטיסיות</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={viewMode === 'list'}
                        onClick={() => setViewMode('list')}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold transition-all ${
                          viewMode === 'list'
                            ? 'bg-brand-sage text-white shadow-soft'
                            : 'text-brand-olive/75 hover:text-brand-olive'
                        }`}
                      >
                        <List size={13} />
                        <span>צפוף</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SORT_OPTIONS.map(opt => {
                      const isSelected = sortOrder === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSortOrder(opt.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                            isSelected
                              ? 'bg-brand-olive text-white border-brand-olive shadow-soft'
                              : 'bg-brand-cream/40 text-brand-olive border-brand-sand/60 hover:bg-brand-cream'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Out-of-filter search hint when results exist in other stages/categories */}
      {filteredFoods.length > 0 && matchesOutsideFilter > 0 && (
        <button
          type="button"
          onClick={clearFacetFiltersKeepSearch}
          className="w-full px-3 py-2 rounded-xl bg-brand-cream/80 border border-brand-sage/30 text-xs font-bold text-brand-sage flex items-center justify-between hover:bg-brand-cream transition-colors"
        >
          <span>נמצאו עוד {matchesOutsideFilter} תוצאות ל-"{normalizedQuery}" מחוץ לסינון הנוכחי</span>
          <span className="underline shrink-0 mr-2">הצג הכול</span>
        </button>
      )}

      {/* Foods Collection — ALWAYS 2 columns on mobile (crisp at 360px+) */}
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
              {matchesOutsideFilter > 0
                ? `${matchesOutsideFilter} תוצאות מחוץ לסינון`
                : hasActiveFilters
                  ? 'אין מזונות התואמים לסינון הנוכחי'
                  : 'לא מצאתם את המאכל?'}
            </h2>
            <p className="text-xs text-brand-olive/75 mt-1 mb-4">
              {matchesOutsideFilter > 0
                ? `נמצאו ${matchesOutsideFilter} מזונות התואמים ל-"${normalizedQuery}" בקטגוריות או שלבים אחרים`
                : hasActiveFilters
                  ? 'אפשר לאפס סינון או להוסיף מאכל מותאם אישית'
                  : 'תוכלו להוסיף אותו ידנית'}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {matchesOutsideFilter > 0 ? (
                <button
                  type="button"
                  onClick={clearFacetFiltersKeepSearch}
                  className="flex items-center gap-1.5 bg-brand-sage text-white px-4 py-2 rounded-lg font-bold text-xs shadow-soft"
                >
                  <RotateCcw size={14} />
                  הצגת {matchesOutsideFilter} התוצאות
                </button>
              ) : (
                hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="flex items-center gap-1.5 bg-white border border-brand-sand text-brand-olive px-4 py-2 rounded-lg font-bold text-xs shadow-soft hover:bg-brand-cream"
                  >
                    <RotateCcw size={14} />
                    איפוס סינון
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => setIsCreateFoodModalOpen(true)}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-lg font-bold text-xs shadow-soft ${
                  matchesOutsideFilter > 0
                    ? 'bg-white border border-brand-sand text-brand-olive hover:bg-brand-cream'
                    : 'bg-brand-sage text-white'
                }`}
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
            className="flex items-center gap-1.5 text-brand-sage font-bold py-2 px-4 rounded-lg border-2 border-dashed border-brand-sage/25 hover:border-brand-sage/45 hover:bg-brand-sage/5 transition-all text-xs"
          >
            <Plus size={15} strokeWidth={2.5} />
            הוספת מאכל מותאם אישית
          </button>
        </div>
      )}
    </div>
  );
};
