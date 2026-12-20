import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Lock,
  Pill,
  Send,
  ShieldAlert,
  Utensils,
  X,
} from 'lucide-react';
import type { NotificationPreferences } from '../types';
import { useFoodContext } from '../context';
import { useModalA11y } from '../hooks/useModalA11y';
import { useToast } from './ToastProvider';
import { isNativeApp } from '../native/platform';
import {
  nativeNotificationPermission,
  reconcileNativeNotifications,
  requestNativeNotificationPermission,
  scheduleNativeTestNotification,
} from '../native/notifications';
import { loadAllergenWatches } from '../utils/allergenWatch';
import {
  getSupplementNotificationCopy,
  getSupplementReminderAgeStatus,
  resolveNotificationPrefs,
} from '../utils/notificationScheduler';
import {
  downloadCustomDailyICS,
  downloadDailyReminderICS,
  fireWebNotification,
  getNotificationPermissionStatus,
  supportsWebNotifications,
} from '../utils/reminderUtils';

interface NotificationsModalProps {
  onClose: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({ onClose }) => {
  const { profiles, activeProfile, updateActiveProfile } = useFoodContext();
  const { showToast } = useToast();
  const modalRef = useRef<HTMLDivElement>(null);
  useModalA11y(modalRef, onClose);

  const initial = resolveNotificationPrefs(activeProfile);
  const native = isNativeApp();

  const [privateLockScreen, setPrivateLockScreen] = useState(initial.privateLockScreen);

  // Category 1: Supplements (unified by default; optional split)
  const [suppEnabled, setSuppEnabled] = useState(initial.supplements.enabled);
  const [suppTime, setSuppTime] = useState(initial.supplements.time);
  const [suppSplit, setSuppSplit] = useState(initial.supplements.split);
  const [vitDTime, setVitDTime] = useState(initial.supplements.vitaminDTime);
  const [suppSkipLogged, setSuppSkipLogged] = useState(initial.supplements.skipIfLoggedToday);
  const [preemieEarlyIron, setPreemieEarlyIron] = useState(initial.supplements.preemieEarlyIron);

  const baseAgeStatus = activeProfile ? getSupplementReminderAgeStatus(activeProfile, new Date(), false) : null;
  const ageStatus = activeProfile ? getSupplementReminderAgeStatus(activeProfile, new Date(), preemieEarlyIron) : null;
  const isPreemieUnder4m = Boolean(baseAgeStatus?.isPreemie && baseAgeStatus.statusCode === 'vitd-only-under-4m');

  // Category 2: Daily feeding / taste-log reminder
  const [dailyEnabled, setDailyEnabled] = useState(initial.dailyFeeding.enabled);
  const [dailyTime, setDailyTime] = useState(initial.dailyFeeding.time);
  const [dailyType, setDailyType] = useState<'both' | 'tastes' | 'log'>(initial.dailyFeeding.type);
  const [dailySkipLogged, setDailySkipLogged] = useState(initial.dailyFeeding.skipIfLoggedToday);

  // Category 3: Allergen observation watch
  const [watchEnabled, setWatchEnabled] = useState(initial.allergenWatch.enabled);
  const [watchDuration, setWatchDuration] = useState<120 | 180>(initial.allergenWatch.durationMinutes);

  const [permStatus, setPermStatus] = useState<'granted' | 'denied' | 'default' | 'prompt' | 'unsupported'>(() =>
    native ? 'prompt' : getNotificationPermissionStatus()
  );
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!native) return;
    void nativeNotificationPermission().then(setPermStatus);
  }, [native]);

  const anyScheduledReminderEnabled = suppEnabled || dailyEnabled;

  const ensurePermission = async (): Promise<boolean> => {
    if (native) {
      let granted = (await nativeNotificationPermission()) === 'granted';
      if (!granted) granted = await requestNativeNotificationPermission();
      setPermStatus(granted ? 'granted' : 'denied');
      return granted;
    }
    if (!supportsWebNotifications()) {
      setPermStatus('unsupported');
      return false;
    }
    let perm = Notification.permission;
    if (perm === 'default') perm = await Notification.requestPermission();
    setPermStatus(perm);
    return perm === 'granted';
  };

  const handleTestNotification = async () => {
    setTesting(true);
    try {
      if (native) {
        const ok = await scheduleNativeTestNotification(privateLockScreen);
        setPermStatus(await nativeNotificationPermission());
        showToast(
          ok
            ? 'התראת ניסיון תישלח בעוד 3 שניות! (אפשר גם לנעול את המסך לבדיקה)'
            : 'ההתראות כבויות לטעימלי. אפשרו אותן בהגדרות הטלפון ← אפליקציות ← טעימלי.',
          { type: ok ? 'success' : 'warning' }
        );
        return;
      }

      const granted = await ensurePermission();
      if (!granted) {
        showToast('הרשאת ההתראות חסומה בדפדפן. השתמשו בכפתור היומן (.ics) לתזכורת אמינה.', { type: 'warning' });
        return;
      }
      const ok = fireWebNotification(
        privateLockScreen ? 'בדיקת התראה — טעימלי ✓' : 'טעימלי — ההתראות עובדות! 🔔',
        privateLockScreen
          ? 'ההתראות פעילות במכשיר זה בנוסח כללי.'
          : 'מעולה! התזכורות יופיעו בזמן שהאפליקציה פתוחה. לכיסוי כשהדפדפן סגור הוסיפו ליומן (.ics).',
        'teimali-test-notification'
      );
      showToast(ok ? 'התראת הניסיון נשלחה!' : 'לא הצלחנו לשלוח התראה בדפדפן זה.', {
        type: ok ? 'success' : 'warning',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleExportSupplementsICS = () => {
    const target =
      ageStatus?.iron && ageStatus?.vitaminD
        ? suppSplit
          ? 'iron'
          : 'both'
        : ageStatus?.iron
          ? 'iron'
          : 'vitaminD';
    const copy = getSupplementNotificationCopy(activeProfile?.name || '', target, privateLockScreen);
    downloadCustomDailyICS(copy.title, copy.body, suppTime, `תזכורת_תוספים_${activeProfile?.name || 'תינוק'}`);
    showToast('קובץ תזכורת יומית (.ics) לתוספים ירד! פתחו אותו להוספה ליומן.', { type: 'success' });
  };

  const handleExportVitDICS = () => {
    const copy = getSupplementNotificationCopy(activeProfile?.name || '', 'vitaminD', privateLockScreen);
    downloadCustomDailyICS(copy.title, copy.body, vitDTime, `תזכורת_ויטמין_D_${activeProfile?.name || 'תינוק'}`);
    showToast('קובץ תזכורת יומית (.ics) לוויטמין D ירד!', { type: 'success' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProfile) return;
    setSaving(true);
    try {
      const nextPrefs: NotificationPreferences = {
        privateLockScreen,
        supplements: {
          enabled: suppEnabled,
          time: suppTime,
          split: suppSplit,
          vitaminDTime: vitDTime,
          skipIfLoggedToday: suppSkipLogged,
          ...(isPreemieUnder4m ? { preemieEarlyIron } : {}),
        },
        dailyFeeding: {
          enabled: dailyEnabled,
          time: dailyTime,
          type: dailyType,
          skipIfLoggedToday: dailySkipLogged,
        },
        allergenWatch: {
          enabled: watchEnabled,
          durationMinutes: watchDuration,
        },
      };

      const updatedProfiles = profiles.map(p =>
        p.id === activeProfile.id
          ? {
              ...p,
              notificationPrefs: nextPrefs,
              reminderEnabled: dailyEnabled,
              reminderTime: dailyTime,
              reminderType: dailyType,
            }
          : p
      );

      updateActiveProfile({
        notificationPrefs: nextPrefs,
        reminderEnabled: dailyEnabled,
        reminderTime: dailyTime,
        reminderType: dailyType,
      });

      let permissionMissing = false;
      if (anyScheduledReminderEnabled) {
        const granted = await ensurePermission();
        if (!granted) permissionMissing = true;
      }

      if (native) {
        const activeWatchIds = new Set(loadAllergenWatches().map(w => w.notificationId));
        await reconcileNativeNotifications(updatedProfiles, activeWatchIds);
      }

      if (permissionMissing) {
        showToast(
          native
            ? 'ההגדרות נשמרו, אך ההתראות כבויות לטעימלי בהגדרות הטלפון.'
            : 'ההגדרות נשמרו! הרשאת הדפדפן חסומה — השתמשו ביומן הטלפון (.ics) לתזכורת אמינה.',
          { type: 'warning' }
        );
      } else {
        showToast('הגדרות ההתראות נשמרו ועדכנו את לוח התזכורות!', { type: 'success' });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const canSplitSupplements = Boolean(ageStatus?.iron && ageStatus?.vitaminD);
  const supplementsExpiredOrHidden = ageStatus?.statusCode === 'completed-18m' || ageStatus?.statusCode === 'hidden';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[180] flex items-end sm:items-center justify-center bg-brand-olive/35 backdrop-blur-sm"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-modal-title"
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        ref={modalRef}
        tabIndex={-1}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl flex flex-col max-h-[90dvh] overflow-hidden border border-brand-sand/50 pb-[env(safe-area-inset-bottom)] touch-pan-y outline-none"
      >
        {/* Header */}
        <div className="px-5 py-3.5 flex justify-between items-center border-b border-brand-sand/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-brand-cream text-brand-sage p-2 rounded-lg border border-brand-sand/40 shadow-soft">
              <Bell size={18} />
            </div>
            <div>
              <h2 id="notifications-modal-title" className="text-base font-serif font-bold text-brand-olive leading-none">
                התראות ותזכורות
              </h2>
              <p className="text-xs font-bold text-brand-olive/75 mt-0.5">
                הגדרות מקומיות למכשיר זה עבור {activeProfile?.name || 'הפרופיל הפעיל'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת חלון"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-brand-cream text-brand-olive/75"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-4 flex flex-col gap-3.5 no-scrollbar bg-brand-cream/25">
          {/* Permission & Test Notification Bar */}
          <div className="bg-white rounded-xl p-3.5 border border-brand-sand/60 shadow-soft flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2
                  size={16}
                  className={permStatus === 'granted' ? 'text-brand-sage shrink-0' : 'text-brand-olive/50 shrink-0'}
                />
                <span className="text-xs font-bold text-brand-olive">
                  {permStatus === 'granted'
                    ? 'הרשאת התראות פעילה במכשיר'
                    : permStatus === 'denied'
                      ? 'התראות כבויות בהגדרות המכשיר'
                      : permStatus === 'unsupported'
                        ? 'דפדפן ללא התראות Web — מומלץ יומן (.ics)'
                        : 'הרשאת התראות תתבקש בעת הפעלה'}
                </span>
              </div>
              <button
                type="button"
                disabled={testing}
                onClick={handleTestNotification}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-brand-cream border border-brand-sand text-brand-sage text-xs font-bold flex items-center gap-1.5 shrink-0 hover:bg-brand-sand/40 transition-colors disabled:opacity-50"
              >
                <Send size={13} />
                <span>{testing ? 'שולח...' : 'התראת ניסיון'}</span>
              </button>
            </div>

            {!native && (
              <p className="text-xs font-semibold text-brand-olive/75 leading-snug">
                בדפדפן התראות פועלות כשהאפליקציה פתוחה בלבד. לתזכורת אמינה כשהדפדפן סגור, הוסיפו את התזכורת ליומן הטלפון (.ics) או השתמשו באפליקציית iOS/Android.
              </p>
            )}
          </div>

          {/* 1. Supplements (Unified by default + optional split + two-parent safety) */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/60 shadow-soft flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-brand-cream text-brand-sage flex items-center justify-center shrink-0">
                  <Pill size={16} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-serif font-bold text-brand-olive leading-tight">
                    תוספים יומיים (ברזל וויטמין D)
                  </h3>
                  <p className="text-xs font-semibold text-brand-olive/70 mt-0.5">
                    {suppEnabled && !supplementsExpiredOrHidden
                      ? canSplitSupplements && suppSplit
                        ? `ברזל ב-${suppTime} · ויטמין D ב-${vitDTime}`
                        : `פעיל לשעה ${suppTime}`
                      : 'כבוי כרגע'}
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0" aria-label="הפעלת תזכורת תוספים">
                <input
                  type="checkbox"
                  checked={suppEnabled}
                  disabled={supplementsExpiredOrHidden}
                  onChange={e => setSuppEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-6 bg-brand-sand rounded-full peer peer-disabled:opacity-50 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-sage" />
              </label>
            </div>

            {ageStatus && (
              <p
                className={`text-xs font-semibold rounded-lg px-2.5 py-2 leading-snug ${
                  ageStatus.statusCode === 'completed-18m' || ageStatus.isPreemie
                    ? 'bg-amber-50 text-amber-950 border border-amber-200'
                    : 'bg-brand-cream/50 text-brand-olive/80 border border-brand-sand/50'
                }`}
              >
                {ageStatus.note}
              </p>
            )}

            {suppEnabled && !supplementsExpiredOrHidden && (
              <div className="flex flex-col gap-3 pt-1 border-t border-brand-sand/40">
                <div className={`grid ${canSplitSupplements && suppSplit ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="notif-supp-time" className="text-xs font-bold text-brand-olive/80">
                      {canSplitSupplements && suppSplit
                        ? 'שעת תזכורת לברזל 🩸'
                        : ageStatus?.iron && ageStatus?.vitaminD
                          ? 'שעת תזכורת מאוחדת (ברזל + ויטמין D)'
                          : ageStatus?.iron
                            ? 'שעת תזכורת לברזל 🩸'
                            : 'שעת תזכורת לויטמין D ☀️'}
                    </label>
                    <input
                      id="notif-supp-time"
                      type="time"
                      value={suppTime}
                      onChange={e => setSuppTime(e.target.value)}
                      className="p-2.5 bg-brand-cream/35 border border-brand-sand rounded-lg text-sm font-semibold text-brand-olive"
                    />
                  </div>

                  {canSplitSupplements && suppSplit && (
                    <div className="flex flex-col gap-1">
                      <label htmlFor="notif-vitd-time" className="text-xs font-bold text-brand-olive/80">
                        שעת תזכורת לוויטמין D ☀️
                      </label>
                      <input
                        id="notif-vitd-time"
                        type="time"
                        value={vitDTime}
                        onChange={e => setVitDTime(e.target.value)}
                        className="p-2.5 bg-brand-cream/35 border border-brand-sand rounded-lg text-sm font-semibold text-brand-olive"
                      />
                    </div>
                  )}
                </div>

                {isPreemieUnder4m && (
                  <label className="flex items-center gap-2 text-xs font-bold text-amber-950 bg-amber-50/70 border border-amber-200 rounded-lg px-2.5 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preemieEarlyIron}
                      onChange={e => setPreemieEarlyIron(e.target.checked)}
                      className="w-4 h-4 accent-[#475B4C] shrink-0"
                    />
                    <span>פג/ית: לכלול גם ברזל לפי הנחיית הרופא (לפני גיל 4 חודשים)</span>
                  </label>
                )}

                {canSplitSupplements && (
                  <label className="flex items-center gap-2 text-xs font-bold text-brand-olive/85 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={suppSplit}
                      onChange={e => setSuppSplit(e.target.checked)}
                      className="w-4 h-4 accent-[#475B4C]"
                    />
                    <span>פיצול לשתי שעות נפרדות (למשל ויטמין D בבוקר וברזל בצהריים/ערב)</span>
                  </label>
                )}

                <label className="flex items-center gap-2 text-xs font-bold text-brand-olive/85 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={suppSkipLogged}
                    onChange={e => setSuppSkipLogged(e.target.checked)}
                    className="w-4 h-4 accent-[#475B4C]"
                  />
                  <span>לדלג על תזכורת היום אם כבר סומן ביומן</span>
                </label>

                <div className="flex items-start gap-2 bg-amber-50/75 border border-amber-200 rounded-lg px-2.5 py-2 text-xs font-semibold text-amber-950 leading-snug">
                  <ShieldAlert size={14} className="text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    בטיחות שני הורים: ההתראה תמיד מזכירה לבדוק ביומן לפני מתן, כדי למנוע מנה כפולה של ברזל.
                  </span>
                </div>

                {!native && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExportSupplementsICS}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-cream border border-brand-sand text-brand-sage text-xs font-bold hover:bg-brand-sand/40"
                    >
                      <CalendarPlus size={14} />
                      <span>{canSplitSupplements && suppSplit ? 'ליומן — ברזל (.ics)' : 'ליומן — תוספים (.ics)'}</span>
                    </button>
                    {canSplitSupplements && suppSplit && (
                      <button
                        type="button"
                        onClick={handleExportVitDICS}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-cream border border-brand-sand text-brand-sage text-xs font-bold hover:bg-brand-sand/40"
                      >
                        <CalendarPlus size={14} />
                        <span>ליומן — ויטמין D (.ics)</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Daily Feeding / Taste-Log Reminder */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/60 shadow-soft flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-brand-cream text-brand-sage flex items-center justify-center shrink-0">
                  <Utensils size={16} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-serif font-bold text-brand-olive leading-tight">
                    תזכורת טעימות ותיעוד יומית
                  </h3>
                  <p className="text-xs font-semibold text-brand-olive/70 mt-0.5">
                    {dailyEnabled ? `פעיל לשעה ${dailyTime}` : 'כבוי כרגע'}
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0" aria-label="הפעלת תזכורת טעימות יומית">
                <input
                  type="checkbox"
                  checked={dailyEnabled}
                  onChange={e => setDailyEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-6 bg-brand-sand rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-sage" />
              </label>
            </div>

            {dailyEnabled && (
              <div className="flex flex-col gap-2.5 pt-1 border-t border-brand-sand/40">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="notif-daily-time" className="text-xs font-bold text-brand-olive/80">
                      שעת התזכורת
                    </label>
                    <input
                      id="notif-daily-time"
                      type="time"
                      value={dailyTime}
                      onChange={e => setDailyTime(e.target.value)}
                      className="p-2.5 bg-brand-cream/35 border border-brand-sand rounded-lg text-sm font-semibold text-brand-olive"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="notif-daily-type" className="text-xs font-bold text-brand-olive/80">
                      תוכן התזכורת
                    </label>
                    <select
                      id="notif-daily-type"
                      value={dailyType}
                      onChange={e => setDailyType(e.target.value as 'both' | 'tastes' | 'log')}
                      className="p-2.5 bg-brand-cream/35 border border-brand-sand rounded-lg text-sm font-semibold text-brand-olive"
                    >
                      <option value="both">הכול (טעימה + תיעוד)</option>
                      <option value="tastes">רעיון לטעימה</option>
                      <option value="log">תיעוד ביומן</option>
                    </select>
                  </div>
                </div>

                {dailyType === 'log' && (
                  <label className="flex items-center gap-2 text-xs font-bold text-brand-olive/85 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dailySkipLogged}
                      onChange={e => setDailySkipLogged(e.target.checked)}
                      className="w-4 h-4 accent-[#475B4C]"
                    />
                    <span>לדלג על תזכורת התיעוד היום אם כבר תועדה טעימה</span>
                  </label>
                )}

                {!native && (
                  <button
                    type="button"
                    onClick={() => {
                      downloadDailyReminderICS(activeProfile?.name || '', dailyTime, dailyType, privateLockScreen);
                      showToast('קובץ תזכורת טעימות (.ics) ירד!', { type: 'success' });
                    }}
                    className="self-start flex items-center gap-1.5 px-3 py-2 rounded-lg bg-brand-cream border border-brand-sand text-brand-sage text-xs font-bold hover:bg-brand-sand/40"
                  >
                    <CalendarPlus size={14} />
                    <span>ליומן הטלפון (.ics)</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 3. Post-Exposure Allergen Watch */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/60 shadow-soft flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 flex items-center justify-center shrink-0">
                  <Clock size={16} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-serif font-bold text-brand-olive leading-tight">
                    מעקב השגחה אחרי אלרגן חדש
                  </h3>
                  <p className="text-xs font-semibold text-brand-olive/70 mt-0.5">
                    {watchEnabled
                      ? `התראת טלפון פעילה · בדיקה אחרי ${watchDuration === 180 ? '3 שעות' : 'שעתיים'}`
                      : 'התראת טלפון כבויה · באנר המעקב באפליקציה נשאר פעיל'}
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0" aria-label="הפעלת התראת טלפון למעקב אלרגן">
                <input
                  type="checkbox"
                  checked={watchEnabled}
                  onChange={e => setWatchEnabled(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-10 h-6 bg-brand-sand rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-sage" />
              </label>
            </div>

            {watchEnabled ? (
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-brand-sand/40">
                {([120, 180] as const).map(mins => (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={watchDuration === mins}
                    onClick={() => setWatchDuration(mins)}
                    className={`py-2.5 px-2 rounded-lg border text-xs font-bold transition-all ${
                      watchDuration === mins
                        ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                        : 'bg-white border-brand-sand text-brand-olive/80 hover:bg-brand-cream'
                    }`}
                  >
                    {mins === 120 ? 'שעתיים (מומלץ)' : '3 שעות'}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs font-semibold text-brand-olive/75 bg-brand-cream/50 border border-brand-sand/50 rounded-lg px-2.5 py-2 leading-snug">
                התראת הטלפון כבויה, אך באנר המעקב במסך הבית ימשיך להופיע לאחר חשיפה לאלרגן חדש לבטיחותכם.
              </p>
            )}
          </div>

          {/* 4. Lock-Screen Privacy Mode */}
          <div className="bg-white rounded-xl p-4 border border-brand-sand/60 shadow-soft flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-brand-cream text-brand-sage flex items-center justify-center shrink-0 mt-0.5">
                <Lock size={15} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-serif font-bold text-brand-olive leading-tight">
                  נוסח כללי במסך הנעילה
                </h3>
                <p className="text-xs font-semibold text-brand-olive/75 mt-0.5 leading-snug">
                  מסתיר את שם התינוק ושם האלרגן מהתראות (מציג &quot;בדיקת מעקב בטעימלי&quot;).
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0" aria-label="נוסח כללי במסך הנעילה">
              <input
                type="checkbox"
                checked={privateLockScreen}
                onChange={e => setPrivateLockScreen(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-6 bg-brand-sand rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-brand-sage" />
            </label>
          </div>

          {/* Save Button */}
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[46px] py-3 bg-brand-sage text-white rounded-xl font-bold text-sm shadow-soft hover:bg-brand-sage/95 active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {saving ? 'שומר ומעדכן תזכורות...' : 'שמירת הגדרות התראות'}
          </button>
        </form>
      </motion.div>
    </motion.div>
  );
};
