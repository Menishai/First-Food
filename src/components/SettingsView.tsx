import React, { useState, useRef, useEffect } from 'react';
import { useFoodContext } from '../context';
import { getBabyAge, getLocalDateString } from '../utils/babyUtils';
import { getProgressStats } from '../utils/insights';
import { exportBackupJSON, exportAllToExcel } from '../utils/exportUtils';
import { isNativeApp } from '../native/platform';
import {
  cancelNativeDailyReminder,
  nativeNotificationPermission,
  requestNativeNotificationPermission,
  scheduleNativeDailyReminder,
} from '../native/notifications';
import { usePremium } from '../premium/PremiumProvider';
import { FREE_PROFILE_LIMIT } from '../premium/config';
import { DoctorReportButtons } from './DoctorReportButtons';
import { PremiumCard } from './PremiumCard';
import {
  compressImage,
  encodeUtf8Base64,
  mergeProfileFoods,
  openSafeExternalUrl,
  parseAndSanitizeSyncPayload,
} from '../utils/security';
import {
  downloadDailyReminderICS,
  fireWebNotification,
  getNotificationPermissionStatus,
  getReminderCopy,
  supportsWebNotifications,
} from '../utils/reminderUtils';
import { STAGES_CONFIG } from '../data/stages';
import { MEDICAL_DISCLAIMER_TEXT, MEDICAL_DISCLAIMER_TITLE, PRIVACY_POLICY_URL, TERMS_URL, legalUrl } from '../data/legal';
import { AccountPanel } from './AccountPanel';
import { isCloudAvailable } from '../cloud/config';
import { OPEN_ACCOUNT_TAB_KEY, readFlag, writeFlag } from '../cloud/localState';
import { BabySexPicker } from './BabySexPicker';
import { HealthBackgroundFields, hasAllergyRisk } from './HealthBackgroundFields';
import { initialFoods } from '../data';
import { useToast } from './ToastProvider';
import {
  Camera,
  Info,
  CheckCircle2,
  UserPlus,
  Download,
  Upload,
  FileSpreadsheet,
  File,
  AlertCircle,
  ChevronDown,
  Bell,
  Users,
  Trash2,
  CalendarPlus,
  Award,
  Lock,
  SlidersHorizontal,
  FileText,
  Cloud,
} from 'lucide-react';

interface SettingsViewProps {
  setIsGuidelinesOpen: (open: boolean) => void;
}

type ProfileSubTab = 'progress' | 'profile' | 'account' | 'data';

