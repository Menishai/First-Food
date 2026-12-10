import React, { useState, useRef, useEffect } from 'react';
import { useFoodContext } from '../context';
import { getBabyAge, getLocalDateString } from '../utils/babyUtils';
import { exportBackupJSON, exportAllToExcel, printMedicalPDFAll } from '../utils/exportUtils';
import {
  compressImage,
  encodeUtf8Base64,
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
  ChevronLeft,
  Trash2,
  CalendarPlus,
  Award,
  Lock,
} from 'lucide-react';

interface SettingsViewProps {
  setIsGuidelinesOpen: (open: boolean) => void;
}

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

  const [newProfileName, setNewProfileName] = useState('');
  const [isAddingProfile, setIsAddingProfile] = useState(false);
  const [isEditingProfileOpen, setIsEditingProfileOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const [isReminderOpen, setIsReminderOpen] = useState(false);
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
      title: 'אישור סנכרון פרופיל',
      message: `האם לסנכרן ולעדכן את נתוני הפרופיל הנוכחי עם הנתונים של ${sanitized.name}?`,
      confirmLabel: 'סנכרן נתונים',
      cancelLabel: 'ביטול',
    });

    if (!accepted) return;

    updateActiveProfile({
      name: sanitized.name,
      birthDate: sanitized.birthDate || activeProfile?.birthDate,
      avatar: sanitized.avatar || activeProfile?.avatar,
      reminderEnabled:
        sanitized.reminderEnabled !== undefined
          ? sanitized.reminderEnabled
          : activeProfile?.reminderEnabled,
      reminderTime: sanitized.reminderTime || activeProfile?.reminderTime,
      reminderType: sanitized.reminderType || activeProfile?.reminderType,
      foods: sanitized.foods,
    });

    setSyncStatusMsg(`נתוני הפרופיל של ${sanitized.name} סונכרנו בהצלחה!`);
    setSyncCodeToPaste('');
    showToast(`נתוני הפרופיל של ${sanitized.name} סונכרנו בהצלחה!`, { type: 'success' });
  };

  const handleSaveReminders = async () => {
    updateActiveProfile({
      reminderEnabled,
      reminderTime,
      reminderType,
    });

    if (!reminderEnabled) {
      showToast('התזכורות היומיות כובו.', { type: 'info' });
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

  const handleExportExcel = () => {
    const ok = exportAllToExcel(foods, activeProfile?.name);
    if (ok) {
      showToast('קובץ ה-Excel ירד בהצלחה!', { type: 'success' });
    } else {
      showToast('אירעה שגיאה בייצוא ל-Excel.', { type: 'error' });
    }
  };

  const handlePrintMedicalReport = () => {
    const ok = printMedicalPDFAll(foods, activeProfile?.name, activeProfile?.birthDate, babyAge);
    if (!ok) {
      showToast('הדפדפן חסם חלון קופץ להדפסה. אפשרו חלונות קופצים ונסו שוב.', { type: 'warning' });
    }
  };

  const babyAge = getBabyAge(activeProfile?.birthDate);
  const todayLocal = getLocalDateString();

  // Statistics calculation (denominator matches actual library size!)
  const triedFoods = foods.filter(f => f.attempts.length > 0);
  const completedFoods = foods.filter(f => f.status === 'הושלם');
  const avoidFoods = foods.filter(f => f.status === 'רגישות/תגובה');

  const totalLibraryCount = Math.max(foods.length, 1);
  const progressPercentage = Math.min(Math.round((triedFoods.length / totalLibraryCount) * 100), 100);

  // Earliest tasting date if any
  const allDates = foods.flatMap(f => f.attempts.map(a => a.date)).sort();
  const firstTastingDate = allDates[0]
    ? new Date(Number(allDates[0].slice(0, 4)), Number(allDates[0].slice(5, 7)) - 1, Number(allDates[0].slice(8, 10))).toLocaleDateString('he-IL')
    : null;

  // Timeline Phase breakdown
  const phase1Foods = completedFoods.filter(f => f.recommendedPhase === 1);
  const phase2Foods = completedFoods.filter(f => f.recommendedPhase === 2);
  const phase3Foods = completedFoods.filter(f => f.recommendedPhase === 3);

  const shareMedicalWhatsApp = () => {
    const completedList = foods.filter(f => f.status === 'הושלם');
    const sensitiveList = foods.filter(f => f.status === 'רגישות/תגובה');

    let text = `📋 *דו"ח טעימות עבור ${activeProfile?.name || 'התינוק/ת'}* 👶\n`;
    text += `גיל: ${babyAge || 'לא מוגדר'}\n`;
    text += `הופק בתאריך: ${new Date().toLocaleDateString('he-IL')}\n\n`;

    text += `✅ *מזונות שנחשפו בהצלחה (${completedList.length}):*\n`;
    text += completedList.length > 0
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
    <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Profile Overview Section */}
      <div className="bg-white rounded-xl p-6 border border-brand-sand/40 shadow-soft text-center flex flex-col items-center">
        <button
          type="button"
          className="w-20 h-20 bg-brand-cream rounded-full flex items-center justify-center relative group cursor-pointer overflow-hidden border border-brand-sand/50 shadow-soft shrink-0 mb-3"
          onClick={() => fileInputRef.current?.click()}
          aria-label="החלפת תמונת פרופיל"
        >
          {activeProfile?.avatar ? (
            <img src={activeProfile.avatar} alt={activeProfile.name} className="w-full h-full object-cover" />
          ) : (
            <span className="text-4xl text-brand-sage/50">👶</span>
          )}
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <Camera className="text-white" size={20} />
          </div>
        </button>
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleAvatarChange}
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
        />

        <h2 className="font-serif text-2xl font-bold text-[#2D2D2D]">
          המסע של {activeProfile?.name || 'התינוק/ת'}
        </h2>
        <p className="text-xs font-bold text-brand-olive/50 mt-1.5">
          {babyAge || 'גיל לא מוגדר'}
          {firstTastingDate ? ` • טעימה ראשונה: ${firstTastingDate}` : ''}
        </p>

        <div className="flex justify-center mt-4">
          <button
            type="button"
            onClick={() => setIsGuidelinesOpen(true)}
            className="text-[11px] font-bold bg-brand-cream text-brand-sage px-4 py-2 rounded-lg border border-brand-sand flex items-center gap-1.5 active:scale-98 transition-all shadow-soft"
          >
            <Info size={14} /> הנחיות בטיחות ודגשים
          </button>
        </div>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-2 gap-4">
        {/* Total Foods Card */}
        <div className="col-span-2 bg-white rounded-xl p-6 border border-brand-sand/40 shadow-soft flex items-center justify-between text-right">
          <div className="flex flex-col">
            <span className="text-[10px] font-bold text-brand-olive/45">סה"כ מאכלים שנוסו</span>
            <span className="font-serif text-4xl font-bold text-brand-olive mt-1">
              {triedFoods.length}
              <span className="text-base font-sans font-bold text-brand-olive/35 mr-1.5">/ {foods.length}</span>
            </span>
            <p className="text-xs text-brand-olive/60 mt-3 font-semibold leading-relaxed">
              {activeProfile?.name || 'התינוק/ת'} התנסה/תה ב-{triedFoods.length} מתוך {foods.length} המאכלים בספרייה!
            </p>
          </div>
          <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90">
              <circle cx="32" cy="32" r="26" stroke="#EFEEEB" strokeWidth="4" fill="transparent" />
              <circle
                cx="32"
                cy="32"
                r="26"
                stroke="#475B4C"
                strokeWidth="4"
                fill="transparent"
                strokeDasharray={2 * Math.PI * 26}
                strokeDashoffset={2 * Math.PI * 26 * (1 - progressPercentage / 100)}
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute text-[11px] font-bold text-brand-olive">{progressPercentage}%</span>
          </div>
        </div>

        {/* Safe Foods Card */}
        <div className="bg-white rounded-xl p-5 border border-brand-sand/40 shadow-soft flex flex-col items-start gap-1 text-right w-full">
          <div className="flex items-center gap-1.5 text-brand-sage mb-1.5">
            <CheckCircle2 size={18} />
            <span className="text-xs font-bold text-brand-olive">בטוחים לשימוש</span>
          </div>
          <span className="font-serif text-3xl font-bold text-brand-olive">{completedFoods.length}</span>
          <span className="text-[10px] text-brand-olive/45 font-bold mt-1">סבילות מאושרת</span>
        </div>

        {/* Avoid Foods Card */}
        <div
          className={`rounded-xl p-5 border shadow-soft flex flex-col items-start gap-1 text-right w-full ${
            avoidFoods.length > 0 ? 'bg-red-50/40 border-red-200' : 'bg-white border-brand-sand/40'
          }`}
        >
          <div className="flex items-center gap-1.5 text-red-600 mb-1.5">
            <AlertCircle size={18} />
            <span className="text-xs font-bold text-brand-olive">רגישות / להימנע</span>
          </div>
          <span className={`font-serif text-3xl font-bold ${avoidFoods.length > 0 ? 'text-red-700' : 'text-brand-olive'}`}>
            {avoidFoods.length}
          </span>
          <span className="text-[10px] text-brand-olive/45 font-bold mt-1">זוהתה תגובה</span>
        </div>
      </div>

      {/* Milestone Badges & Achievements (Balanced 6-badge grid) */}
      <div className="bg-white rounded-xl p-6 border border-brand-sand/40 shadow-soft flex flex-col gap-4 text-right">
        <div className="flex justify-between items-center">
          <h3 className="font-serif text-base font-bold text-[#2D2D2D] flex items-center gap-1.5">
            <Award className="text-brand-sage" size={18} />
            הישגים ומדליות
          </h3>
          <span className="text-[10px] font-bold text-brand-olive/45">חגיגת התקדמות</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            {
              title: 'גיבור/ת אלרגנים',
              desc: '3 אלרגנים בהצלחה',
              icon: '🛡️',
              current: foods.filter(f => f.isAllergen && f.status === 'הושלם').length,
              target: 3,
            },
            {
              title: 'אוהב/ת ירקות',
              desc: '5 ירקות בהצלחה',
              icon: '🥬',
              current: foods.filter(f => f.category === 'ירקות' && f.status === 'הושלם').length,
              target: 5,
            },
            {
              title: 'חובב/ת פירות',
              desc: '5 פירות בהצלחה',
              icon: '🍎',
              current: foods.filter(f => f.category === 'פירות' && f.status === 'הושלם').length,
              target: 5,
            },
            {
              title: 'חלבון חזק',
              desc: '3 חלבונים בהצלחה',
              icon: '🍗',
              current: foods.filter(f => f.category === 'חלבונים' && f.status === 'הושלם').length,
              target: 3,
            },
            {
              title: 'טועם/ת מתמיד/ה',
              desc: '10 טעימות ביומן',
              icon: '🏆',
              current: foods.reduce((acc, f) => acc + f.attempts.length, 0),
              target: 10,
            },
            {
              title: 'חצי מהדרך',
              desc: '25 מזונות שהושלמו',
              icon: '🌟',
              current: completedFoods.length,
              target: 25,
            },
          ].map((badge, idx) => {
            const isUnlocked = badge.current >= badge.target;
            const pct = Math.min(Math.round((badge.current / badge.target) * 100), 100);
            return (
              <div
                key={idx}
                className={`p-3 border rounded-xl flex flex-col items-center text-center gap-1.5 shadow-soft relative overflow-hidden ${
                  isUnlocked
                    ? 'bg-brand-cream/40 border-brand-sage/30 text-brand-olive'
                    : 'bg-gray-50/60 border-gray-200 text-gray-400 opacity-75'
                }`}
              >
                <span className={`text-2xl ${isUnlocked ? '' : 'grayscale'}`}>{badge.icon}</span>
                <div className="flex flex-col gap-0.5">
                  <span className={`text-[10px] font-bold leading-tight ${isUnlocked ? 'text-brand-sage' : 'text-gray-500'}`}>
                    {badge.title}
                  </span>
                  <span className="text-[9px] font-semibold text-brand-olive/45 leading-none">{badge.desc}</span>
                </div>
                <div className="w-full mt-1">
                  <div className="flex justify-between items-center text-[9px] font-bold mb-0.5">
                    <span>{pct}%</span>
                    <span>
                      {Math.min(badge.current, badge.target)}/{badge.target}
                    </span>
                  </div>
                  <div className="w-full h-1 bg-brand-sand/60 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isUnlocked ? 'bg-brand-sage' : 'bg-gray-300'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                {!isUnlocked && (
                  <div className="absolute top-1.5 right-1.5 text-gray-300">
                    <Lock size={10} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Introduction Timeline — synchronized with STAGES_CONFIG */}
      <div className="bg-white rounded-xl p-6 border border-brand-sand/40 shadow-soft flex flex-col gap-5 text-right">
        <h3 className="font-serif text-base font-bold text-[#2D2D2D] mb-1">התקדמות לפי שלבי חשיפה</h3>

        <div className="relative border-r-2 border-brand-sand/40 mr-3.5 space-y-6 pb-2" dir="rtl">
          {([3, 2, 1] as const).map((stageNum) => {
            const stage = STAGES_CONFIG[stageNum];
            const stageFoods = stageNum === 1 ? phase1Foods : stageNum === 2 ? phase2Foods : phase3Foods;

            return (
              <div key={stageNum} className="relative pr-6">
                <div
                  className={`absolute -right-[7px] top-1.5 w-3.5 h-3.5 rounded-full border-2 border-white shadow-soft ${
                    stageFoods.length > 0 ? 'bg-brand-sage' : 'bg-brand-sand'
                  }`}
                />
                <div className="flex flex-col gap-1">
                  <div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded shadow-soft ${
                        stageFoods.length > 0
                          ? 'bg-brand-cream text-brand-sage border border-brand-sand'
                          : 'bg-brand-sand/30 text-brand-olive/50'
                      }`}
                    >
                      {stage.label}: {stage.ageBadge}
                    </span>
                  </div>
                  <h4 className="text-xs font-bold text-brand-olive mt-1.5">{stage.title}</h4>
                  <p className="text-[11px] text-brand-olive/60 font-semibold leading-relaxed">
                    {stage.description}
                  </p>
                  {stageFoods.length > 0 ? (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {stageFoods.map(f => (
                        <span
                          key={f.id}
                          className="text-[10px] bg-brand-cream border border-brand-sand/50 text-brand-sage px-2.5 py-0.5 rounded font-bold flex items-center gap-1 shadow-soft"
                        >
                          <span>{f.icon}</span>
                          <span>{f.name}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[10px] text-brand-olive/35 font-bold mt-1.5 block">
                      טרם הושלמו מזונות משלב זה
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Settings & Profiles collapsible */}
      <div className="bg-white rounded-xl p-6 border border-brand-sand/40 shadow-soft text-right">
        <button
          type="button"
          onClick={() => setIsEditingProfileOpen(!isEditingProfileOpen)}
          className="flex justify-between items-center w-full text-right"
        >
          <span className="font-serif text-base font-bold text-[#2D2D2D]">הגדרות וניהול פרופילים</span>
          <ChevronDown
            size={18}
            className={`text-brand-sage transition-transform duration-300 ${isEditingProfileOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {isEditingProfileOpen && (
          <div className="mt-5 flex flex-col gap-6 animate-in fade-in slide-in-from-top-2 duration-300">
            {/* Active Profile Editor Form */}
            <div className="bg-brand-cream/30 border border-brand-sand/50 p-4 rounded-xl flex flex-col gap-4 shadow-soft">
              <span className="text-[10px] font-bold text-brand-primary-container">עדכון פרטי תינוק/ת</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-brand-olive/50">שם התינוק/ת</label>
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
                    className="p-3 bg-white border border-brand-sand rounded-lg text-xs font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage/30 shadow-soft transition-all"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-brand-olive/50">תאריך לידה</label>
                  <input
                    type="date"
                    max={todayLocal}
                    value={activeProfile?.birthDate || ''}
                    onChange={(e) => updateActiveProfile({ birthDate: e.target.value })}
                    className="p-3 bg-white border border-brand-sand rounded-lg text-xs font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage/30 shadow-soft transition-all"
                  />
                </div>
              </div>
            </div>

            {/* Profile switching */}
            <div className="flex flex-col gap-3">
              <span className="text-[10px] font-bold text-brand-olive/45">החלפת פרופיל</span>
              <div className="flex flex-col gap-2">
                {profiles.map(p => (
                  <div key={p.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => switchProfile(p.id)}
                      className={`flex-1 flex items-center justify-between p-3.5 rounded-xl border transition-all shadow-soft ${
                        p.id === activeProfile?.id
                          ? 'bg-brand-cream border-brand-sage text-brand-sage font-bold'
                          : 'bg-white border-brand-sand/40 text-brand-olive/60 hover:bg-brand-cream hover:border-brand-sand'
                      }`}
                    >
                      <span className="text-xs">{p.name}</span>
                      {p.id === activeProfile?.id && <CheckCircle2 size={16} className="text-brand-sage" />}
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProfile(p.id, p.name)}
                        title="מחיקת פרופיל"
                        aria-label={`מחיקת הפרופיל של ${p.name}`}
                        className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-colors shadow-soft"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}

                {isAddingProfile ? (
                  <form
                    onSubmit={handleAddProfile}
                    className="bg-white border-2 border-dashed border-brand-sage/20 p-4 rounded-xl flex flex-col gap-3 mt-1 shadow-soft"
                  >
                    <input
                      autoFocus
                      type="text"
                      maxLength={60}
                      placeholder="שם התינוק..."
                      value={newProfileName}
                      onChange={e => setNewProfileName(e.target.value)}
                      className="w-full bg-brand-cream border-none rounded-lg p-3 text-xs font-semibold focus:ring-2 focus:ring-brand-sage/10 outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 bg-brand-sage text-white py-2.5 rounded-lg text-xs font-bold active:scale-95 transition-all"
                      >
                        הוספה
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsAddingProfile(false)}
                        className="flex-1 bg-brand-cream text-brand-olive/60 py-2.5 rounded-lg text-xs font-bold active:scale-95 transition-all border border-brand-sand"
                      >
                        ביטול
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsAddingProfile(true)}
                    className="flex items-center justify-center p-3.5 rounded-xl border-2 border-dashed border-brand-sand/60 text-brand-olive/45 hover:text-brand-sage hover:border-brand-sage/30 transition-all gap-2"
                  >
                    <UserPlus size={16} />
                    <span className="text-xs font-bold">הוספת פרופיל נוסף</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Account & Data buttons */}
      <div className="bg-white rounded-xl p-6 border border-brand-sand/40 shadow-soft flex flex-col gap-4 text-right">
        <h3 className="font-serif text-base font-bold text-[#2D2D2D]">חשבון ונתונים</h3>
        <div className="flex flex-col gap-2.5">
          {/* Reminders Accordion (Hybrid PWA + .ics Calendar Export) */}
          <div className="border border-brand-sand/45 rounded-xl overflow-hidden shadow-soft">
            <button
              type="button"
              onClick={() => setIsReminderOpen(!isReminderOpen)}
              className="flex items-center justify-between p-4 bg-brand-cream/30 hover:bg-brand-cream/60 transition-colors text-right w-full"
            >
              <div className="flex items-center gap-3">
                <Bell size={18} className="text-brand-sage" />
                <span className="text-xs font-bold text-brand-olive">תזכורות והתראות יומיות</span>
                {reminderEnabled && (
                  <span className="text-[10px] bg-brand-sage text-white px-2 py-0.5 rounded font-bold">
                    פעיל ({reminderTime})
                  </span>
                )}
              </div>
              <ChevronLeft
                size={16}
                className={`text-brand-sage/60 transition-transform ${isReminderOpen ? '-rotate-90' : ''}`}
              />
            </button>

            {isReminderOpen && (
              <div className="p-4 bg-white border-t border-brand-sand/40 flex flex-col gap-4 text-right animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-brand-olive">הפעלת תזכורות יומיות</span>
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
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold text-brand-olive/50">שעת התזכורת</label>
                      <input
                        type="time"
                        value={reminderTime}
                        onChange={(e) => setReminderTime(e.target.value)}
                        className="p-2.5 bg-brand-cream border border-brand-sand rounded-lg text-xs font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/10"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] font-bold text-brand-olive/50">סוג התזכורת</label>
                      <select
                        value={reminderType}
                        onChange={(e) => setReminderType(e.target.value)}
                        className="p-2.5 bg-brand-cream border border-brand-sand rounded-lg text-xs font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/10"
                      >
                        <option value="both">הכול (תזכורת חשיפה + רישום ביומן)</option>
                        <option value="tastes">רעיונות לחשיפה יומית בלבד</option>
                        <option value="log">תזכורת לתיעוד בלבד</option>
                      </select>
                    </div>

                    {notificationPerm === 'denied' && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                        התראות דפדפן חסומות כרגע בהגדרות המכשיר. ניתן להשתמש בתזכורת ליומן הטלפון למטה — היא עובדת גם כשהאפליקציה סגורה.
                      </div>
                    )}

                    <div className="p-3 rounded-lg bg-brand-cream/40 border border-brand-sand/60 flex flex-col gap-2">
                      <span className="text-[11px] font-bold text-brand-sage">
                        תזכורת אמינה ב-iOS ו-Android (יומן הטלפון)
                      </span>
                      <p className="text-[10px] text-brand-olive/60 font-semibold leading-relaxed">
                        מאחר שטעימלי פועלת כרגע כ-PWA מקומי בדפדפן, התראות דפדפן פועלות כשהאפליקציה פתוחה. להתראה יומית קבועה גם כשהדפדפן סגור — הוסיפו תזכורת חוזרת ליומן:
                      </p>
                      <button
                        type="button"
                        onClick={handleDownloadCalendarReminder}
                        className="flex items-center justify-center gap-2 py-2 px-3 bg-white border border-brand-sand rounded-lg text-xs font-bold text-brand-sage hover:bg-brand-cream transition-all shadow-soft"
                      >
                        <CalendarPlus size={14} />
                        הוספת תזכורת יומית ליומן (.ics)
                      </button>
                    </div>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleSaveReminders}
                  className="bg-brand-sage text-white py-2.5 rounded-lg text-xs font-bold active:scale-98 transition-all shadow-soft"
                >
                  שמירת הגדרות תזכורת
                </button>
              </div>
            )}
          </div>

          {/* Partner Sync Accordion */}
          <div className="border border-brand-sand/45 rounded-xl overflow-hidden shadow-soft">
            <button
              type="button"
              onClick={() => {
                setIsSyncOpen(!isSyncOpen);
                setSyncStatusMsg(null);
              }}
              className="flex items-center justify-between p-4 bg-brand-cream/30 hover:bg-brand-cream/60 transition-colors text-right w-full"
            >
              <div className="flex items-center gap-3">
                <Users size={18} className="text-brand-sage" />
                <span className="text-xs font-bold text-brand-olive font-serif">שיתוף וסנכרון עם בן/בת הזוג</span>
              </div>
              <ChevronLeft
                size={16}
                className={`text-brand-sage/60 transition-transform ${isSyncOpen ? '-rotate-90' : ''}`}
              />
            </button>

            {isSyncOpen && (
              <div className="p-4 bg-white border-t border-brand-sand/40 flex flex-col gap-4 text-right animate-in fade-in slide-in-from-top-2 duration-200">
                <p className="text-[11px] text-brand-olive/65 font-semibold leading-relaxed">
                  הנתונים בטעימלי נשמרים מקומית ומאובטחת במכשירכם. קוד הסנכרון מעביר את כל ההתקדמות, ההערות והמאכלים המותאמים של {activeProfile?.name || 'התינוק/ת'} בקוד קומפקטי המתאים לשליחה בוואטסאפ (להעברה מלאה כולל תמונות — השתמשו בקובץ גיבוי JSON למטה).
                </p>

                {/* Option 1: Copy Sync Code */}
                <div className="bg-brand-cream/35 border border-brand-sand/65 p-3 rounded-lg flex flex-col gap-2 shadow-soft">
                  <span className="text-[10px] font-bold text-brand-sage">1. ייצוא קוד סנכרון לשותף</span>
                  <p className="text-[10px] text-brand-olive/55">
                    לחצו להעתקת קוד הסנכרון ושלחו אותו לשותף/ה (WhatsApp וכדומה):
                  </p>
                  <button
                    type="button"
                    onClick={handleCopySyncCode}
                    className="bg-brand-cream border border-brand-sand text-brand-sage hover:bg-brand-sand/40 py-2.5 rounded-lg text-xs font-bold active:scale-98 transition-all flex items-center justify-center gap-2"
                  >
                    העתקת קוד סנכרון לקליפבורד
                  </button>
                </div>

                {/* Option 2: Paste Sync Code */}
                <form
                  onSubmit={handleImportSyncCode}
                  className="bg-brand-cream/35 border border-brand-sand/65 p-3 rounded-lg flex flex-col gap-3 shadow-soft"
                >
                  <span className="text-[10px] font-bold text-brand-sage">2. ייבוא קוד סנכרון מהשותף</span>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] text-brand-olive/55">הדביקו כאן את הקוד שקיבלתם מבן/בת הזוג:</label>
                    <textarea
                      value={syncCodeToPaste}
                      onChange={(e) => setSyncCodeToPaste(e.target.value)}
                      placeholder="הדביקו את קוד הסנכרון כאן..."
                      dir="ltr"
                      className="w-full bg-white border border-brand-sand rounded-lg p-2.5 text-[10px] font-mono outline-none focus:ring-2 focus:ring-brand-sage/10 h-20 resize-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="bg-brand-sage text-white py-2.5 rounded-lg text-xs font-bold active:scale-98 transition-all"
                  >
                    סנכרן נתונים במכשיר זה
                  </button>
                </form>

                {syncStatusMsg && (
                  <div
                    className={`p-2.5 rounded text-xs font-bold text-center ${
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

          <div className="bg-brand-cream/20 border border-brand-sand/45 rounded-xl p-4.5 flex flex-col gap-3 shadow-soft text-right">
            <span className="text-xs font-bold text-brand-sage flex items-center gap-1.5">
              📋 דו"ח רפואי קליני (לרופא, טיפת חלב או משפחה)
            </span>
            <p className="text-[11px] text-brand-olive/60 font-semibold leading-relaxed">
              הפיקו דו"ח מסודר המפרט את כל המזונות שנוסו, בדגש על 8 קבוצות האלרגנים ורגישויות שנצפו.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
              <button
                type="button"
                onClick={handlePrintMedicalReport}
                className="flex items-center justify-center gap-2 p-3 bg-white border border-brand-sand/65 text-brand-sage hover:bg-brand-cream rounded-lg font-bold text-xs shadow-soft transition-all active:scale-98"
              >
                <File size={14} />
                <span>הפקת דו"ח PDF (להדפסה)</span>
              </button>
              <button
                type="button"
                onClick={shareMedicalWhatsApp}
                className="flex items-center justify-center gap-2 p-3 bg-[#25D366]/10 border border-[#25D366]/30 text-[#128C7E] hover:bg-[#25D366]/20 rounded-lg font-bold text-xs shadow-soft transition-all active:scale-98"
              >
                <span>💬 שיתוף סיכום בוואטסאפ</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Backup & Restore section */}
      <div className="bg-white rounded-xl p-6 border border-brand-sand/40 shadow-soft flex flex-col gap-4 text-right">
        <div className="flex flex-col">
          <h3 className="font-serif text-base font-bold text-[#2D2D2D] mb-0.5">גיבוי ושחזור קבצים</h3>
          <span className="text-[10px] font-bold text-brand-olive/45">שמירה מקומית מלאה כולל תמונות</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              exportBackupJSON(profiles, activeProfileId, activeProfile?.name);
              showToast('קובץ הגיבוי (JSON) נשמר בהצלחה!', { type: 'success' });
            }}
            className="flex items-center justify-center gap-1.5 p-3 bg-brand-cream border border-brand-sand/60 text-brand-olive hover:bg-brand-sand/40 transition-all rounded-lg font-bold text-xs shadow-soft"
            title="ייצוא קובץ JSON לשחזור נתונים במכשיר אחר"
          >
            <Download size={14} />
            שמירת קובץ גיבוי (JSON)
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center justify-center gap-1.5 p-3 bg-brand-cream border border-brand-sand/60 text-brand-olive hover:bg-brand-sand/40 transition-all rounded-lg font-bold text-xs shadow-soft"
            title="ייצוא קובץ Excel מפורט לצפייה בטבלה"
          >
            <FileSpreadsheet size={14} />
            ייצוא ל-Excel (.xlsx)
          </button>
        </div>

        <div className="h-px bg-brand-sand/60 my-1" />

        <div className="flex flex-col gap-2">
          <span className="text-[10px] font-bold text-brand-olive/45 px-1">שחזור נתונים מגיבוי</span>
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="flex items-center justify-center gap-2 p-3.5 border-2 border-dashed border-brand-sand/80 hover:border-brand-sage/35 text-brand-olive/55 hover:text-brand-sage transition-all rounded-lg font-bold text-xs bg-brand-cream/30"
          >
            <Upload size={14} />
            טעינת קובץ גיבוי לשחזור (.json)
          </button>
          <input
            type="file"
            ref={jsonInputRef}
            onChange={handleJSONImport}
            accept=".json,application/json"
            className="hidden"
          />
        </div>
      </div>

      {/* App Info / Version — Unified טעימלי Branding */}
      <div className="text-center opacity-50 py-2">
        <p className="text-[11px] font-bold tracking-wide text-brand-sage">טעימלי • TeimaLI v2.0</p>
        <p className="text-[10px] font-medium text-brand-olive/70 mt-0.5">יומן טעימות ראשונות — נעשה באהבה להורים טריים</p>
      </div>
    </div>
  );
};
