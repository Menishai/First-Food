import React, { Suspense, lazy, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { FoodProvider, useFoodContext } from './context';
import { CloudProvider } from './cloud/CloudProvider';
import { PremiumProvider } from './premium/PremiumProvider';
import { isNativeApp } from './native/platform';
import { reconcileNativeNotifications } from './native/notifications';
import { AllergyRisk, Category } from './types';
import { QuickLogSheet } from './components/QuickLogSheet';
import { loadAllergenWatches, type AllergenWatchEntry } from './utils/allergenWatch';
import { OnboardingModal } from './components/OnboardingModal';
import { DisclaimerModal } from './components/DisclaimerModal';
import { hasAcceptedDisclaimer } from './data/legal';
import { babyNoun, reactionLabel } from './utils/gender';
import { countEatenExposures, REQUIRED_EXPOSURES } from './utils/security';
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
import { HomeView } from './components/HomeView';
import { FoodsView, FoodSortOrder, FoodStatusFilter } from './components/FoodsView';
import { useModalA11y } from './hooks/useModalA11y';
import { isSameDay } from 'date-fns';
import { formatLocalDateHe, getBabyAge, getLocalDateString, parseLocalDate } from './utils/babyUtils';
import { checkAndTriggerWebReminders } from './utils/reminderUtils';
import {
  Search,
  X,
  Home,
  Utensils,
  Calendar as CalendarIcon,
  CalendarDays,
  Settings,
  ChevronLeft,
  Plus,
  ListFilter,
  AlertTriangle,
  TrendingUp,
  RotateCcw,
} from 'lucide-react';

// Code-split heavy views and modals so foodDetails (~150 kB), recharts (~350 kB),
// ZIP/PDF tools, and secondary modals stay completely out of the initial boot bundle.
const DiaryTrendsCard = lazy(() =>
  import('./components/DiaryTrendsCard').then(m => ({ default: m.DiaryTrendsCard }))
);
const WeeklyPlannerCard = lazy(() =>
  import('./components/WeeklyPlannerCard').then(m => ({ default: m.WeeklyPlannerCard }))
);
const FoodModal = lazy(() =>
  import('./components/FoodModal').then(m => ({ default: m.FoodModal }))
);
const MealLogModal = lazy(() =>
  import('./components/MealLogModal').then(m => ({ default: m.MealLogModal }))
);
const GuidelinesModal = lazy(() =>
  import('./components/GuidelinesModal').then(m => ({ default: m.GuidelinesModal }))
);
const CreateFoodModal = lazy(() =>
  import('./components/CreateFoodModal').then(m => ({ default: m.CreateFoodModal }))
);
const NotificationsModal = lazy(() =>
  import('./components/NotificationsModal').then(m => ({ default: m.NotificationsModal }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then(m => ({ default: m.SettingsView }))
);

type ViewTab = 'home' | 'foods' | 'calendar' | 'settings';
type ProgressListKind = 'הושלם' | 'בתהליך' | 'רגישות/תגובה' | null;

interface FoodModalLaunchOptions {
  initialTab?: 'details' | 'form' | 'history';
  focusAttemptId?: string;
  autoEditReaction?: boolean;
}

const CATEGORY_ICONS: Record<Category, string> = {
  'ירקות': '🥦',
  'פירות': '🍎',
  'חלבונים': '🍗',
  'אלרגנים': '🥜',
  'דגנים': '🌾',
  'תיבול': '🌿',
};

const ONBOARDING_STORAGE_KEY = 'teimaliOnboardingCompleted';

const DATE_RANGE_LABELS: Record<'all' | '7days' | '30days' | 'month', string> = {
  all: 'כל הזמן',
  '7days': '7 ימים',
  '30days': '30 ימים',
  month: 'החודש',
};

const formatDiaryDayHeading = (isoDate: string, todayStr: string, yesterdayStr: string): string => {
  if (isoDate === todayStr) return `היום · ${formatLocalDateHe(isoDate)}`;
  if (isoDate === yesterdayStr) return `אתמול · ${formatLocalDateHe(isoDate)}`;
  return formatLocalDateHe(isoDate);
};

const getParentGreeting = (hour = new Date().getHours()): string => {
  if (hour >= 5 && hour < 12) return 'בוקר טוב!';
  if (hour >= 12 && hour < 17) return 'צהריים טובים!';
  if (hour >= 17 && hour < 21) return 'ערב טוב!';
  return 'לילה טוב!';
};

const Dashboard = () => {
  const {
    profiles,
    foods,
    activeProfile,
    updateActiveProfile,
    markFoodsIntroducedPrior,
    storageError,
    clearStorageError,
  } = useFoodContext();

  // Initial screen comes from the URL hash, so links like #/foods/food/f13 open directly.
  const [initialNav] = useState<NavState>(() =>
    hashToNav(typeof window !== 'undefined' ? window.location.hash : '')
  );
  const [activeTab, setActiveTab] = useState<ViewTab>(initialNav.tab);
  const [selectedCategory, setSelectedCategory] = useState<Category | 'הכל'>('הכל');
  const [selectedStage, setSelectedStage] = useState<'all' | 1 | 2 | 3>('all');
  const [selectedStatus, setSelectedStatus] = useState<FoodStatusFilter>('all');
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(initialNav.foodId);
  const [foodModalOptions, setFoodModalOptions] = useState<FoodModalLaunchOptions>({});

  const openFoodModal = useCallback((foodId: string | null, options: FoodModalLaunchOptions = {}) => {
    setFoodModalOptions(foodId ? options : {});
    setSelectedFoodId(foodId);
  }, []);

  // Show welcoming onboarding only for brand-new users (no birthDate, no logged attempts, not already dismissed)
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      if (localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true') return false;
    } catch {
      return false;
    }
    const hasAnyAttempts = foods.some(f => f.attempts.length > 0 || f.introducedPrior);
    return !activeProfile?.birthDate && !hasAnyAttempts;
  });

  // Users who onboarded before the medical disclaimer existed see it once.
  const [needsDisclaimer, setNeedsDisclaimer] = useState<boolean>(() => !hasAcceptedDisclaimer());
  const showDisclaimer = needsDisclaimer && !showOnboarding;

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [searchQuery, setSearchQuery] = useState('');
  const [isGuidelinesOpen, setIsGuidelinesOpen] = useState(initialNav.overlay === 'safety');
  const [isCreateFoodModalOpen, setIsCreateFoodModalOpen] = useState(initialNav.overlay === 'new-food');
  const [isQuickLogOpen, setIsQuickLogOpen] = useState(initialNav.overlay === 'quick-log');
  const [isMealLogOpen, setIsMealLogOpen] = useState(initialNav.overlay === 'meal-log');
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(initialNav.overlay === 'notifications');
  const [sortOrder, setSortOrder] = useState<FoodSortOrder>('recommended');
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<Date | null>(null);
  const [diarySortOrder, setDiarySortOrder] = useState<'desc' | 'asc'>('desc');
  const [isDiarySortMenuOpen, setIsDiarySortMenuOpen] = useState(false);
  const [isDiarySearchOpen, setIsDiarySearchOpen] = useState(false);
  const [diarySearchQuery, setDiarySearchQuery] = useState('');
  const [diaryDateRange, setDiaryDateRange] = useState<'all' | '7days' | '30days' | 'month'>('all');
  const [diarySubTab, setDiarySubTab] = useState<'log' | 'trends' | 'planner'>('log');
  const [progressListType, setProgressListType] = useState<ProgressListKind>(
    initialNav.overlay === 'list-done'
      ? 'הושלם'
      : initialNav.overlay === 'list-active'
        ? 'בתהליך'
        : initialNav.overlay === 'list-sensitive'
          ? 'רגישות/תגובה'
          : null
  );
  const [progressListCategory, setProgressListCategory] = useState<Category | null>(null);

  const progressModalRef = useRef<HTMLDivElement>(null);
  const closeProgressModal = useCallback(() => {
    setProgressListType(null);
    setProgressListCategory(null);
  }, []);
  useModalA11y(progressModalRef, closeProgressModal, Boolean(progressListType));

  // ---- Back-button aware navigation: every screen and sheet has a URL hash ----
  const navOverlay: NavOverlay = isGuidelinesOpen
    ? 'safety'
    : isCreateFoodModalOpen
      ? 'new-food'
      : isMealLogOpen
        ? 'meal-log'
        : isNotificationsOpen
          ? 'notifications'
          : progressListType === 'הושלם'
            ? 'list-done'
            : progressListType === 'בתהליך'
              ? 'list-active'
              : progressListType === 'רגישות/תגובה'
                ? 'list-sensitive'
                : isQuickLogOpen
                  ? 'quick-log'
                  : null;
  const navHash = navToHash({ tab: activeTab, foodId: selectedFoodId, overlay: navOverlay });
  const historyStackRef = useRef<string[]>([]);

  const applyNavState = useCallback((state: NavState) => {
    setActiveTab(state.tab);
    setSelectedFoodId(state.foodId);
    if (!state.foodId) setFoodModalOptions({});
    setIsGuidelinesOpen(state.overlay === 'safety');
    setIsCreateFoodModalOpen(state.overlay === 'new-food');
    setIsQuickLogOpen(state.overlay === 'quick-log');
    setIsMealLogOpen(state.overlay === 'meal-log');
    setIsNotificationsOpen(state.overlay === 'notifications');
    setProgressListType(
      state.overlay === 'list-done'
        ? 'הושלם'
        : state.overlay === 'list-active'
          ? 'בתהליך'
          : state.overlay === 'list-sensitive'
            ? 'רגישות/תגובה'
            : null
    );
    if (
      state.overlay !== 'list-done' &&
      state.overlay !== 'list-active' &&
      state.overlay !== 'list-sensitive'
    ) {
      setProgressListCategory(null);
    }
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
    isMealLogOpen ||
    isNotificationsOpen ||
    !!progressListType ||
    showOnboarding ||
    showDisclaimer;

  const handleReportWatchReaction = useCallback(
    (watch: AllergenWatchEntry) => {
      const targetFood = foods.find(f => f.id === watch.foodId);
      const hasAttempt = targetFood?.attempts.some(a => a.id === watch.attemptId);
      if (hasAttempt) {
        openFoodModal(watch.foodId, {
          initialTab: 'history',
          focusAttemptId: watch.attemptId,
          autoEditReaction: true,
        });
      } else {
        openFoodModal(watch.foodId, { initialTab: 'form' });
      }
    },
    [foods, openFoodModal]
  );

  const completeOnboarding = (
    name: string,
    birthDate?: string,
    sex?: 'boy' | 'girl',
    health?: { gestationalWeeks?: number; earlyIronPrescribed?: boolean; allergyRisk?: AllergyRisk },
    alreadyEatenFoodIds?: string[]
  ) => {
    updateActiveProfile({
      name,
      ...(birthDate ? { birthDate } : {}),
      ...(sex ? { sex } : {}),
      ...(health?.gestationalWeeks ? { gestationalWeeks: health.gestationalWeeks } : {}),
      ...(health?.earlyIronPrescribed ? { earlyIronPrescribed: true } : {}),
      ...(health?.allergyRisk ? { allergyRisk: health.allergyRisk } : {}),
    });
    if (alreadyEatenFoodIds && alreadyEatenFoodIds.length > 0) {
      markFoodsIntroducedPrior(alreadyEatenFoodIds);
    }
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

  // Active PWA runtime reminder checker (fires browser notifications for supplements + daily feeding while open)
  useEffect(() => {
    if (isNativeApp() || profiles.length === 0) return;
    const runCheck = () => {
      for (const p of profiles) {
        checkAndTriggerWebReminders(p);
      }
    };
    runCheck();
    const interval = setInterval(runCheck, 60_000);
    return () => clearInterval(interval);
  }, [profiles]);

  // Native iOS/Android rolling notification reconciler: refreshes the up-to-14-day schedule
  // on startup, on every state/cloud-sync change (supplementLog, birthDate, prefs), and on app resume.
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;

  useEffect(() => {
    if (!isNativeApp()) return;
    const timer = setTimeout(() => {
      const activeWatchIds = new Set(loadAllergenWatches().map(w => w.notificationId));
      void reconcileNativeNotifications(profiles, activeWatchIds);
    }, 400);
    return () => clearTimeout(timer);
  }, [profiles]);

  useEffect(() => {
    if (!isNativeApp()) return;
    const onResume = () => {
      const activeWatchIds = new Set(loadAllergenWatches().map(w => w.notificationId));
      void reconcileNativeNotifications(profilesRef.current, activeWatchIds);
    };
    window.addEventListener('teimali:app-resume', onResume);
    return () => window.removeEventListener('teimali:app-resume', onResume);
  }, []);

  const selectedFood = selectedFoodId ? foods.find(f => f.id === selectedFoodId) || null : null;

  // Unfiltered attempts for calendar dots (so date-range filter never erases calendar dots!)
  const allUnfilteredAttempts = useMemo(
    () =>
      foods.flatMap(food =>
        food.attempts.map(attempt => ({
          ...attempt,
          foodName: food.name,
          foodIcon: food.icon,
          foodImage: food.image,
          foodId: food.id,
        }))
      ),
    [foods]
  );

  // Filtered & sorted attempts for diary list
  const filteredAttempts = useMemo(() => {
    let list = [...allUnfilteredAttempts];

    if (diarySearchQuery.trim()) {
      const q = diarySearchQuery.trim().toLowerCase();
      list = list.filter(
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
      list = list.filter(a => {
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
      list = list.filter(a => {
        const d = parseLocalDate(a.date);
        return d ? isSameDay(d, selectedCalendarDate) : false;
      });
    }

    list.sort((a, b) =>
      diarySortOrder === 'desc'
        ? b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '')
        : a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '')
    );

    return list;
  }, [allUnfilteredAttempts, diarySearchQuery, diaryDateRange, selectedCalendarDate, diarySortOrder]);

  // Group filtered attempts by date (`YYYY-MM-DD`) so long diaries stay compact and scannable.
  const groupedDiaryDays = useMemo(() => {
    const groups: { date: string; entries: typeof filteredAttempts }[] = [];
    for (const entry of filteredAttempts) {
      const last = groups[groups.length - 1];
      if (last && last.date === entry.date) {
        last.entries.push(entry);
      } else {
        groups.push({ date: entry.date, entries: [entry] });
      }
    }
    return groups;
  }, [filteredAttempts]);

  const todayStr = getLocalDateString();
  const yesterdayStr = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return getLocalDateString(d);
  })();

  const hasDiaryFilter = diarySearchQuery.trim().length > 0 || diaryDateRange !== 'all' || !!selectedCalendarDate;

  const progressModalFoods = progressListType
    ? foods.filter(f => {
        if (f.status !== progressListType) return false;
        if (!progressListCategory) return true;
        if (progressListCategory === 'אלרגנים') return f.isAllergen || f.category === 'אלרגנים';
        return f.category === progressListCategory;
      })
    : [];

  const contentMaxWidth = activeTab === 'foods' ? 'max-w-5xl' : 'max-w-2xl';
  const babyAgeLabel = getBabyAge(activeProfile?.birthDate, activeProfile?.sex);
  const babyDisplayName = activeProfile?.name?.trim() || babyNoun(activeProfile?.sex);

  return (
    <div
      className="min-h-screen bg-brand-cream font-sans pb-[calc(8rem+env(safe-area-inset-bottom))] text-brand-olive antialiased overflow-x-hidden"
      dir="rtl"
    >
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
            className="p-1.5 hover:bg-white/20 rounded"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Dynamic Header */}
      <header className={`${contentMaxWidth} mx-auto pt-[calc(1.25rem+env(safe-area-inset-top))] px-5 mb-4`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <img
                src="/pwa-192x192.png"
                alt="טעימלי"
                className="w-7 h-7 rounded-lg shadow-soft border border-brand-sand/50 shrink-0"
              />
              <span className="text-xs font-extrabold text-brand-sage tracking-wide">טעימלי</span>
            </div>
            <h1 className="text-2xl font-serif font-bold text-brand-sage tracking-tight mt-1 truncate">
              {activeTab === 'home' && getParentGreeting()}
              {activeTab === 'foods' && 'ספריית מזונות'}
              {activeTab === 'calendar' && 'היסטוריית טעימות'}
              {activeTab === 'settings' && 'הגדרות ופרופיל'}
            </h1>
            <p className="text-brand-olive/75 text-xs font-bold mt-0.5">
              {activeTab === 'home' &&
                (babyAgeLabel ? `${babyDisplayName} · ${babyAgeLabel}` : babyDisplayName)}
              {activeTab === 'foods' && `מתוך ${foods.length} מזונות במאגר`}
              {activeTab === 'calendar' && `${allUnfilteredAttempts.length} טעימות תועדו בסה"כ`}
              {activeTab === 'settings' && 'ניהול פרופיל, דוחות וגיבוי'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeTab === 'foods' && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setIsCreateFoodModalOpen(true)}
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

      <main className={`${contentMaxWidth} mx-auto px-4 pb-4 ${isAnyModalOpen ? 'pointer-events-none' : ''}`}>
        {/* HOME VIEW */}
        {activeTab === 'home' && (
          <HomeView
            setSelectedCategory={setSelectedCategory}
            setActiveTab={setActiveTab}
            setProgressListType={setProgressListType}
            setProgressListCategory={setProgressListCategory}
            setSelectedFoodId={(id) => openFoodModal(id)}
            setIsGuidelinesOpen={setIsGuidelinesOpen}
            onOpenPlanner={() => {
              setDiarySubTab('planner');
              setActiveTab('calendar');
            }}
            onOpenNotifications={() => setIsNotificationsOpen(true)}
            onReportWatchReaction={handleReportWatchReaction}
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
            selectedStatus={selectedStatus}
            setSelectedStatus={setSelectedStatus}
            setSelectedFoodId={(id) => openFoodModal(id)}
            setIsCreateFoodModalOpen={setIsCreateFoodModalOpen}
            setIsGuidelinesOpen={setIsGuidelinesOpen}
          />
        )}

        {/* CALENDAR VIEW */}
        {activeTab === 'calendar' && (
          <div className="flex flex-col gap-3.5 duration-500">
            {/* 3-Tab Segmented Switcher: Log | Trends | Weekly Plan (zero horizontal swiping) */}
            <div className="grid grid-cols-3 gap-1 bg-white p-1 rounded-xl border border-brand-sand/50 shadow-soft">
              <button
                type="button"
                aria-pressed={diarySubTab === 'log'}
                onClick={() => setDiarySubTab('log')}
                className={`flex items-center justify-center gap-1 py-2.5 px-1 rounded-lg text-xs font-bold transition-all ${
                  diarySubTab === 'log'
                    ? 'bg-brand-sage text-white shadow-soft'
                    : 'text-brand-olive/75 hover:text-brand-olive hover:bg-brand-cream/60'
                }`}
              >
                <CalendarIcon size={14} className="shrink-0" />
                <span className="truncate">יומן</span>
              </button>
              <button
                type="button"
                aria-pressed={diarySubTab === 'trends'}
                onClick={() => setDiarySubTab('trends')}
                className={`flex items-center justify-center gap-1 py-2.5 px-1 rounded-lg text-xs font-bold transition-all ${
                  diarySubTab === 'trends'
                    ? 'bg-brand-sage text-white shadow-soft'
                    : 'text-brand-olive/75 hover:text-brand-olive hover:bg-brand-cream/60'
                }`}
              >
                <TrendingUp size={14} className="shrink-0" />
                <span className="truncate">מגמות</span>
              </button>
              <button
                type="button"
                aria-pressed={diarySubTab === 'planner'}
                onClick={() => setDiarySubTab('planner')}
                className={`flex items-center justify-center gap-1 py-2.5 px-1 rounded-lg text-xs font-bold transition-all ${
                  diarySubTab === 'planner'
                    ? 'bg-brand-sage text-white shadow-soft'
                    : 'text-brand-olive/75 hover:text-brand-olive hover:bg-brand-cream/60'
                }`}
              >
                <CalendarDays size={14} className="shrink-0" />
                <span className="truncate">תכנית שבועית</span>
              </button>
            </div>

            {diarySubTab === 'planner' ? (
              <Suspense
                fallback={
                  <div className="bg-white rounded-xl border border-brand-sand/50 p-8 text-center text-sm font-bold text-brand-olive/75 shadow-soft">
                    טוען תכנית שבועית...
                  </div>
                }
              >
                <WeeklyPlannerCard onSelectFood={(id) => openFoodModal(id)} />
              </Suspense>
            ) : diarySubTab === 'trends' ? (
              <Suspense
                fallback={
                  <div className="bg-white rounded-xl border border-brand-sand/50 p-8 text-center text-sm font-bold text-brand-olive/75 shadow-soft">
                    טוען מגמות ומועדפים...
                  </div>
                }
              >
                <DiaryTrendsCard onSelectFood={(id) => openFoodModal(id)} />
              </Suspense>
            ) : (
              <>
                <CalendarView
                  attempts={allUnfilteredAttempts}
                  selectedDate={selectedCalendarDate}
                  onDateSelect={setSelectedCalendarDate}
                  sex={activeProfile?.sex}
                />

                {/* Full-Visibility 4-Column Date Range Grid (ZERO swiping needed) */}
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="סינון לפי טווח זמנים">
                    {(['all', '7days', '30days', 'month'] as const).map((rangeId) => (
                      <button
                        key={rangeId}
                        type="button"
                        aria-pressed={diaryDateRange === rangeId}
                        onClick={() => setDiaryDateRange(rangeId)}
                        className={`py-2 px-1 rounded-lg text-xs font-bold text-center transition-all border ${
                          diaryDateRange === rangeId
                            ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                            : 'bg-white text-brand-olive/75 border-brand-sand/50 hover:bg-brand-cream'
                        }`}
                      >
                        {DATE_RANGE_LABELS[rangeId]}
                      </button>
                    ))}
                  </div>

                  {/* Collapsible search input (opens on tap of search icon) */}
                  <AnimatePresence initial={false}>
                    {(isDiarySearchOpen || diarySearchQuery.length > 0) && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="relative pt-0.5">
                          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-olive/70" />
                          <input
                            type="search"
                            placeholder="חיפוש ביומן (מאכל, תגובה, הערות...)"
                            value={diarySearchQuery}
                            onChange={(e) => setDiarySearchQuery(e.target.value)}
                            aria-label="חיפוש ביומן"
                            className="w-full bg-white border border-brand-sand rounded-xl pr-9 pl-9 py-2.5 text-sm font-semibold text-brand-olive shadow-soft focus:ring-2 focus:ring-brand-sage/15 focus:border-brand-sage outline-none transition-all placeholder:text-brand-olive/60"
                          />
                          {diarySearchQuery && (
                            <button
                              type="button"
                              onClick={() => setDiarySearchQuery('')}
                              aria-label="ניקוי חיפוש ביומן"
                              className="absolute left-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center rounded-full text-brand-olive/75 hover:bg-brand-cream hover:text-brand-olive"
                            >
                              <X size={15} />
                            </button>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Removable active diary filter chips */}
                  {hasDiaryFilter && (
                    <div className="flex flex-wrap items-center gap-1.5 px-0.5" aria-label="סינונים פעילים ביומן">
                      {diaryDateRange !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setDiaryDateRange('all')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-sage text-white text-xs font-bold shadow-soft"
                        >
                          <span>{DATE_RANGE_LABELS[diaryDateRange]}</span>
                          <X size={12} />
                        </button>
                      )}
                      {selectedCalendarDate && (
                        <button
                          type="button"
                          onClick={() => setSelectedCalendarDate(null)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-primary text-white text-xs font-bold shadow-soft"
                        >
                          <span>{selectedCalendarDate.toLocaleDateString('he-IL')}</span>
                          <X size={12} />
                        </button>
                      )}
                      {diarySearchQuery.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            setDiarySearchQuery('');
                            setIsDiarySearchOpen(false);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-brand-sand text-brand-olive text-xs font-bold shadow-soft"
                        >
                          <span>"{diarySearchQuery.trim()}"</span>
                          <X size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCalendarDate(null);
                          setDiarySearchQuery('');
                          setIsDiarySearchOpen(false);
                          setDiaryDateRange('all');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-brand-sage hover:underline mr-auto px-1"
                      >
                        <RotateCcw size={12} />
                        <span>ניקוי הכל</span>
                      </button>
                    </div>
                  )}
                </div>

                {allUnfilteredAttempts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-14 text-center">
                    <div className="w-14 h-14 bg-white border border-brand-sand/50 rounded-xl flex items-center justify-center mb-3 shadow-soft">
                      <CalendarIcon size={22} strokeWidth={1.5} className="text-brand-olive/70" />
                    </div>
                    <h2 className="text-base font-serif font-bold text-brand-olive">היומן עדיין ריק</h2>
                    <p className="text-xs text-brand-olive/75 mt-1">התחילו להוסיף טעימות כדי לראות אותן כאן</p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {/* Summary + Compact Search & Sort icons */}
                    <div className="flex justify-between items-center px-1">
                      <h2 className="text-xs font-bold text-brand-olive/75">
                        {selectedCalendarDate
                          ? `${filteredAttempts.length} טעימות בתאריך ${selectedCalendarDate.toLocaleDateString('he-IL')}`
                          : `מציג ${filteredAttempts.length} טעימות (${groupedDiaryDays.length} ימים)`}
                      </h2>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsMealLogOpen(true)}
                          className="h-9 px-2.5 flex items-center gap-1 rounded-lg border border-brand-sand/70 bg-white text-brand-sage hover:bg-brand-cream text-xs font-bold transition-all shadow-soft"
                        >
                          <Utensils size={13} />
                          <span>ארוחה</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={isDiarySearchOpen || diarySearchQuery.length > 0}
                          aria-label="חיפוש ביומן"
                          onClick={() => setIsDiarySearchOpen(open => !open)}
                          className={`w-9 h-9 flex items-center justify-center rounded-lg border transition-all ${
                            isDiarySearchOpen || diarySearchQuery.length > 0
                              ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                              : 'bg-white text-brand-olive/75 border-brand-sand/60 hover:bg-brand-cream'
                          }`}
                        >
                          <Search size={15} />
                        </button>
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setIsDiarySortMenuOpen(!isDiarySortMenuOpen)}
                            aria-label="מיון יומן"
                            aria-expanded={isDiarySortMenuOpen}
                            className={`w-9 h-9 flex items-center justify-center rounded-lg border transition-all ${
                              isDiarySortMenuOpen
                                ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                                : 'bg-white text-brand-olive/75 border-brand-sand/60 hover:bg-brand-cream'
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
                                  className="absolute left-0 top-full mt-2 w-40 bg-white rounded-lg shadow-xl border border-brand-sand z-50 p-1 overflow-hidden"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDiarySortOrder('desc');
                                      setIsDiarySortMenuOpen(false);
                                    }}
                                    className={`w-full text-right px-3 py-2 text-xs font-bold rounded transition-colors flex items-center justify-between ${
                                      diarySortOrder === 'desc' ? 'bg-brand-cream text-brand-sage' : 'text-brand-olive/75 hover:bg-brand-cream'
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
                                      diarySortOrder === 'asc' ? 'bg-brand-cream text-brand-sage' : 'text-brand-olive/75 hover:bg-brand-cream'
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
                    </div>

                    {/* Day-grouped compact diary list */}
                    {groupedDiaryDays.length > 0 ? (
                      <div className="flex flex-col gap-3">
                        {groupedDiaryDays.map(group => (
                          <section key={group.date} className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between px-1">
                              <h3 className="text-xs font-extrabold text-brand-sage">
                                {formatDiaryDayHeading(group.date, todayStr, yesterdayStr)}
                              </h3>
                              <span className="text-xs font-bold text-brand-olive/70">
                                {group.entries.length === 1 ? 'טעימה אחת' : `${group.entries.length} טעימות`}
                              </span>
                            </div>

                            <div className="bg-white rounded-xl border border-brand-sand/55 shadow-soft divide-y divide-brand-sand/35 overflow-hidden">
                              {group.entries.map(attempt => (
                                <button
                                  key={attempt.id}
                                  type="button"
                                  onClick={() =>
                                    openFoodModal(attempt.foodId, {
                                      initialTab: 'history',
                                      focusAttemptId: attempt.id,
                                    })
                                  }
                                  className="w-full px-3 py-2.5 flex items-center gap-2.5 text-right hover:bg-brand-cream/40 active:bg-brand-cream/70 transition-colors relative"
                                >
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
                                  <div className="w-9 h-9 bg-brand-cream rounded-lg overflow-hidden flex items-center justify-center text-lg shrink-0 border border-brand-sand/40 mr-0.5">
                                    {attempt.foodImage ? (
                                      <img
                                        src={attempt.foodImage}
                                        alt={attempt.foodName}
                                        loading="lazy"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      attempt.foodIcon
                                    )}
                                  </div>
                                  <div className="flex flex-col flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-brand-olive truncate text-sm">
                                        {attempt.foodName}
                                      </span>
                                      <span className="text-xs font-bold text-brand-olive/70 shrink-0">
                                        {attempt.time || ''}
                                      </span>
                                    </div>
                                    <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                                      <span
                                        className={`text-xs font-bold px-1.5 py-0.5 rounded leading-none ${
                                          attempt.reaction === 'אהב/ה'
                                            ? 'bg-brand-on-primary-container text-brand-sage'
                                            : attempt.reaction === 'תגובה אלרגית'
                                              ? 'bg-red-100 text-red-700'
                                              : attempt.reaction === 'סירב/ה'
                                                ? 'bg-amber-50 text-amber-800'
                                                : 'bg-brand-sand text-brand-olive/75'
                                        }`}
                                      >
                                        {reactionLabel(attempt.reaction, activeProfile?.sex)}
                                      </span>
                                      <span className="text-xs font-semibold text-brand-olive/75">
                                        {attempt.amount}
                                      </span>
                                      {attempt.photo && (
                                        <span className="text-xs font-bold text-brand-sage" title="יש תמונה">
                                          📸
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <ChevronLeft size={15} className="text-brand-olive/60 shrink-0" />
                                </button>
                              ))}
                            </div>
                          </section>
                        ))}
                      </div>
                    ) : (
                      <div className="bg-white rounded-xl border border-brand-sand/50 p-8 flex flex-col items-center text-center gap-2 shadow-soft">
                        <span className="text-2xl">🔎</span>
                        <p className="text-sm font-bold text-brand-olive">לא נמצאו טעימות לסינון שבחרתם</p>
                        <p className="text-xs text-brand-olive/75">נסו לבחור תאריך אחר או לנקות את הסינון</p>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* SETTINGS VIEW */}
        {activeTab === 'settings' && (
          <Suspense
            fallback={
              <div className="bg-white rounded-xl border border-brand-sand/50 p-8 text-center text-sm font-bold text-brand-olive/75 shadow-soft">
                טוען הגדרות ופרופיל...
              </div>
            }
          >
            <SettingsView
              setIsGuidelinesOpen={setIsGuidelinesOpen}
              onOpenNotifications={() => setIsNotificationsOpen(true)}
            />
          </Suspense>
        )}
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
        ].map((tab) =>
          tab.id === 'quick-log' ? (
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
              aria-current={activeTab === tab.id ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id as ViewTab)}
              className={`flex-1 flex flex-col items-center justify-center py-2 rounded-full transition-all relative group ${
                activeTab === tab.id ? 'text-brand-sage font-bold' : 'text-brand-olive/75 hover:text-brand-sage'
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
          )
        )}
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

      <Suspense fallback={null}>
        <AnimatePresence>
          {selectedFood && (
            <FoodModal
              food={selectedFood}
              onClose={() => openFoodModal(null)}
              initialTab={foodModalOptions.initialTab}
              focusAttemptId={foodModalOptions.focusAttemptId}
              autoEditReaction={foodModalOptions.autoEditReaction}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isGuidelinesOpen && <GuidelinesModal onClose={() => setIsGuidelinesOpen(false)} />}
        </AnimatePresence>

        <AnimatePresence>
          {isCreateFoodModalOpen && <CreateFoodModal onClose={() => setIsCreateFoodModalOpen(false)} />}
        </AnimatePresence>
      </Suspense>

      <AnimatePresence>
        {isQuickLogOpen && (
          <QuickLogSheet
            onClose={() => setIsQuickLogOpen(false)}
            onOpenFood={(foodId) => {
              setIsQuickLogOpen(false);
              openFoodModal(foodId);
            }}
            onOpenMealLog={() => {
              setIsQuickLogOpen(false);
              setIsMealLogOpen(true);
            }}
          />
        )}
      </AnimatePresence>

      <Suspense fallback={null}>
        <AnimatePresence>
          {isMealLogOpen && (
            <MealLogModal
              onClose={() => setIsMealLogOpen(false)}
              onOpenFood={(foodId) => {
                setIsMealLogOpen(false);
                openFoodModal(foodId);
              }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isNotificationsOpen && <NotificationsModal onClose={() => setIsNotificationsOpen(false)} />}
        </AnimatePresence>
      </Suspense>

      {/* Unified Progress List Modal: Completed / In Progress (with X/3 & Offer Again) / Sensitivities */}
      <AnimatePresence>
        {progressListType && (
          <div
            className="fixed inset-0 z-[150] flex items-center justify-center bg-brand-olive/30 backdrop-blur-sm overflow-x-hidden overflow-y-auto overscroll-none duration-300"
            role="dialog"
            aria-modal="true"
            aria-label={
              progressListType === 'הושלם'
                ? 'מזונות שהושלמו'
                : progressListType === 'בתהליך'
                  ? 'מזונות בתהליך'
                  : 'מזונות עם רגישות או תגובה'
            }
            onClick={(e) => {
              if (e.target === e.currentTarget) closeProgressModal();
            }}
            dir="rtl"
          >
            <motion.div
              ref={progressModalRef}
              tabIndex={-1}
              initial={{ scale: 0.98, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.98, opacity: 0, y: 5 }}
              className="bg-white w-full max-w-md rounded-xl shadow-xl flex flex-col max-h-[78dvh] relative z-10 overflow-hidden border border-brand-sand/50 m-4 touch-pan-y outline-none"
            >
              <div className="px-5 py-3.5 flex justify-between items-center bg-white border-b border-brand-sand/40 select-none">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center text-lg shadow-soft border ${
                      progressListType === 'רגישות/תגובה'
                        ? 'bg-red-50 border-red-200'
                        : 'bg-brand-cream border-brand-sand/30'
                    }`}
                  >
                    {progressListCategory
                      ? CATEGORY_ICONS[progressListCategory]
                      : progressListType === 'הושלם'
                        ? '🏆'
                        : progressListType === 'בתהליך'
                          ? '⏳'
                          : '⚠️'}
                  </div>
                  <div>
                    <h3 className="text-base font-serif font-bold text-brand-olive leading-none mb-1">
                      {progressListCategory
                        ? `${progressListType}: ${progressListCategory}`
                        : progressListType === 'הושלם'
                          ? 'מזונות שהושלמו'
                          : progressListType === 'בתהליך'
                            ? 'מזונות בתהליך'
                            : 'רגישויות ותגובות'}
                    </h3>
                    <p className="text-xs font-bold text-brand-olive/75">
                      {progressModalFoods.length} מזונות ברשימה
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="סגירה"
                  onClick={closeProgressModal}
                  className="w-10 h-10 flex items-center justify-center rounded-lg text-brand-olive/75 hover:bg-brand-cream hover:text-brand-olive transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4">
                <div className="flex flex-col gap-2.5">
                  {progressModalFoods.length > 0 ? (
                    progressModalFoods.map(food => {
                      const eatenCount = countEatenExposures(food.attempts);
                      return (
                        <div
                          key={food.id}
                          className={`rounded-xl p-2.5 border shadow-soft flex items-center gap-2.5 transition-all ${
                            progressListType === 'רגישות/תגובה'
                              ? 'bg-red-50/40 border-red-200'
                              : 'bg-brand-cream/25 border-brand-sand/50 hover:border-brand-sage/40'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              openFoodModal(food.id);
                              closeProgressModal();
                            }}
                            className="flex items-center gap-2.5 flex-1 min-w-0 text-right cursor-pointer"
                          >
                            <div className="w-10 h-10 bg-white rounded-lg overflow-hidden border border-brand-sand/50 flex items-center justify-center text-xl shrink-0">
                              {food.image ? (
                                <img
                                  src={food.image}
                                  alt={food.name}
                                  loading="lazy"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                food.icon
                              )}
                            </div>
                            <div className="flex flex-col flex-1 min-w-0">
                              <span className="font-serif font-bold text-brand-olive text-sm leading-tight truncate">
                                {food.name}
                              </span>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <span className="text-xs font-bold text-brand-olive/75">{food.category}</span>
                                {progressListType === 'בתהליך' && (
                                  <span className="text-xs font-extrabold text-brand-sage bg-brand-cream border border-brand-sage/25 px-1.5 py-0.5 rounded leading-none">
                                    {eatenCount}/{REQUIRED_EXPOSURES}
                                  </span>
                                )}
                                {progressListType === 'הושלם' && food.introducedPrior && food.attempts.length === 0 && (
                                  <span className="text-xs font-bold text-brand-sage bg-brand-cream border border-brand-sand px-1.5 py-0.5 rounded leading-none">
                                    כבר בתפריט
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {progressListType === 'בתהליך' ? (
                            <button
                              type="button"
                              onClick={() => {
                                openFoodModal(food.id, { initialTab: 'form' });
                                closeProgressModal();
                              }}
                              className="shrink-0 px-3 py-2 rounded-lg bg-brand-sage text-white text-xs font-bold shadow-soft hover:bg-brand-sage/95 active:scale-95 transition-all"
                            >
                              להציע שוב
                            </button>
                          ) : (
                            <button
                              type="button"
                              aria-label={`פתיחת ${food.name}`}
                              onClick={() => {
                                openFoodModal(food.id);
                                closeProgressModal();
                              }}
                              className="w-9 h-9 flex items-center justify-center rounded-lg text-brand-sage hover:bg-brand-cream shrink-0"
                            >
                              <ChevronLeft size={16} />
                            </button>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="py-12 flex flex-col items-center justify-center text-center">
                      <span className="text-4xl mb-3">🍃</span>
                      <p className="font-bold text-sm text-brand-olive/75">אין פריטים ברשימה זו עדיין</p>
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