export const SettingsView: React.FC<SettingsViewProps> = ({ setIsGuidelinesOpen }) => {
  const {
    profiles,
    activeProfile,
    activeProfileId,
    updateActiveProfile,
    switchProfile,
    addProfile,
    deleteProfile,
    importBackupData,
    foods,
  } = useFoodContext();
  const { showToast, confirmDialog } = useToast();
  const premium = usePremium();

  const cloudConfigured = isCloudAvailable();
  // After an email sign-in link (or a deep link), open the account tab.
  const [subTab, setSubTab] = useState<ProfileSubTab>(() => {
    if (cloudConfigured && readFlag(OPEN_ACCOUNT_TAB_KEY)) {
      writeFlag(OPEN_ACCOUNT_TAB_KEY, null);
      return 'account';
    }
    return 'progress';
  });
  const [expandedStage, setExpandedStage] = useState<1 | 2 | 3 | null>(null);

  const [newProfileName, setNewProfileName] = useState('');
  const [isAddingProfile, setIsAddingProfile] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const [isSyncOpen, setIsSyncOpen] = useState(false);

  const [reminderEnabled, setReminderEnabled] = useState(activeProfile?.reminderEnabled ?? false);
  const [reminderTime, setReminderTime] = useState(activeProfile?.reminderTime ?? '10:00');
  const [reminderType, setReminderType] = useState(activeProfile?.reminderType ?? 'both');
  const [notificationPerm, setNotificationPerm] = useState(getNotificationPermissionStatus());

  const [syncCodeToPaste, setSyncCodeToPaste] = useState('');
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setReminderEnabled(activeProfile?.reminderEnabled ?? false);
    setReminderTime(activeProfile?.reminderTime ?? '10:00');
    setReminderType(activeProfile?.reminderType ?? 'both');
    setNotificationPerm(getNotificationPermissionStatus());
  }, [activeProfileId, activeProfile]);

  // Compact text sync code: preserves ALL custom food metadata, omits heavy base64 images so it fits WhatsApp limits
  const generateSyncCode = (): string => {
    if (!activeProfile) return '';
    const initialIds = new Set(initialFoods.map(f => f.id));

    const compactFoods = foods
      .filter(f => !initialIds.has(f.id) || f.attempts.length > 0 || f.allergenWarningAcknowledged)
      .map(f => {
        const cleanAttempts = f.attempts.map(({ photo: _omittedPhoto, ...rest }) => rest);
        if (!initialIds.has(f.id)) {
          return {
            id: f.id,
            name: f.name,
            icon: f.icon,
            category: f.category,
            isAllergen: f.isAllergen,
            recommendedPhase: f.recommendedPhase || 1,
            servingSuggestion: f.servingSuggestion,
            status: f.status,
            attempts: cleanAttempts,
            allergenWarningAcknowledged: f.allergenWarningAcknowledged,
          };
        }
        return {
          id: f.id,
          status: f.status,
          attempts: cleanAttempts,
          allergenWarningAcknowledged: f.allergenWarningAcknowledged,
        };
      });

    const syncObj = {
      v: 2,
      name: activeProfile.name,
      birthDate: activeProfile.birthDate,
      reminderEnabled: activeProfile.reminderEnabled,
      reminderTime: activeProfile.reminderTime,
      reminderType: activeProfile.reminderType,
      foods: compactFoods,
    };

    try {
      return encodeUtf8Base64(JSON.stringify(syncObj));
    } catch (e) {
      console.error('Failed to encode sync code:', e);
      return '';
    }
  };

  const handleCopySyncCode = async () => {
    const code = generateSyncCode();
    if (!code) {
      showToast('שגיאה ביצירת קוד הסנכרון.', { type: 'error' });
      return;
    }

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const tempTextarea = document.createElement('textarea');
        tempTextarea.value = code;
        tempTextarea.style.position = 'fixed';
        tempTextarea.style.opacity = '0';
        document.body.appendChild(tempTextarea);
        tempTextarea.select();
        document.execCommand('copy');
        tempTextarea.remove();
      }
      showToast('קוד הסנכרון הועתק ללוח! שלחו אותו לבן/בת הזוג.', { type: 'success' });
    } catch {
      showToast('לא ניתן להעתיק אוטומטית בדפדפן זה. השתמשו בייצוא קובץ גיבוי JSON.', { type: 'error' });
    }
  };

  const handleImportSyncCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!syncCodeToPaste.trim()) return;

    const sanitized = parseAndSanitizeSyncPayload(syncCodeToPaste.trim(), initialFoods);
    if (!sanitized) {
      setSyncStatusMsg('שגיאה: קוד הסנכרון אינו תקין או קטוע. ודאו שהעתקתם את הקוד המלא.');
      return;
    }

    const accepted = await confirmDialog({
      title: 'מיזוג נתונים מקוד סנכרון',
      message: `הטעימות מהקוד של ${sanitized.name} יתווספו לפרופיל הנוכחי. שום טעימה קיימת במכשיר הזה לא תימחק.`,
      confirmLabel: 'מיזוג נתונים',
      cancelLabel: 'ביטול',
    });

    if (!accepted) return;

    const localFoods = activeProfile?.foods || [];
    const mergedFoods = mergeProfileFoods(localFoods, sanitized.foods);
    const countAttempts = (list: typeof localFoods) => list.reduce((sum, f) => sum + f.attempts.length, 0);
    const addedCount = countAttempts(mergedFoods) - countAttempts(localFoods);

    // Reminder settings are per device, so they are not copied.
    updateActiveProfile({
      birthDate: activeProfile?.birthDate || sanitized.birthDate,
      avatar: activeProfile?.avatar || sanitized.avatar,
      foods: mergedFoods,
    });

    const message =
      addedCount > 0 ? `נוספו ${addedCount} טעימות מהקוד של ${sanitized.name}.` : 'אין טעימות חדשות למיזוג — הכול כבר מעודכן.';
    setSyncStatusMsg(message);
    setSyncCodeToPaste('');
    showToast(message, { type: 'success' });
  };

  const handleSaveReminders = async () => {
    updateActiveProfile({
      reminderEnabled,
      reminderTime,
      reminderType,
    });

    if (!reminderEnabled) {
      if (isNativeApp()) await cancelNativeDailyReminder();
      showToast('התזכורות היומיות כובו.', { type: 'info' });
      return;
    }

    if (isNativeApp()) {
      // Phone app: a real daily notification that fires even when the app is closed.
      const granted =
        (await nativeNotificationPermission()) === 'granted' || (await requestNativeNotificationPermission());
      if (!granted) {
        setNotificationPerm('denied');
        showToast('ההתראות כבויות לטעימלי. אפשרו אותן בהגדרות הטלפון ונסו שוב.', { type: 'warning' });
        return;
      }
      const copy = getReminderCopy(activeProfile?.name || 'התינוק/ת', reminderType);
      await scheduleNativeDailyReminder(reminderTime, copy.title, copy.body);
      setNotificationPerm('granted');
      showToast(`תזכורת יומית נקבעה לשעה ${reminderTime}.`, { type: 'success' });
      return;
    }

    if (!supportsWebNotifications()) {
      setNotificationPerm('unsupported');
      showToast(
        'הדפדפן אינו תומך בהתראות Web. מומלץ להוסיף תזכורת ליומן הטלפון (.ics) למטה!',
        { type: 'warning' }
      );
      return;
    }

    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }
    setNotificationPerm(permission);

    if (permission === 'granted') {
      const copy = getReminderCopy(activeProfile?.name || 'התינוק/ת', reminderType);
      fireWebNotification(`טעימלי — תזכורות הופעלו לשעה ${reminderTime}`, copy.body);
      showToast(`התראות הדפדפן הופעלו לשעה ${reminderTime}! (לכיסוי מלא גם כשהדפדפן סגור — הוסיפו ליומן)`, {
        type: 'success',
      });
    } else {
      showToast(
        'הרשאת ההתראות חסומה בדפדפן. אפשרו התראות בהגדרות הדפדפן או השתמשו בתזכורת ליומן הטלפון (.ics).',
        { type: 'warning' }
      );
    }
  };

  const handleDownloadCalendarReminder = () => {
    downloadDailyReminderICS(activeProfile?.name || 'התינוק/ת', reminderTime, reminderType);
    showToast('קובץ תזכורת יומית (.ics) ירד! פתחו אותו כדי להוסיף ליומן הטלפון.', { type: 'success' });
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const compressed = await compressImage(file, 256, 0.8);
      updateActiveProfile({ avatar: compressed });
      showToast('תמונת הפרופיל עודכנה בהצלחה!', { type: 'success' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'שגיאה בטעינת התמונה';
      showToast(msg, { type: 'error' });
    }
  };

  const handleJSONImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const accepted = await confirmDialog({
      title: 'שחזור מגיבוי JSON',
      message: 'ייבוא קובץ גיבוי ידרוס את כל הפרופילים והנתונים הנוכחיים במכשיר זה. האם להמשיך?',
      confirmLabel: 'שחזר גיבוי',
      cancelLabel: 'ביטול',
      destructive: true,
    });

    if (!accepted) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result;
      if (typeof result === 'string') {
        const success = importBackupData(result);
        if (success) {
          showToast('הגיבוי שוחזר בהצלחה!', { type: 'success' });
        } else {
          showToast('שגיאה בשחזור הגיבוי. אנא ודאו שמדובר בקובץ גיבוי תקין של טעימלי.', {
            type: 'error',
          });
        }
      }
    };
    reader.readAsText(file);
  };

  const handleAddProfile = (e: React.FormEvent) => {
    e.preventDefault();
    // Free plan: one baby. Premium: as many as needed.
    if (profiles.length >= FREE_PROFILE_LIMIT && !premium.requirePremium('babies')) return;
    if (newProfileName.trim()) {
      addProfile(newProfileName.trim());
      showToast(`נוסף פרופיל חדש עבור ${newProfileName.trim()}`, { type: 'success' });
      setNewProfileName('');
      setIsAddingProfile(false);
    }
  };

  const handleDeleteProfile = async (profileId: string, profileName: string) => {
    const accepted = await confirmDialog({
      title: 'מחיקת פרופיל',
      message: `האם למחוק את הפרופיל של "${profileName}"? כל הטעימות והנתונים של פרופיל זה יימחקו לצמיתות.`,
      confirmLabel: 'מחק פרופיל',
      cancelLabel: 'ביטול',
      destructive: true,
    });
    if (accepted) {
      deleteProfile(profileId);
      showToast(`הפרופיל של ${profileName} נמחק`, { type: 'info' });
    }
  };

  const handleExportExcel = async () => {
    const ok = await exportAllToExcel(foods, activeProfile?.name);
    if (ok) {
      showToast(isNativeApp() ? 'קובץ ה-Excel מוכן לשיתוף.' : 'קובץ ה-Excel ירד בהצלחה!', { type: 'success' });
    }
  };

  const babyAge = getBabyAge(activeProfile?.birthDate, activeProfile?.sex);
  const todayLocal = getLocalDateString();

  // Unified progress stats — matches HomeView 100%
  const progress = getProgressStats(foods);
  const completedFoods = foods.filter(f => f.status === 'הושלם');
  const avoidFoods = foods.filter(f => f.status === 'רגישות/תגובה');
  const progressPercentage = progress.completedPct;

  // Earliest tasting date if any
  const allDates = foods.flatMap(f => f.attempts.map(a => a.date)).sort();
  const firstTastingDate = allDates[0]
    ? new Date(
        Number(allDates[0].slice(0, 4)),
        Number(allDates[0].slice(5, 7)) - 1,
        Number(allDates[0].slice(8, 10))
      ).toLocaleDateString('he-IL')
    : null;

  const badges = [
    {
      title: 'גיבור/ת אלרגנים',
      desc: '3 אלרגנים',
      icon: '🛡️',
      current: foods.filter(f => f.isAllergen && f.status === 'הושלם').length,
      target: 3,
    },
    {
      title: 'אוהב/ת ירקות',
      desc: '5 ירקות',
      icon: '🥬',
      current: foods.filter(f => f.category === 'ירקות' && f.status === 'הושלם').length,
      target: 5,
    },
    {
      title: 'חובב/ת פירות',
      desc: '5 פירות',
      icon: '🍎',
      current: foods.filter(f => f.category === 'פירות' && f.status === 'הושלם').length,
      target: 5,
    },
    {
      title: 'חלבון חזק',
      desc: '3 חלבונים',
      icon: '🍗',
      current: foods.filter(f => f.category === 'חלבונים' && f.status === 'הושלם').length,
      target: 3,
    },
    {
      title: 'טועם/ת מתמיד/ה',
      desc: '10 טעימות',
      icon: '🏆',
      current: foods.reduce((acc, f) => acc + f.attempts.length, 0),
      target: 10,
    },
    {
      title: 'חצי מהדרך',
      desc: '25 מזונות',
      icon: '🌟',
      current: completedFoods.length,
      target: 25,
    },
  ];
  const unlockedBadgesCount = badges.filter(b => b.current >= b.target).length;

  const isReminderDirty =
    reminderEnabled !== (activeProfile?.reminderEnabled ?? false) ||
    reminderTime !== (activeProfile?.reminderTime ?? '10:00') ||
    reminderType !== (activeProfile?.reminderType ?? 'both');

  const shareMedicalWhatsApp = () => {
    const completedList = foods.filter(f => f.status === 'הושלם');
    const sensitiveList = foods.filter(f => f.status === 'רגישות/תגובה');

    let text = `📋 *דו"ח טעימות עבור ${activeProfile?.name || 'התינוק/ת'}* 👶\n`;
    text += `גיל: ${babyAge || 'לא מוגדר'}\n`;
    text += `הופק בתאריך: ${new Date().toLocaleDateString('he-IL')}\n\n`;

    text += `✅ *מזונות שנחשפו בהצלחה (${completedList.length}):*\n`;
    text +=
      completedList.length > 0
        ? completedList.slice(0, 12).map(f => `${f.icon} ${f.name}`).join(', ')
        : 'טרם הושלמו מזונות';
    if (completedList.length > 12) {
      text += ` ועוד ${completedList.length - 12} מאכלים...`;
    }
    text += `\n\n`;

    if (sensitiveList.length > 0) {
      text += `⚠️ *רגישויות/תגובות שנצפו (${sensitiveList.length}):*\n`;
      text += sensitiveList.map(f => `${f.icon} ${f.name}`).join(', ');
      text += `\n\n`;
    } else {
      text += `✔️ לא נרשמו רגישויות או תגובות אלרגיות.\n\n`;
    }

    text += `נוצר באפליקציית *טעימלי* — יומן טעימות ראשונות 🥣`;

    openSafeExternalUrl(`https://wa.me/?text=${encodeURIComponent(text)}`);
  };

  return (
    <div className="flex flex-col gap-3.5 duration-500">
      {/* Compact Horizontal Profile Header Card */}
      <div className="bg-white rounded-xl p-3.5 border border-brand-sand/50 shadow-soft flex items-center gap-3 text-right">
        <button
          type="button"
          className="w-14 h-14 bg-brand-cream rounded-full flex items-center justify-center relative group cursor-pointer overflow-hidden border border-brand-sand/60 shadow-soft shrink-0"
          onClick={() => fileInputRef.current?.click()}
          aria-label="החלפת תמונת פרופיל"
        >
          {activeProfile?.avatar ? (
            <img src={activeProfile.avatar} alt={activeProfile.name} className="w-full h-full object-cover" />
          ) : (
            <span className="text-2xl text-brand-sage/60">👶</span>
          )}
          <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Camera className="text-white" size={16} />
          </div>
          <span className="absolute bottom-0 left-0 w-5 h-5 rounded-full bg-brand-sage text-white flex items-center justify-center border border-white shadow-sm">
            <Camera size={10} />
          </span>
        </button>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleAvatarChange}
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
        />

        <div className="flex-1 min-w-0">
          <h2 className="font-serif text-lg font-bold text-[#2D2D2D] truncate leading-tight">
            המסע של {activeProfile?.name || 'התינוק/ת'}
          </h2>
          <p className="text-xs font-bold text-brand-olive/70 mt-0.5 truncate">
            {babyAge || 'גיל לא מוגדר'}
            {firstTastingDate ? ` • החל מ-${firstTastingDate}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsGuidelinesOpen(true)}
          className="text-xs font-bold bg-brand-cream text-brand-sage px-3 py-2 rounded-lg border border-brand-sand flex items-center gap-1 active:scale-95 transition-all shadow-soft shrink-0"
        >
          <Info size={13} />
          <span>הנחיות</span>
        </button>
      </div>

      <PremiumCard />

      {/* 3-Tab Segmented Switcher */}
      <div
        className={`grid ${cloudConfigured ? 'grid-cols-4' : 'grid-cols-3'} gap-1 bg-white p-1 rounded-xl border border-brand-sand/50 shadow-soft`}
        role="tablist"
        aria-label="תתי לשוניות פרופיל"
      >
        {[
          { id: 'progress' as const, label: 'הישגים', icon: Award },
          { id: 'profile' as const, label: cloudConfigured ? 'פרופיל' : 'פרופיל ותזכורות', icon: SlidersHorizontal },
          ...(cloudConfigured ? [{ id: 'account' as const, label: 'חשבון', icon: Cloud }] : []),
          { id: 'data' as const, label: cloudConfigured ? 'דוחות' : 'דוחות וגיבוי', icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSubTab(tab.id)}
              className={`flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-xs font-bold transition-all ${
                isActive
                  ? 'bg-brand-sage text-white shadow-soft'
                  : 'text-brand-olive/70 hover:text-brand-olive hover:bg-brand-cream/60'
              }`}
            >
              <Icon size={13} className="shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROGRESS & ACHIEVEMENTS */}
      {subTab === 'progress' && (
        <div className="flex flex-col gap-3.5 duration-300">
          {/* Compact 3-Column Stats Strip — unified with HomeView */}
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-white rounded-xl p-3 border border-brand-sand/50 shadow-soft flex flex-col justify-between text-right">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-brand-olive/70">הוכנסו</span>
                <span className="text-xs font-extrabold text-brand-sage">{progressPercentage}%</span>
              </div>
              <div className="mt-1">
                <span className="font-serif text-xl font-bold text-brand-olive leading-none">
                  {progress.completed}
                </span>
                <span className="text-xs font-bold text-brand-olive/70 mr-0.5">/{progress.total}</span>
              </div>
              <div className="w-full h-1 bg-brand-sand/60 rounded-full overflow-hidden mt-1.5">
                <div
                  className="h-full bg-brand-sage rounded-full transition-all"
                  style={{ width: `${progressPercentage}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-brand-olive/70 mt-1">{progress.tried} נוסו</span>
            </div>

            <div className="bg-white rounded-xl p-3 border border-brand-sand/50 shadow-soft flex flex-col justify-between text-right">
              <div className="flex items-center gap-1 text-brand-sage">
                <CheckCircle2 size={13} />
                <span className="text-xs font-bold text-brand-olive/70">בתהליך</span>
              </div>
              <span className="font-serif text-xl font-bold text-brand-olive leading-none mt-1">
                {progress.inProgress}
              </span>
              <span className="text-xs font-bold text-brand-olive/70 mt-1">1–2 טעימות</span>
            </div>

            <div
              className={`rounded-xl p-3 border shadow-soft flex flex-col justify-between text-right ${
                avoidFoods.length > 0 ? 'bg-red-50/50 border-red-200' : 'bg-white border-brand-sand/50'
              }`}
            >
              <div className="flex items-center gap-1 text-red-600">
                <AlertCircle size={13} />
                <span className="text-xs font-bold text-brand-olive/70">רגישויות</span>
              </div>
              <span
                className={`font-serif text-xl font-bold leading-none mt-1 ${
                  avoidFoods.length > 0 ? 'text-red-700' : 'text-brand-olive'
                }`}
              >
                {avoidFoods.length}
              </span>
              <span className="text-xs font-bold text-brand-olive/70 mt-1">זוהתה תגובה</span>
            </div>
          </div>

          {/* Balanced 3x2 Milestone Badges Grid */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 text-right">
            <div className="flex justify-between items-center">
              <h3 className="font-serif text-sm font-bold text-[#2D2D2D] flex items-center gap-1.5">
                <Award className="text-brand-sage" size={16} />
                הישגים ומדליות
              </h3>
              <span className="text-xs font-bold bg-brand-cream text-brand-sage border border-brand-sand/60 px-2 py-0.5 rounded-full">
                {unlockedBadgesCount}/{badges.length} הושגו
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {badges.map((badge, idx) => {
                const isUnlocked = badge.current >= badge.target;
                const pct = Math.min(Math.round((badge.current / badge.target) * 100), 100);
                return (
                  <div
                    key={idx}
                    className={`p-2.5 border rounded-xl flex flex-col items-center text-center gap-1 relative overflow-hidden ${
                      isUnlocked
                        ? 'bg-brand-cream/45 border-brand-sage/35 text-brand-olive'
                        : 'bg-gray-50/60 border-gray-200/80 text-gray-400 opacity-80'
                    }`}
                  >
                    <span className={`text-xl leading-none ${isUnlocked ? '' : 'grayscale'}`}>{badge.icon}</span>
                    <span
                      className={`text-xs font-bold leading-tight line-clamp-1 ${
                        isUnlocked ? 'text-brand-sage' : 'text-gray-500'
                      }`}
                    >
                      {badge.title}
                    </span>
                    <span className="text-xs font-semibold text-brand-olive/70 leading-none">{badge.desc}</span>
                    <div className="w-full mt-0.5">
                      <div className="w-full h-1 bg-brand-sand/60 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isUnlocked ? 'bg-brand-sage' : 'bg-gray-300'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[8px] font-bold text-brand-olive/70 mt-0.5 block">
                        {Math.min(badge.current, badge.target)}/{badge.target}
                      </span>
                    </div>
                    {!isUnlocked && (
                      <div className="absolute top-1.5 left-1.5 text-gray-300">
                        <Lock size={9} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Collapsible Compact Stage Progress */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-2 text-right">
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-serif text-sm font-bold text-[#2D2D2D]">התקדמות לפי שלבי חשיפה</h3>
              <span className="text-xs font-bold text-brand-olive/70">לחצו לפירוט</span>
            </div>

            {([1, 2, 3] as const).map((stageNum) => {
              const stage = STAGES_CONFIG[stageNum];
              const totalInStage = foods.filter(f => (f.recommendedPhase || 1) === stageNum).length;
              const completedInStage = completedFoods.filter(f => (f.recommendedPhase || 1) === stageNum);
              const stagePct = totalInStage > 0 ? Math.round((completedInStage.length / totalInStage) * 100) : 0;
              const isOpen = expandedStage === stageNum;

              return (
                <div
                  key={stageNum}
                  className="border border-brand-sand/50 rounded-xl overflow-hidden bg-brand-cream/20"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedStage(isOpen ? null : stageNum)}
                    className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-right hover:bg-brand-cream/50 transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded shrink-0 ${
                          completedInStage.length > 0
                            ? 'bg-brand-sage text-white'
                            : 'bg-brand-sand/50 text-brand-olive/70'
                        }`}
                      >
                        {stage.label}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-brand-olive truncate">{stage.title}</div>
                        <div className="text-xs font-semibold text-brand-olive/70">{stage.ageBadge}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex flex-col items-end gap-0.5">
                        <span className="text-xs font-extrabold text-brand-sage">
                          {completedInStage.length}/{totalInStage}
                        </span>
                        <div className="w-12 h-1 bg-brand-sand/70 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-brand-sage rounded-full"
                            style={{ width: `${stagePct}%` }}
                          />
                        </div>
                      </div>
                      <ChevronDown
                        size={15}
                        className={`text-brand-sage/70 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-2 bg-white border-t border-brand-sand/40 flex flex-col gap-2">
                      <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed">
                        {stage.description}
                      </p>
                      {completedInStage.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {completedInStage.map(f => (
                            <span
                              key={f.id}
                              className="text-xs bg-brand-cream border border-brand-sand/60 text-brand-sage px-2 py-0.5 rounded font-bold flex items-center gap-1"
                            >
                              <span>{f.icon}</span>
                              <span>{f.name}</span>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-brand-olive/70 font-bold">
                          טרם הושלמו מזונות משלב זה
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: PROFILE, REMINDERS & PARTNER SYNC */}
      {subTab === 'profile' && (
        <div className="flex flex-col gap-3.5 duration-300">
          {/* Baby Details & Multi-Profile Management */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3.5 text-right">
            <h3 className="font-serif text-sm font-bold text-[#2D2D2D]">פרטי תינוק/ת ופרופילים</h3>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-brand-olive/70">שם התינוק/ת</label>
                <input
                  type="text"
                  maxLength={60}
                  value={activeProfile?.name || ''}
                  onChange={(e) => updateActiveProfile({ name: e.target.value })}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) {
                      updateActiveProfile({ name: 'התינוק/ת' });
                    }
                  }}
                  className="p-2.5 bg-brand-cream/35 border border-brand-sand rounded-lg text-xs font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage/30 transition-all"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-brand-olive/70">תאריך לידה</label>
                <input
                  type="date"
                  max={todayLocal}
                  value={activeProfile?.birthDate || ''}
                  onChange={(e) => updateActiveProfile({ birthDate: e.target.value })}
                  className="p-2.5 bg-brand-cream/35 border border-brand-sand rounded-lg text-xs font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage/30 transition-all"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold text-brand-olive/70">איך לפנות לתינוק/ת באפליקציה</span>
              <BabySexPicker value={activeProfile?.sex} onChange={(sex) => updateActiveProfile({ sex })} />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-brand-olive/70">רקע רפואי (משנה את ההמלצות)</span>
              <HealthBackgroundFields
                gestationalWeeks={activeProfile?.gestationalWeeks}
                allergyRisk={activeProfile?.allergyRisk}
                onChange={(update) => updateActiveProfile(update)}
              />
              {hasAllergyRisk(activeProfile?.allergyRisk) && (
                <label className="flex items-start gap-2.5 p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeProfile?.allergyRiskDoctorApproved)}
                    onChange={(e) =>
                      updateActiveProfile({ allergyRiskDoctorApproved: e.target.checked || undefined })
                    }
                    className="mt-0.5 w-5 h-5 accent-[#475B4C] shrink-0"
                  />
                  <span className="text-xs font-bold text-amber-950 leading-snug">
                    התייעצתי עם הרופא — אפשר לכלול אלרגנים בהמלצה היומית
                  </span>
                </label>
              )}
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={!activeProfile?.supplementsHidden}
                onChange={(e) => updateActiveProfile({ supplementsHidden: !e.target.checked || undefined })}
                className="mt-0.5 w-5 h-5 accent-[#475B4C] shrink-0"
              />
              <span className="text-sm font-semibold text-brand-olive leading-snug">
                הצגת סימון יומי של ויטמין D וברזל במסך הבית (לפי גיל)
              </span>
            </label>

            <div className="h-px bg-brand-sand/45" />

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-brand-olive/70">פרופילים במכשיר ({profiles.length})</span>
                {!isAddingProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      // Free plan: one baby. The paywall explains Premium before the parent types a name.
                      if (profiles.length >= FREE_PROFILE_LIMIT && !premium.requirePremium('babies')) return;
                      setIsAddingProfile(true);
                    }}
                    className="text-xs font-bold text-brand-sage flex items-center gap-1 hover:underline"
                  >
                    <UserPlus size={13} />
                    <span>הוספת פרופיל</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                {profiles.map(p => (
                  <div key={p.id} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => switchProfile(p.id)}
                      className={`flex-1 flex items-center justify-between px-3 py-2 rounded-lg border transition-all ${
                        p.id === activeProfile?.id
                          ? 'bg-brand-cream border-brand-sage text-brand-sage font-bold'
                          : 'bg-white border-brand-sand/50 text-brand-olive/70 hover:bg-brand-cream/50'
                      }`}
                    >
                      <span className="text-xs">{p.name}</span>
                      {p.id === activeProfile?.id && <CheckCircle2 size={14} className="text-brand-sage" />}
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProfile(p.id, p.name)}
                        title="מחיקת פרופיל"
                        aria-label={`מחיקת הפרופיל של ${p.name}`}
                        className="p-2 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}

                {isAddingProfile && (
                  <form
                    onSubmit={handleAddProfile}
                    className="bg-brand-cream/40 border border-dashed border-brand-sage/30 p-3 rounded-lg flex flex-col gap-2 mt-1"
                  >
                    <input
                      autoFocus
                      type="text"
                      maxLength={60}
                      placeholder="שם התינוק/ת..."
                      value={newProfileName}
                      onChange={e => setNewProfileName(e.target.value)}
                      className="w-full bg-white border border-brand-sand rounded-lg p-2 text-xs font-semibold focus:ring-2 focus:ring-brand-sage/10 outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 bg-brand-sage text-white py-2 rounded-lg text-xs font-bold active:scale-95 transition-all"
                      >
                        הוספה
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAddingProfile(false)}
                        className="flex-1 bg-white text-brand-olive/70 py-2 rounded-lg text-xs font-bold border border-brand-sand"
                      >
                        ביטול
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>

          {/* Daily Reminders Card */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 text-right">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell size={16} className="text-brand-sage" />
                <div>
                  <h3 className="font-serif text-sm font-bold text-[#2D2D2D] leading-tight">תזכורות יומיות</h3>
                  <span className="text-xs font-semibold text-brand-olive/70">
                    {reminderEnabled ? `פעיל לשעה ${reminderTime}` : 'כבוי כרגע'}
                  </span>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-brand-sand peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-sage" />
              </label>
            </div>

            {reminderEnabled && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-brand-olive/70">שעת התזכורת</label>
                    <input
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      className="p-2 bg-brand-cream/40 border border-brand-sand rounded-lg text-xs font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/10"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-bold text-brand-olive/70">סוג התזכורת</label>
                    <select
                      value={reminderType}
                      onChange={(e) => setReminderType(e.target.value)}
                      className="p-2 bg-brand-cream/40 border border-brand-sand rounded-lg text-xs font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/10"
                    >
                      <option value="both">הכול (חשיפה + תיעוד)</option>
                      <option value="tastes">רעיונות לחשיפה</option>
                      <option value="log">תיעוד ביומן</option>
                    </select>
                  </div>
                </div>

                {notificationPerm === 'denied' && (
                  <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                    {isNativeApp()
                      ? 'ההתראות כבויות לטעימלי. אפשרו אותן בהגדרות הטלפון ← אפליקציות ← טעימלי.'
                      : 'התראות דפדפן חסומות במכשיר. השתמשו בכפתור היומן למטה לתזכורת אמינה גם כשהאפליקציה סגורה.'}
                  </div>
                )}

                <div className={`grid ${isNativeApp() ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
                  <button
                    type="button"
                    onClick={handleSaveReminders}
                    className="bg-brand-sage text-white py-2 px-2 rounded-lg text-xs font-bold active:scale-98 transition-all shadow-soft"
                  >
                    שמירת תזכורת
                  </button>
                  {!isNativeApp() && (
                  <button
                    type="button"
                    onClick={handleDownloadCalendarReminder}
                    className="flex items-center justify-center gap-1.5 py-2 px-2 bg-brand-cream/60 border border-brand-sand rounded-lg text-xs font-bold text-brand-sage hover:bg-brand-cream transition-all"
                  >
                    <CalendarPlus size={13} />
                    <span>ליומן הטלפון (.ics)</span>
                  </button>
                  )}
                </div>
              </>
            )}

            {!reminderEnabled && isReminderDirty && (
              <button
                type="button"
                onClick={handleSaveReminders}
                className="bg-brand-sage text-white py-2 rounded-lg text-xs font-bold active:scale-98 transition-all shadow-soft"
              >
                שמירת כיבוי תזכורות
              </button>
            )}
          </div>

          {/* Partner Sync Collapsible Card — replaced by account-based sharing when the cloud is set up */}
          {!cloudConfigured && (
          <div className="bg-white rounded-xl border border-brand-sand/50 shadow-soft overflow-hidden text-right">
            <button
              type="button"
              onClick={() => {
                setIsSyncOpen(!isSyncOpen);
                setSyncStatusMsg(null);
              }}
              className="flex items-center justify-between p-4 hover:bg-brand-cream/30 transition-colors text-right w-full"
            >
              <div className="flex items-center gap-2.5">
                <Users size={16} className="text-brand-sage" />
                <div>
                  <span className="text-sm font-bold text-[#2D2D2D] font-serif block leading-tight">
                    סנכרון עם בן/בת הזוג
                  </span>
                  <span className="text-xs font-semibold text-brand-olive/70">
                    העברת התקדמות וטעימות באמצעות קוד סנכרון
                  </span>
                </div>
              </div>
              <ChevronDown
                size={16}
                className={`text-brand-sage/70 transition-transform ${isSyncOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {isSyncOpen && (
              <div className="p-4 pt-3 bg-white border-t border-brand-sand/40 flex flex-col gap-3 text-right">
                <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed">
                  העתיקו קוד קומפקטי של {activeProfile?.name || 'התינוק/ת'} ושלחו בוואטסאפ (להעברה מלאה כולל תמונות — השתמשו בגיבוי JSON בלשונית "דוחות וגיבוי").
                  בהדבקת קוד, הטעימות שבו מתווספות לטעימות שכבר במכשיר — שום דבר לא נמחק.
                </p>
                <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5 font-bold leading-relaxed">
                  הקוד כולל את שם התינוק, תאריך הלידה והטעימות, ואינו מוצפן. שלחו אותו רק לבן/בת הזוג.
                </p>

                <button
                  type="button"
                  onClick={handleCopySyncCode}
                  className="bg-brand-cream border border-brand-sand text-brand-sage hover:bg-brand-sand/40 py-2.5 rounded-lg text-xs font-bold active:scale-98 transition-all"
                >
                  1. העתקת קוד סנכרון ללוח
                </button>

                <form
                  onSubmit={handleImportSyncCode}
                  className="bg-brand-cream/35 border border-brand-sand/65 p-3 rounded-lg flex flex-col gap-2"
                >
                  <label className="text-xs font-bold text-brand-sage">2. הדבקת קוד שהתקבל מבן/בת הזוג</label>
                  <textarea
                    value={syncCodeToPaste}
                    onChange={(e) => setSyncCodeToPaste(e.target.value)}
                    placeholder="הדביקו את קוד הסנכרון כאן..."
                    dir="ltr"
                    className="w-full bg-white border border-brand-sand rounded-lg p-2 text-xs font-mono outline-none focus:ring-2 focus:ring-brand-sage/10 h-16 resize-none"
                  />
                  <button
                    type="submit"
                    className="bg-brand-sage text-white py-2 rounded-lg text-xs font-bold active:scale-98 transition-all"
                  >
                    סנכרן נתונים במכשיר זה
                  </button>
                </form>

                {syncStatusMsg && (
                  <div
                    className={`p-2 rounded text-xs font-bold text-center ${
                      syncStatusMsg.startsWith('שגיאה')
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-green-50 text-brand-sage border border-brand-sand'
                    }`}
                  >
                    {syncStatusMsg}
                  </div>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      )}

      {/* TAB 3: REPORTS, EXPORT & BACKUP */}
      {subTab === 'account' && cloudConfigured && <AccountPanel />}

      {subTab === 'data' && (
        <div className="flex flex-col gap-3.5 duration-300">
          {/* Clinical Medical Report Card */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 text-right">
            <div>
              <h3 className="font-serif text-sm font-bold text-[#2D2D2D]">
                📋 דו"ח לרופא או לטיפת חלב (PDF)
              </h3>
              <p className="text-xs text-brand-olive/70 font-semibold mt-0.5 leading-relaxed">
                בסיסי: חשד לתגובות, סטטוס האלרגנים, התקדמות וטעימות של השבועיים האחרונים. מפורט: גם גרפים, יומן מלא
                ומעקב תוספים.
              </p>
            </div>
            <DoctorReportButtons />
            <button
              type="button"
              onClick={shareMedicalWhatsApp}
              className="flex items-center justify-center gap-1.5 p-2.5 bg-[#25D366]/10 border border-[#25D366]/30 text-[#128C7E] hover:bg-[#25D366]/20 rounded-lg font-bold text-xs shadow-soft transition-all active:scale-98"
            >
              <span>💬 סיכום קצר בוואטסאפ</span>
            </button>
          </div>

          {/* Backup, Excel Export & JSON Restore Card */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 text-right">
            <div>
              <h3 className="font-serif text-sm font-bold text-[#2D2D2D]">גיבוי, ייצוא ושחזור</h3>
              <span className="text-xs font-bold text-brand-olive/70">
                שמירה מקומית מלאה במכשיר כולל תמונות
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (await exportBackupJSON(profiles, activeProfileId, activeProfile?.name)) {
                    showToast(isNativeApp() ? 'קובץ הגיבוי מוכן לשיתוף.' : 'קובץ הגיבוי (JSON) נשמר בהצלחה!', {
                      type: 'success',
                    });
                  }
                }}
                className="flex items-center justify-center gap-1.5 p-2.5 bg-brand-cream border border-brand-sand/60 text-brand-olive hover:bg-brand-sand/40 transition-all rounded-lg font-bold text-xs shadow-soft"
                title="ייצוא קובץ JSON לשחזור נתונים במכשיר אחר"
              >
                <Download size={14} />
                <span>גיבוי מלא (JSON)</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                className="flex items-center justify-center gap-1.5 p-2.5 bg-brand-cream border border-brand-sand/60 text-brand-olive hover:bg-brand-sand/40 transition-all rounded-lg font-bold text-xs shadow-soft"
                title="ייצוא קובץ Excel מפורט לצפייה בטבלה"
              >
                <FileSpreadsheet size={14} />
                <span>ייצוא ל-Excel</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-brand-sand/80 hover:border-brand-sage/40 text-brand-olive/70 hover:text-brand-sage transition-all rounded-lg font-bold text-xs bg-brand-cream/25"
            >
              <Upload size={14} />
              <span>טעינת קובץ גיבוי לשחזור (.json)</span>
            </button>
            <input
              type="file"
              ref={jsonInputRef}
              onChange={handleJSONImport}
              accept=".json,application/json"
              className="hidden"
            />
          </div>

          {/* About and legal */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-2 text-right">
            <h3 className="font-serif text-sm font-bold text-brand-olive">{MEDICAL_DISCLAIMER_TITLE}</h3>
            <p className="text-xs text-brand-olive/80 font-semibold leading-relaxed">{MEDICAL_DISCLAIMER_TEXT}</p>
            <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed">
              מקורות עיקריים: חוזר אגף התזונה של משרד הבריאות על הזנת תינוקות ופעוטות (אוקטובר 2021) והנחיות עזרה ראשונה
              לתינוקות. הנתונים שתזינו נשמרים במכשיר זה
              {cloudConfigured ? ', ונשמרים גם בענן רק אם בחרתם להיכנס לחשבון.' : ' בלבד ואינם נשלחים לשרת.'}
            </p>
            <p className="text-xs font-bold text-brand-olive/80 flex gap-3">
              <a href={legalUrl(PRIVACY_POLICY_URL, isNativeApp())} target="_blank" rel="noopener" className="underline">
                מדיניות הפרטיות
              </a>
              <a href={legalUrl(TERMS_URL, isNativeApp())} target="_blank" rel="noopener" className="underline">
                תנאי השימוש
              </a>
            </p>
          </div>

          {/* App Info / Version — Unified טעימלי Branding */}
          <div className="text-center opacity-55 pt-1">
            <p className="text-xs font-bold tracking-wide text-brand-sage">טעימלי • TeimaLI v2.0</p>
            <p className="text-xs font-medium text-brand-olive/70 mt-0.5">
              יומן טעימות ראשונות — נעשה באהבה להורים טריים
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
