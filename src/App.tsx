import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { FoodProvider, useFoodContext } from './context';
import { CloudProvider } from './cloud/CloudProvider';
import { PremiumProvider, usePremium } from './premium/PremiumProvider';
import { isNativeApp } from './native/platform';
import { AllergyRisk, Category } from './types';
import { FoodModal } from './components/FoodModal';
import { GuidelinesModal } from './components/GuidelinesModal';
import { CreateFoodModal } from './components/CreateFoodModal';
import { QuickLogSheet } from './components/QuickLogSheet';
import { GrowthSheet } from './components/GrowthSheet';
import { OnboardingModal } from './components/OnboardingModal';
import { DisclaimerModal } from './components/DisclaimerModal';
import { hasAcceptedDisclaimer } from './data/legal';
import { reactionLabel } from './utils/gender';
import {
  HOME_HASH,
  NavOverlay,
  NavState,
  decideHistoryAction,
  hashToNav,
  navToHash,
  stackAfterPop,
} from './utils/navigation';
import { CalendarView } from './components/CalendarView';
import { DiaryTrendsCard } from './components/DiaryTrendsCard';
import { HomeView } from './components/HomeView';
import { FoodsView } from './components/FoodsView';
import { SettingsView } from './components/SettingsView';
import { isSameDay } from 'date-fns';
import { formatLocalDateHe, getBabyAge, parseLocalDate } from './utils/babyUtils';
import { checkAndTriggerDailyReminder } from './utils/reminderUtils';
import { Search, X, Home, Utensils, Calendar as CalendarIcon, Settings, ChevronLeft, Plus, ListFilter, AlertTriangle, TrendingUp } from 'lucide-react';

type ViewTab = 'home' | 'foods' | 'calendar' | 'settings';

const CATEGORY_ICONS: Record<Category, string> = {
  'ירקות': '🥦',
  'פירות': '🍎',
  'חלבונים': '🍗',
  'אלרגנים': '🥜',
  'דגנים': '🌾',
  'תיבול': '🌿',
};

const ONBOARDING_STORAGE_KEY = 'teimaliOnboardingCompleted';

