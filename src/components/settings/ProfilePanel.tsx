import React, { useState } from 'react';
import {
  CheckCircle2,
  UserPlus,
  Bell,
  Users,
  Trash2,
  ChevronDown,
  ChevronLeft,
} from 'lucide-react';
import { useFoodContext } from '../../context';
import { usePremium } from '../../premium/PremiumProvider';
import { FREE_PROFILE_LIMIT } from '../../premium/config';
import { getLocalDateString } from '../../utils/babyUtils';
import { babyNoun } from '../../utils/gender';
import { summarizeActiveNotifications } from '../../utils/notificationScheduler';
import {
  encodeUtf8Base64,
  mergeProfileFoods,
  parseAndSanitizeSyncPayload,
} from '../../utils/security';
import { BabySexPicker } from '../BabySexPicker';
import { HealthBackgroundFields, hasAllergyRisk } from '../HealthBackgroundFields';
import { FEEDING_STYLE_OPTIONS } from '../../data/milestones';
import { initialFoods } from '../../data';
import { useToast } from '../ToastProvider';

interface ProfilePanelProps {
  cloudConfigured: boolean;
  onOpenNotifications?: () => void;
}

export const ProfilePanel: React.FC<ProfilePanelProps> = ({ cloudConfigured, onOpenNotifications }) => {
  const {
    profiles,
    activeProfile,
    activeProfileId,
    updateActiveProfile,
    switchProfile,
    addProfile,
    deleteProfile,
    foods,
  } = useFoodContext();
  const { showToast, confirmDialog } = useToast();
  const premium = usePremium();

  const [newProfileName, setNewProfileName] = useState('');
  const [isAddingProfile, setIsAddingProfile] = useState(false);

  const [isSyncOpen, setIsSyncOpen] = useState(false);
  const [syncCodeToPaste, setSyncCodeToPaste] = useState('');
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  const todayLocal = getLocalDateString();
  const babyLabel = babyNoun(activeProfile?.sex);
  const notificationsSummary = summarizeActiveNotifications(activeProfile);

  // Compact text sync code: preserves ALL custom food metadata + introducedPrior, omits heavy base64 images
  const generateSyncCode = (): string => {
    if (!activeProfile) return '';
    const initialIds = new Set(initialFoods.map(f => f.id));

    const compactFoods = foods
      .filter(
        f =>
          !initialIds.has(f.id) ||
          f.attempts.length > 0 ||
          f.allergenWarningAcknowledged ||
          f.introducedPrior ||
          f.introducedPriorAt !== undefined
      )
      .map(f => {
        const cleanAttempts = f.attempts.map(({ photo: _omittedPhoto, ...rest }) => rest);
        const priorFields = {
          ...(f.introducedPrior ? { introducedPrior: true } : {}),
          ...(f.introducedPriorAt !== undefined ? { introducedPriorAt: f.introducedPriorAt } : {}),
        };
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
            ...priorFields,
          };
        }
        return {
          id: f.id,
          status: f.status,
          attempts: cleanAttempts,
          allergenWarningAcknowledged: f.allergenWarningAcknowledged,
          ...priorFields,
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
      showToast('לא ניתן להעתיק אוטומטית בדפדפן זה. השתמשו בייצוא קובץ גיבוי ZIP.', { type: 'error' });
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

  const handleAddProfile = (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <div className="flex flex-col gap-3.5 duration-300">
      {/* Baby Details & Multi-Profile Management */}
      <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3.5 text-right">
        <h3 className="font-serif text-sm font-bold text-[#2D2D2D]">פרטי {babyLabel} ופרופילים</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1">
            <label htmlFor="profile-baby-name" className="text-xs font-bold text-brand-olive/75">
              שם {babyLabel}
            </label>
            <input
              id="profile-baby-name"
              type="text"
              maxLength={60}
              value={activeProfile?.name || ''}
              onChange={(e) => updateActiveProfile({ name: e.target.value })}
              onBlur={(e) => {
                if (!e.target.value.trim()) {
                  updateActiveProfile({ name: babyLabel });
                }
              }}
              className="p-2.5 bg-brand-cream/35 border border-brand-sand rounded-lg text-sm font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/15 focus:border-brand-sage transition-all"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="profile-baby-dob" className="text-xs font-bold text-brand-olive/75">
              תאריך לידה
            </label>
            <input
              id="profile-baby-dob"
              type="date"
              max={todayLocal}
              value={activeProfile?.birthDate || ''}
              onChange={(e) => updateActiveProfile({ birthDate: e.target.value })}
              className="p-2.5 bg-brand-cream/35 border border-brand-sand rounded-lg text-sm font-semibold text-brand-olive outline-none focus:ring-2 focus:ring-brand-sage/15 focus:border-brand-sage transition-all"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold text-brand-olive/75">איך לפנות ל{babyLabel} באפליקציה</span>
          <BabySexPicker value={activeProfile?.sex} onChange={(sex) => updateActiveProfile({ sex })} />
        </div>

        {/* Feeding Style Selector (Purees / Mixed / BLW) */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-bold text-brand-olive/75">גישת האכלה מועדפת (מתאימה את הנחיות ההגשה)</span>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="גישת האכלה">
            {FEEDING_STYLE_OPTIONS.map(opt => {
              const selected = (activeProfile?.feedingStyle ?? 'mixed') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateActiveProfile({ feedingStyle: opt.id })}
                  className={`p-2 rounded-lg border text-center transition-all flex flex-col items-center gap-0.5 ${
                    selected
                      ? 'bg-brand-sage text-white border-brand-sage shadow-soft'
                      : 'bg-brand-cream/35 text-brand-olive border-brand-sand hover:bg-brand-cream'
                  }`}
                >
                  <span className="text-base leading-none">{opt.icon}</span>
                  <span className="text-xs font-bold leading-tight">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold text-brand-olive/75">רקע רפואי (משנה את ההמלצות)</span>
          <HealthBackgroundFields
            gestationalWeeks={activeProfile?.gestationalWeeks}
            earlyIronPrescribed={activeProfile?.earlyIronPrescribed}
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
            <span className="text-xs font-bold text-brand-olive/75">פרופילים במכשיר ({profiles.length})</span>
            {!isAddingProfile && (
              <button
                type="button"
                onClick={() => {
                  if (profiles.length >= FREE_PROFILE_LIMIT && !premium.requirePremium('babies')) return;
                  setIsAddingProfile(true);
                }}
                className="text-xs font-bold text-brand-sage flex items-center gap-1 hover:underline py-1"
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
                  aria-pressed={p.id === activeProfile?.id}
                  onClick={() => switchProfile(p.id)}
                  className={`flex-1 flex items-center justify-between px-3 py-2.5 rounded-lg border transition-all ${
                    p.id === activeProfile?.id
                      ? 'bg-brand-cream border-brand-sage text-brand-sage font-bold'
                      : 'bg-white border-brand-sand/50 text-brand-olive/75 hover:bg-brand-cream/50'
                  }`}
                >
                  <span className="text-sm">{p.name}</span>
                  {p.id === activeProfile?.id && <CheckCircle2 size={15} className="text-brand-sage" />}
                </button>
                {profiles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteProfile(p.id, p.name)}
                    title="מחיקת פרופיל"
                    aria-label={`מחיקת הפרופיל של ${p.name}`}
                    className="w-10 h-10 flex items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))}

            {isAddingProfile && (
              <form
                onSubmit={handleAddProfile}
                className="bg-brand-cream/40 border border-dashed border-brand-sage/30 p-3 rounded-lg flex flex-col gap-2 mt-1"
              >
                <label htmlFor="new-profile-name" className="sr-only">
                  שם הפרופיל החדש
                </label>
                <input
                  id="new-profile-name"
                  autoFocus
                  type="text"
                  maxLength={60}
                  placeholder="שם התינוק/ת..."
                  value={newProfileName}
                  onChange={e => setNewProfileName(e.target.value)}
                  className="w-full bg-white border border-brand-sand rounded-lg p-2.5 text-sm font-semibold placeholder:text-brand-olive/60 focus:ring-2 focus:ring-brand-sage/15 outline-none"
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
                    className="flex-1 bg-white text-brand-olive/75 py-2.5 rounded-lg text-xs font-bold border border-brand-sand"
                  >
                    ביטול
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Compact Notifications & Reminders Entry Card (opens lazy-loaded NotificationsModal) */}
      <button
        type="button"
        onClick={() => onOpenNotifications?.()}
        className="w-full bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex items-center justify-between gap-3 text-right hover:bg-brand-cream/35 active:scale-[0.99] transition-all"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-brand-cream text-brand-sage border border-brand-sand/50 flex items-center justify-center shrink-0">
            <Bell size={16} />
          </div>
          <div className="min-w-0">
            <h3 className="font-serif text-sm font-bold text-[#2D2D2D] leading-tight">
              התראות ותזכורות
            </h3>
            <p className="text-xs font-semibold text-brand-olive/75 mt-0.5 truncate">
              {notificationsSummary}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-cream border border-brand-sand text-xs font-bold text-brand-sage shrink-0">
          <span>ניהול</span>
          <ChevronLeft size={14} />
        </span>
      </button>

      {/* Partner Sync Collapsible Card — replaced by account-based sharing when cloud is configured */}
      {/* Note: "בן/בת הזוג" refers to the co-parent, intentionally preserved as gender-inclusive slash form */}
      {!cloudConfigured && (
        <div className="bg-white rounded-xl border border-brand-sand/50 shadow-soft overflow-hidden text-right">
          <button
            type="button"
            aria-expanded={isSyncOpen}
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
                <span className="text-xs font-semibold text-brand-olive/75">
                  העברת התקדמות וטעימות באמצעות קוד סנכרון
                </span>
              </div>
            </div>
            <ChevronDown
              size={16}
              className={`text-brand-sage transition-transform ${isSyncOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {isSyncOpen && (
            <div className="p-4 pt-3 bg-white border-t border-brand-sand/40 flex flex-col gap-3 text-right">
              <p className="text-xs text-brand-olive/75 font-semibold leading-relaxed">
                העתיקו קוד קומפקטי של {activeProfile?.name || babyLabel} ושלחו בוואטסאפ (להעברה מלאה כולל תמונות — השתמשו בגיבוי ZIP בלשונית "דוחות וגיבוי").
                בהדבקת קוד, הטעימות שבו מתווספות לטעימות שכבר במכשיר — שום דבר לא נמחק.
              </p>
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5 font-bold leading-relaxed">
                הקוד כולל את שם {babyLabel}, תאריך הלידה והטעימות, ואינו מוצפן. שלחו אותו רק לבן/בת הזוג.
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
                <label htmlFor="partner-sync-code-input" className="text-xs font-bold text-brand-sage">
                  2. הדבקת קוד שהתקבל מבן/בת הזוג
                </label>
                <textarea
                  id="partner-sync-code-input"
                  value={syncCodeToPaste}
                  onChange={(e) => setSyncCodeToPaste(e.target.value)}
                  placeholder="הדביקו את קוד הסנכרון כאן..."
                  dir="ltr"
                  className="w-full bg-white border border-brand-sand rounded-lg p-2 text-xs font-mono placeholder:text-brand-olive/60 outline-none focus:ring-2 focus:ring-brand-sage/15 h-16 resize-none"
                />
                <button
                  type="submit"
                  className="bg-brand-sage text-white py-2.5 rounded-lg text-xs font-bold active:scale-98 transition-all"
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
  );
};