const Dashboard = () => {
  const { foods, activeProfile, updateActiveProfile, storageError, clearStorageError } = useFoodContext();
  // Initial screen comes from the URL hash, so links like #/foods/food/f13 open directly.
  const [initialNav] = useState<NavState>(() =>
    hashToNav(typeof window !== 'undefined' ? window.location.hash : '')
  );
  const [activeTab, setActiveTab] = useState<ViewTab>(initialNav.tab);
  const [selectedCategory, setSelectedCategory] = useState<Category | 'הכל' | 'רגישויות'>('הכל');
  const [selectedStage, setSelectedStage] = useState<'all' | 1 | 2 | 3>('all');
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(initialNav.foodId);

  // Show welcoming onboarding only for brand-new users (no birthDate, no logged attempts, not already dismissed)
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      if (localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true') return false;
    } catch {
      return false;
    }
    const hasAnyAttempts = foods.some(f => f.attempts.length > 0);
    return !activeProfile?.birthDate && !hasAnyAttempts;
  });

  // Users who onboarded before the medical disclaimer existed see it once.
  const [needsDisclaimer, setNeedsDisclaimer] = useState<boolean>(() => !hasAcceptedDisclaimer());
  const showDisclaimer = needsDisclaimer && !showOnboarding;

  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 768 ? 'grid' : 'grid';
    }
    return 'grid';
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [isGuidelinesOpen, setIsGuidelinesOpen] = useState(initialNav.overlay === 'safety');
  const [isCreateFoodModalOpen, setIsCreateFoodModalOpen] = useState(initialNav.overlay === 'new-food');
  const premium = usePremium();
  // Adding foods that are not on the list is Premium; the paywall explains it first.
  const openCreateFood = () => {
    if (premium.requirePremium('customFood')) setIsCreateFoodModalOpen(true);
  };
  const [isQuickLogOpen, setIsQuickLogOpen] = useState(initialNav.overlay === 'quick-log');
  const [isGrowthOpen, setIsGrowthOpen] = useState(initialNav.overlay === 'growth');
  const [sortOrder, setSortOrder] = useState<
    'recommended' | 'name-asc' | 'name-desc' | 'status-tried' | 'status-untried' | 'completed'
  >('recommended');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<Date | null>(null);
  const [diarySortOrder, setDiarySortOrder] = useState<'desc' | 'asc'>('desc');
  const [isDiarySortMenuOpen, setIsDiarySortMenuOpen] = useState(false);
  const [diarySearchQuery, setDiarySearchQuery] = useState('');
  const [diaryDateRange, setDiaryDateRange] = useState<'all' | '7days' | '30days' | 'month'>('all');
  const [diarySubTab, setDiarySubTab] = useState<'log' | 'trends'>('log');
  const [progressListType, setProgressListType] = useState<'הושלם' | 'בתהליך' | null>(
    initialNav.overlay === 'list-done' ? 'הושלם' : initialNav.overlay === 'list-active' ? 'בתהליך' : null
  );
  const [progressListCategory, setProgressListCategory] = useState<Category | null>(null);

  // ---- Back-button aware navigation: every screen and sheet has a URL hash ----
  const navOverlay: NavOverlay = isGuidelinesOpen
    ? 'safety'
    : isCreateFoodModalOpen
      ? 'new-food'
      : progressListType === 'הושלם'
        ? 'list-done'
        : progressListType === 'בתהליך'
          ? 'list-active'
          : isQuickLogOpen
            ? 'quick-log'
            : isGrowthOpen
              ? 'growth'
              : null;
  const navHash = navToHash({ tab: activeTab, foodId: selectedFoodId, overlay: navOverlay });
  const historyStackRef = useRef<string[]>([]);

  const applyNavState = useCallback((state: NavState) => {
    setActiveTab(state.tab);
    setSelectedFoodId(state.foodId);
    setIsGuidelinesOpen(state.overlay === 'safety');
    setIsCreateFoodModalOpen(state.overlay === 'new-food');
    setIsQuickLogOpen(state.overlay === 'quick-log');
    setIsGrowthOpen(state.overlay === 'growth');
    setProgressListType(
      state.overlay === 'list-done' ? 'הושלם' : state.overlay === 'list-active' ? 'בתהליך' : null
    );
    if (state.overlay !== 'list-done' && state.overlay !== 'list-active') setProgressListCategory(null);
  }, []);

  // Back / Forward: read the hash and show that screen.
  useEffect(() => {
    const onPop = () => {
      const hash = window.location.hash || HOME_HASH;
      historyStackRef.current = stackAfterPop(historyStackRef.current, hash);
      applyNavState(hashToNav(hash));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [applyNavState]);

  // Screen changes: push, replace or go back in history to match.
  useEffect(() => {
    const stack = historyStackRef.current;
    if (stack.length === 0) {
      historyStackRef.current = [navHash];
      window.history.replaceState(window.history.state, '', navHash);
      return;
    }
    const action = decideHistoryAction(stack, navHash);
    if (action.type === 'push') {
      window.history.pushState(null, '', navHash);
      historyStackRef.current = [...stack, navHash];
    } else if (action.type === 'replace') {
      window.history.replaceState(window.history.state, '', navHash);
      historyStackRef.current = [...stack.slice(0, -1), navHash];
    } else if (action.type === 'back') {
      // The popstate handler updates the stack once the browser has moved.
      window.history.go(-action.steps);
    }
  }, [navHash]);

  const isAnyModalOpen =
    !!selectedFoodId ||
    isGuidelinesOpen ||
    isCreateFoodModalOpen ||
    isQuickLogOpen ||
    isGrowthOpen ||
    !!progressListType ||
    showOnboarding ||
    showDisclaimer;

  const completeOnboarding = (
    name: string,
    birthDate?: string,
    sex?: 'boy' | 'girl',
    health?: { gestationalWeeks?: number; allergyRisk?: AllergyRisk }
  ) => {
    updateActiveProfile({
      name,
      ...(birthDate ? { birthDate } : {}),
      ...(sex ? { sex } : {}),
      ...(health?.gestationalWeeks ? { gestationalWeeks: health.gestationalWeeks } : {}),
      ...(health?.allergyRisk ? { allergyRisk: health.allergyRisk } : {}),
    });
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    } catch {
      // Ignore
    }
    setShowOnboarding(false);
    setNeedsDisclaimer(false);
  };

  const skipOnboarding = () => {
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true');
    } catch {
      // Ignore
    }
    setShowOnboarding(false);
    setNeedsDisclaimer(false);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  // Lock page scroll behind sheets. `overflow: hidden` alone does not stop
  // scrolling on iOS Safari, so the body is pinned in place and restored after.
  useEffect(() => {
    if (!isAnyModalOpen) return;
    const scrollY = window.scrollY;
    const { style } = document.body;
    const previous = { position: style.position, top: style.top, width: style.width, overflow: style.overflow };
    style.position = 'fixed';
    style.top = `-${scrollY}px`;
    style.width = '100%';
    style.overflow = 'hidden';
    return () => {
      style.position = previous.position;
      style.top = previous.top;
      style.width = previous.width;
      style.overflow = previous.overflow;
      window.scrollTo(0, scrollY);
    };
  }, [isAnyModalOpen]);

  // Active PWA runtime reminder checker (fires local notification when reminder time arrives)
  useEffect(() => {
    // In the phone apps the reminder is a scheduled system notification instead.
    if (isNativeApp() || !activeProfile?.reminderEnabled || !activeProfile?.reminderTime) return;
    const runCheck = () => {
      checkAndTriggerDailyReminder(
        activeProfile.id,
        activeProfile.name,
        activeProfile.reminderEnabled,
        activeProfile.reminderTime,
        activeProfile.reminderType
      );
    };
    runCheck();
    const interval = setInterval(runCheck, 60_000);
    return () => clearInterval(interval);
  }, [
    activeProfile?.id,
    activeProfile?.name,
    activeProfile?.reminderEnabled,
    activeProfile?.reminderTime,
    activeProfile?.reminderType,
  ]);

  const selectedFood = selectedFoodId ? foods.find(f => f.id === selectedFoodId) || null : null;

  // Unfiltered attempts for calendar dots (so date-range filter never erases calendar dots!)
  const allUnfilteredAttempts = foods.flatMap(food =>
    food.attempts.map(attempt => ({
      ...attempt,
      foodName: food.name,
      foodIcon: food.icon,
      foodImage: food.image,
      foodId: food.id,
    }))
  );

  // Filtered attempts for diary list
  let filteredAttempts = [...allUnfilteredAttempts];

  if (diarySearchQuery.trim()) {
    const q = diarySearchQuery.trim().toLowerCase();
    filteredAttempts = filteredAttempts.filter(
      a =>
        a.foodName.toLowerCase().includes(q) ||
        a.reaction.toLowerCase().includes(q) ||
        a.amount.toLowerCase().includes(q) ||
        (a.notes && a.notes.toLowerCase().includes(q))
    );
  }

  if (diaryDateRange !== 'all') {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    filteredAttempts = filteredAttempts.filter(a => {
      const date = parseLocalDate(a.date);
      if (!date) return false;
      if (diaryDateRange === '7days') {
        const sevenDaysAgo = new Date(todayStart);
        sevenDaysAgo.setDate(todayStart.getDate() - 7);
        return date >= sevenDaysAgo;
      }
      if (diaryDateRange === '30days') {
        const thirtyDaysAgo = new Date(todayStart);
        thirtyDaysAgo.setDate(todayStart.getDate() - 30);
        return date >= thirtyDaysAgo;
      }
      if (diaryDateRange === 'month') {
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
      }
      return true;
    });
  }

  if (selectedCalendarDate) {
    filteredAttempts = filteredAttempts.filter(a => {
      const d = parseLocalDate(a.date);
      return d ? isSameDay(d, selectedCalendarDate) : false;
    });
  }

  filteredAttempts.sort((a, b) =>
    diarySortOrder === 'desc' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)
  );

  const hasDiaryFilter = diarySearchQuery.trim().length > 0 || diaryDateRange !== 'all' || !!selectedCalendarDate;

  const progressModalFoods = progressListType
    ? foods.filter(f => {
        if (f.status !== progressListType) return false;
        if (!progressListCategory) return true;
        if (progressListCategory === 'אלרגנים') return f.isAllergen || f.category === 'אלרגנים';
        return f.category === progressListCategory;
      })
    : [];

  return (
    <div className="min-h-screen bg-brand-cream font-sans pb-[calc(8rem+env(safe-area-inset-bottom))] text-brand-olive antialiased overflow-x-hidden" dir="rtl">
      {/* Storage Quota Warning Banner */}
      {storageError && (
        <div className="bg-red-600 text-white px-4 py-2.5 text-xs font-bold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0" />
            <span>{storageError}</span>
          </div>
          <button
            type="button"
            onClick={clearStorageError}
            aria-label="סגירת התראה"
            className="p-1 hover:bg-white/20 rounded"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Dynamic Header */}
      <header className="max-w-5xl mx-auto pt-[calc(1.25rem+env(safe-area-inset-top))] px-5 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <img src="/pwa-192x192.png" alt="טעימלי" className="w-7 h-7 rounded-lg shadow-soft border border-brand-sand/50" />
              <span className="text-xs font-extrabold text-brand-sage tracking-wide">טעימלי</span>
            </div>
            <h2 className="text-2xl font-serif font-bold text-brand-sage tracking-tight mt-1">
              {activeTab === 'home' && `היי, ${activeProfile?.name || 'התינוק/ת'}`}
              {activeTab === 'foods' && 'ספריית מזונות'}
              {activeTab === 'calendar' && 'היסטוריית טעימות'}
              {activeTab === 'settings' && 'הגדרות ופרופיל'}
            </h2>
            <p className="text-brand-olive/70 text-xs font-bold mt-0.5">
              {activeTab === 'home' &&
                (getBabyAge(activeProfile?.birthDate)
                  ? `${getBabyAge(activeProfile.birthDate)} • בואו נראה מה חדש`
                  : 'בואו נראה מה חדש היום')}
              {activeTab === 'foods' && `מתוך ${foods.length} מזונות במאגר`}
              {activeTab === 'calendar' && `${allUnfilteredAttempts.length} טעימות תועדו בסה"כ`}
              {activeTab === 'settings' && 'ניהול פרופיל, דוחות וגיבוי'}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {activeTab === 'foods' && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={openCreateFood}
                className="w-10 h-10 bg-brand-sage text-white rounded-lg flex items-center justify-center relative cursor-pointer shadow-soft border border-brand-sage transition-all"
                title="הוספת מאכל חדש"
                aria-label="הוספת מאכל חדש"
              >
                <Plus size={18} strokeWidth={2.5} />
              </motion.button>
            )}

            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              aria-label="מעבר להגדרות פרופיל"
              className="w-10 h-10 bg-white rounded-lg flex items-center justify-center relative cursor-pointer overflow-hidden border border-brand-sand/50 shadow-soft"
              onClick={() => setActiveTab('settings')}
            >
              {activeProfile?.avatar ? (
                <img src={activeProfile.avatar} alt={activeProfile.name} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xl">👶</span>
              )}
            </motion.button>
          </div>
        </div>
      </header>

      <main className={`max-w-5xl mx-auto px-4 pb-4 ${isAnyModalOpen ? 'pointer-events-none' : ''}`}>
        {/* HOME VIEW */}
        {activeTab === 'home' && (
          <HomeView
            setSelectedCategory={setSelectedCategory}
            setActiveTab={setActiveTab}
            setProgressListType={setProgressListType}
            setProgressListCategory={setProgressListCategory}
            setSelectedFoodId={setSelectedFoodId}
            setIsGuidelinesOpen={setIsGuidelinesOpen}
            onOpenGrowth={() => setIsGrowthOpen(true)}
          />
        )}

        {/* FOODS VIEW */}
        {activeTab === 'foods' && (
          <FoodsView
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            sortOrder={sortOrder}
            setSortOrder={setSortOrder}
            viewMode={viewMode}
            setViewMode={setViewMode}
            selectedCategory={selectedCategory}
            setSelectedCategory={setSelectedCategory}
            selectedStage={selectedStage}
            setSelectedStage={setSelectedStage}
            setSelectedFoodId={setSelectedFoodId}
            setIsCreateFoodModalOpen={open => (open ? openCreateFood() : setIsCreateFoodModalOpen(false))}
            setIsGuidelinesOpen={setIsGuidelinesOpen}
          />
        )}

        {/* CALENDAR VIEW */}
        {activeTab === 'calendar' && (
          <div className="flex flex-col gap-4 duration-500">
            {/* 2-Tab Segmented Switcher: Log vs Trends */}
            <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-xl border border-brand-sand/50 shadow-soft">
              <button
                type="button"
                onClick={() => setDiarySubTab('log')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                  diarySubTab === 'log'
                    ? 'bg-brand-sage text-white shadow-soft'
                    : 'text-brand-olive/70 hover:text-brand-olive hover:bg-brand-cream/60'
                }`}
              >
                <CalendarIcon size={14} />
                <span>לוח שנה ויומן</span>
              </button>
              <button
                type="button"
                onClick={() => setDiarySubTab('trends')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                  diarySubTab === 'trends'
                    ? 'bg-brand-sage text-white shadow-soft'
                    : 'text-brand-olive/70 hover:text-brand-olive hover:bg-brand-cream/60'
                }`}
              >
                <TrendingUp size={14} />
                <span>מגמות ומועדפים</span>
              </button>
            </div>

            {diarySubTab === 'trends' ? (
              <DiaryTrendsCard onSelectFood={(id) => setSelectedFoodId(id)} />
            ) : (
              <>
                <CalendarView
                  attempts={allUnfilteredAttempts}
                  selectedDate={selectedCalendarDate}
                  onDateSelect={setSelectedCalendarDate}
                />

                {/* Search & Full-Visibility 4-Column Date Range Grid (No Swiping Needed) */}
                <div className="flex flex-col gap-2.5">
                  <div className="relative">
                    <Search size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-brand-olive/70" />
                    <input
                      type="text"
                      placeholder="חיפוש ביומן (שם מאכל, תגובה, הערות...)"
                      value={diarySearchQuery}
                      onChange={(e) => setDiarySearchQuery(e.target.value)}
                      className="w-full bg-white border border-brand-sand rounded-lg pr-9 pl-9 py-2 text-xs font-semibold text-brand-olive shadow-soft focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage/30 outline-none transition-all placeholder:text-brand-olive/55"
                    />
                    {diarySearchQuery && (
                      <button
                        type="button"
                        onClick={() => setDiarySearchQuery('')}
                        aria-label="ניקוי חיפוש ביומן"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-brand-olive/70 hover:text-brand-olive"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="סינון לפי טווח זמנים">
                    {[
                      { id: 'all', label: 'כל הזמן' },
                      { id: '7days', label: '7 ימים' },
                      { id: '30days', label: '30 ימים' },
                      { id: 'month', label: 'החודש' },
                    ].map((range) => (
                      <button
                        key={range.id}
                        type="button"
                        onClick={() => setDiaryDateRange(range.id as 'all' | '7days' | '30days' | 'month')}
                        className={`py-2 px-1 rounded-lg text-xs font-bold text-center transition-all border ${
                          diaryDateRange === range.id
                            ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                            : 'bg-white text-brand-olive/70 border-brand-sand/50 hover:bg-brand-cream'
                        }`}
                      >
                        {range.label}
                      </button>
                    ))}
                  </div>
                </div>

                {allUnfilteredAttempts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-14 text-center">
                    <div className="w-14 h-14 bg-white border border-brand-sand/50 rounded-xl flex items-center justify-center mb-3 shadow-soft">
                      <CalendarIcon size={22} strokeWidth={1.5} className="text-brand-olive/70" />
                    </div>
                    <h2 className="text-base font-serif font-bold text-brand-olive">היומן עדיין ריק</h2>
                    <p className="text-xs text-brand-olive/70 mt-1">התחילו להוסיף טעימות כדי לראות אותן כאן</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex justify-between items-center px-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-brand-olive/70">
                          {selectedCalendarDate
                            ? `טעימות מהתאריך ${selectedCalendarDate.toLocaleDateString('he-IL')}`
                            : `מציג ${filteredAttempts.length} טעימות`}
                        </h4>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setIsDiarySortMenuOpen(!isDiarySortMenuOpen)}
                            aria-label="מיון יומן"
                            className={`p-1.5 rounded transition-all ${
                              isDiarySortMenuOpen ? 'bg-brand-sage text-white shadow-soft' : 'text-brand-olive/70 hover:bg-brand-cream'
                            }`}
                          >
                            <ListFilter size={15} />
                          </button>
                          <AnimatePresence>
                            {isDiarySortMenuOpen && (
                              <>
                                <div className="fixed inset-0 z-40" onClick={() => setIsDiarySortMenuOpen(false)} />
                                <motion.div
                                  initial={{ opacity: 0, y: 5, scale: 0.98 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  exit={{ opacity: 0, y: 5, scale: 0.98 }}
                                  className="absolute right-0 top-full mt-2 w-40 bg-white rounded-lg shadow-xl border border-brand-sand z-50 p-1 overflow-hidden"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDiarySortOrder('desc');
                                      setIsDiarySortMenuOpen(false);
                                    }}
                                    className={`w-full text-right px-3 py-2 text-xs font-bold rounded transition-colors flex items-center justify-between ${
                                      diarySortOrder === 'desc' ? 'bg-brand-cream text-brand-sage' : 'text-brand-olive/70 hover:bg-brand-cream'
                                    }`}
                                  >
                                    <span>הכי חדש תחילה</span>
                                    {diarySortOrder === 'desc' && <div className="w-1.5 h-1.5 rounded-full bg-brand-sage" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDiarySortOrder('asc');
                                      setIsDiarySortMenuOpen(false);
                                    }}
                                    className={`w-full text-right px-3 py-2 text-xs font-bold rounded transition-colors flex items-center justify-between ${
                                      diarySortOrder === 'asc' ? 'bg-brand-cream text-brand-sage' : 'text-brand-olive/70 hover:bg-brand-cream'
                                    }`}
                                  >
                                    <span>הכי ישן תחילה</span>
                                    {diarySortOrder === 'asc' && <div className="w-1.5 h-1.5 rounded-full bg-brand-sage" />}
                                  </button>
                                </motion.div>
                              </>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                      {hasDiaryFilter && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCalendarDate(null);
                            setDiarySearchQuery('');
                            setDiaryDateRange('all');
                          }}
                          className="text-xs font-bold text-brand-sage bg-brand-cream border border-brand-sand/60 px-2.5 py-1 rounded-lg hover:bg-brand-sand/40 transition-colors"
                        >
                          ניקוי סינון
                        </button>
                      )}
                    </div>

                    {filteredAttempts.length > 0 ? (
                      filteredAttempts.map((attempt) => (
                        <button
                          key={attempt.id}
                          type="button"
                          onClick={() => setSelectedFoodId(attempt.foodId)}
                          className="bg-white rounded-xl p-3 border border-brand-sand/40 shadow-soft flex items-center gap-3 relative overflow-hidden cursor-pointer active:scale-[0.99] transition-all text-right w-full"
                        >
                          <div className="w-11 h-11 bg-brand-cream rounded-lg overflow-hidden flex items-center justify-center text-xl shrink-0 border border-brand-sand/40">
                            {attempt.foodImage ? (
                              <img src={attempt.foodImage} alt={attempt.foodName} loading="lazy" className="w-full h-full object-cover" />
                            ) : (
                              attempt.foodIcon
                            )}
                          </div>
                          <div className="flex flex-col flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-0.5 gap-2">
                              <span className="font-bold text-brand-olive truncate text-sm">{attempt.foodName}</span>
                              <span className="text-xs font-bold text-brand-olive/70 shrink-0">
                                {formatLocalDateHe(attempt.date)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-xs font-bold px-2 py-0.5 rounded ${
                                  attempt.reaction === 'אהב/ה'
                                    ? 'bg-brand-on-primary-container text-brand-sage'
                                    : attempt.reaction === 'תגובה אלרגית'
                                      ? 'bg-red-100 text-red-700'
                                      : attempt.reaction === 'סירב/ה'
                                        ? 'bg-amber-50 text-amber-800'
                                        : 'bg-brand-sand text-brand-olive/70'
                                }`}
                              >
                                {reactionLabel(attempt.reaction, activeProfile?.sex)}
                              </span>
                              <span className="text-xs font-bold text-brand-olive/70">{attempt.amount}</span>
                              {attempt.photo && (
                                <>
                                  <span className="text-brand-sand">•</span>
                                  <span className="text-xs font-bold text-brand-sage" title="יש תמונה">
                                    📸
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <div
                            className={`absolute right-0 top-0 bottom-0 w-1 ${
                              attempt.reaction === 'אהב/ה'
                                ? 'bg-brand-sage'
                                : attempt.reaction === 'תגובה אלרגית'
                                  ? 'bg-red-600'
                                  : attempt.reaction === 'סירב/ה'
                                    ? 'bg-amber-400'
                                    : 'bg-brand-sand'
                            }`}
                          />
                        </button>
                      ))
                    ) : (
                      <div className="bg-white rounded-xl border border-brand-sand/50 p-8 flex flex-col items-center text-center gap-2 shadow-soft">
                        <span className="text-2xl">🔎</span>
                        <p className="text-sm font-bold text-brand-olive">לא נמצאו טעימות לסינון שבחרתם</p>
                        <p className="text-xs text-brand-olive/70">נסו לבחור תאריך אחר או לנקות את הסינון</p>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* SETTINGS VIEW */}
        {activeTab === 'settings' && <SettingsView setIsGuidelinesOpen={setIsGuidelinesOpen} />}
      </main>

      {/* Bottom Navbar — Visible labels on all tabs for clarity */}
      <nav
        aria-label="ניווט ראשי"
        className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[92%] max-w-md bg-white/95 backdrop-blur-md border border-brand-sand/70 shadow-[0_8px_30px_rgba(62,62,62,0.1)] rounded-full p-1.5 flex items-center justify-between z-[100]"
      >
        {[
          { id: 'home', icon: Home, label: 'בית' },
          { id: 'foods', icon: Utensils, label: 'מזונות' },
          { id: 'quick-log', icon: Plus, label: 'תיעוד' },
          { id: 'calendar', icon: CalendarIcon, label: 'יומן' },
          { id: 'settings', icon: Settings, label: 'פרופיל' },
        ].map((tab) => tab.id === 'quick-log' ? (
          <button
            key={tab.id}
            type="button"
            onClick={() => setIsQuickLogOpen(true)}
            aria-label="תיעוד טעימה מהיר"
            className="flex-1 flex flex-col items-center justify-center"
          >
            <span className="w-11 h-11 -mt-1 rounded-full bg-brand-sage text-white flex items-center justify-center shadow-soft active:scale-95 transition-transform">
              <Plus size={22} strokeWidth={2.75} />
            </span>
          </button>
        ) : (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as ViewTab)}
            className={`flex-1 flex flex-col items-center justify-center py-2 rounded-full transition-all relative group ${
              activeTab === tab.id ? 'text-brand-sage font-bold' : 'text-brand-olive/70 hover:text-brand-sage'
            }`}
          >
            <tab.icon size={18} strokeWidth={activeTab === tab.id ? 2.5 : 2} />
            <span className={`text-xs mt-0.5 transition-all ${activeTab === tab.id ? 'font-extrabold' : 'font-semibold'}`}>
              {tab.label}
            </span>
            {activeTab === tab.id && (
              <motion.div
                layoutId="nav-active"
                className="absolute inset-0 bg-brand-cream border border-brand-sand/50 -z-10 rounded-full"
                transition={{ type: 'spring', bounce: 0.2, duration: 0.45 }}
              />
            )}
          </button>
        ))}
      </nav>

      <AnimatePresence>
        {showOnboarding && (
          <OnboardingModal
            initialName={activeProfile?.name}
            onComplete={completeOnboarding}
            onSkip={skipOnboarding}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDisclaimer && <DisclaimerModal onAccept={() => setNeedsDisclaimer(false)} />}
      </AnimatePresence>

      <AnimatePresence>
        {selectedFood && <FoodModal food={selectedFood} onClose={() => setSelectedFoodId(null)} />}
      </AnimatePresence>

      <AnimatePresence>
        {isGuidelinesOpen && <GuidelinesModal onClose={() => setIsGuidelinesOpen(false)} />}
      </AnimatePresence>

      <AnimatePresence>
        {isCreateFoodModalOpen && <CreateFoodModal onClose={() => setIsCreateFoodModalOpen(false)} />}
      </AnimatePresence>

      <AnimatePresence>
        {isQuickLogOpen && (
          <QuickLogSheet
            onClose={() => setIsQuickLogOpen(false)}
            onOpenFood={(foodId) => {
              setIsQuickLogOpen(false);
              setSelectedFoodId(foodId);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{isGrowthOpen && <GrowthSheet onClose={() => setIsGrowthOpen(false)} />}</AnimatePresence>

      <AnimatePresence>
        {progressListType && (
          <div
            className="fixed inset-0 z-[150] flex items-center justify-center bg-brand-olive/30 backdrop-blur-sm overflow-x-hidden overflow-y-auto overscroll-none duration-300"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setProgressListType(null);
                setProgressListCategory(null);
              }
            }}
            dir="rtl"
          >
            <motion.div
              initial={{ scale: 0.98, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.98, opacity: 0, y: 5 }}
              className="bg-white w-full max-w-md rounded-xl shadow-xl flex flex-col max-h-[75dvh] relative z-10 overflow-hidden border border-brand-sand/50 m-4 touch-pan-y"
            >
              <div className="px-5 py-3.5 flex justify-between items-center bg-white border-b border-brand-sand/40 select-none">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-brand-cream rounded-lg flex items-center justify-center text-lg shadow-soft border border-brand-sand/30">
                    {progressListCategory
                      ? CATEGORY_ICONS[progressListCategory]
                      : progressListType === 'הושלם'
                        ? '🏆'
                        : '⏳'}
                  </div>
                  <div>
                    <h3 className="text-base font-serif font-bold text-brand-olive leading-none mb-1">
                      {progressListCategory
                        ? `${progressListType}: ${progressListCategory}`
                        : progressListType === 'הושלם'
                          ? 'מזונות שהושלמו'
                          : 'מזונות בתהליך'}
                    </h3>
                    <p className="text-xs font-bold text-brand-olive/70">
                      {progressModalFoods.length} מזונות ברשימה
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="סגירה"
                  onClick={() => {
                    setProgressListType(null);
                    setProgressListCategory(null);
                  }}
                  className="w-8 h-8 flex items-center justify-center text-brand-olive/70 hover:text-brand-olive transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                <div className="flex flex-col gap-2.5">
                  {progressModalFoods.length > 0 ? (
                    progressModalFoods.map(food => (
                      <button
                        key={food.id}
                        type="button"
                        onClick={() => {
                          setSelectedFoodId(food.id);
                          setProgressListType(null);
                          setProgressListCategory(null);
                        }}
                        className="bg-brand-cream/20 rounded-lg p-3 border border-brand-sand/40 shadow-soft flex items-center gap-3 hover:border-brand-sage/40 transition-all cursor-pointer active:scale-[0.99] text-right w-full"
                      >
                        <div className="w-10 h-10 bg-white rounded-lg overflow-hidden border border-brand-sand/50 flex items-center justify-center text-xl shrink-0">
                          {food.image ? (
                            <img src={food.image} alt={food.name} loading="lazy" className="w-full h-full object-cover" />
                          ) : (
                            food.icon
                          )}
                        </div>
                        <div className="flex flex-col flex-1 min-w-0">
                          <span className="font-serif font-bold text-brand-olive text-sm leading-tight truncate">
                            {food.name}
                          </span>
                          <span className="text-xs font-bold text-brand-olive/70">{food.category}</span>
                        </div>
                        <ChevronLeft size={14} className="text-brand-sage shrink-0" />
                      </button>
                    ))
                  ) : (
                    <div className="py-12 flex flex-col items-center justify-center text-center opacity-40">
                      <span className="text-4xl mb-3">🍃</span>
                      <p className="font-bold text-xs text-brand-olive">אין פריטים ברשימה זו עדיין</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <FoodProvider>
        <PremiumProvider>
          <CloudProvider>
            <Dashboard />
          </CloudProvider>
        </PremiumProvider>
      </FoodProvider>
    </MotionConfig>
  );
}
