import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Plus,
  AlertCircle,
  TrendingUp,
  ChevronDown,
  Share2,
  Image as ImageIcon,
  FileText,
  FileSpreadsheet,
  File,
  MessageCircle,
  Trash2,
} from 'lucide-react';
import { FoodItem, Attempt } from '../types';
import { useFoodContext } from '../context';
import {
  attemptNoteText,
  exportSingleFoodToCSV,
  exportSingleFoodToExcel,
} from '../utils/exportUtils';
import { buildDoctorReport } from '../reports/doctorReport';
import { dataUrlToBlob, deliverFile } from '../native/files';
import { isNativeApp } from '../native/platform';
import { tapFeedback } from '../native/shell';
import { openSafeExternalUrl, sanitizeFilename, countEatenExposures, REQUIRED_EXPOSURES } from '../utils/security';
import { doesDeleteRemoveLastReaction, doesEditRemoveLastReaction } from '../utils/insights';
import {
  clearAllergenWatchesForAttempt,
  clearAllergenWatchesForFood,
  maybeStartAllergenWatch,
} from '../utils/allergenWatch';
import { resolveNotificationPrefs } from '../utils/notificationScheduler';
import { useModalA11y } from '../hooks/useModalA11y';
import { useToast } from './ToastProvider';
import { FoodDetailsView, FOOD_STATUS_LABELS } from './FoodDetailsView';
import { babyNoun, reactionLabel } from '../utils/gender';
import { FoodHistoryView } from './FoodHistoryView';
import { AttemptForm, AttemptFormValues } from './AttemptForm';

interface FoodModalProps {
  food: FoodItem;
  initialTab?: 'details' | 'form' | 'history';
  focusAttemptId?: string | null;
  autoEditReaction?: boolean;
  onClose: () => void;
}

export const FoodModal: React.FC<FoodModalProps> = ({
  food: initialFood,
  initialTab,
  focusAttemptId,
  autoEditReaction = false,
  onClose,
}) => {
  const { foods, addAttempt, editAttempt, deleteAttempt, deleteCustomFood, activeProfile, acknowledgeAllergen } =
    useFoodContext();
  const { showToast, confirmDialog } = useToast();
  const food = foods.find(f => f.id === initialFood.id) || initialFood;

  // Smart default tab: honor explicit initialTab (e.g. from Diary -> 'history'), else untried -> 'details', tried -> 'form'
  const [activeTab, setActiveTab] = useState<'details' | 'form' | 'history'>(() => {
    if (initialTab === 'history' && initialFood.attempts.length > 0) return 'history';
    if (initialTab === 'details' || initialTab === 'form') return initialTab;
    return initialFood.attempts.length === 0 ? 'details' : 'form';
  });
  const [isAllergenExpanded, setIsAllergenExpanded] = useState(!food.allergenWarningAcknowledged);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [isExportingShareCard, setIsExportingShareCard] = useState(false);
  const [selectedLightboxImage, setSelectedLightboxImage] = useState<string | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const shareCardRef = useRef<HTMLDivElement>(null);

  const eatenExposures = countEatenExposures(food.attempts);
  const requiredAttempts = REQUIRED_EXPOSURES;

  useModalA11y(
    modalRef,
    () => {
      if (showShareMenu) {
        setShowShareMenu(false);
      } else {
        onClose();
      }
    },
    !selectedLightboxImage
  );

  useModalA11y(lightboxRef, () => setSelectedLightboxImage(null), Boolean(selectedLightboxImage));

  // Auto-switch away from history if user deletes the very last attempt
  useEffect(() => {
    if (activeTab === 'history' && food.attempts.length === 0) {
      setActiveTab('form');
    }
  }, [activeTab, food.attempts.length]);

  const hasPriorReaction = food.status === 'רגישות/תגובה';
  // When the stronger red reaction-gate is active, it supersedes the general amber first-exposure banner.
  const needsAllergenAck = Boolean(food.isAllergen && !food.allergenWarningAcknowledged && !hasPriorReaction);

  const handleCreateAttempt = (values: AttemptFormValues) => {
    const createdId = addAttempt(food.id, {
      date: values.date,
      time: values.time,
      amount: values.amount,
      reaction: values.reaction,
      preparation: values.preparation,
      notes: values.notes,
      photo: values.photo,
      ...(values.reactionDetails ? { reactionDetails: values.reactionDetails } : {}),
    });
    const watchPrefs = activeProfile ? resolveNotificationPrefs(activeProfile) : null;
    const watch = activeProfile && watchPrefs
      ? maybeStartAllergenWatch({
          profileId: activeProfile.id,
          babyName: activeProfile.name,
          food,
          attemptId: createdId,
          date: values.date,
          time: values.time,
          reaction: values.reaction,
          enabled: watchPrefs.allergenWatch.enabled,
          durationMinutes: watchPrefs.allergenWatch.durationMinutes,
          privateLockScreen: watchPrefs.privateLockScreen,
        })
      : null;
    tapFeedback();
    const hoursLabel = watch?.durationMinutes === 180 ? 'ל-3 שעות' : 'לשעתיים';
    showToast(
      watch
        ? `טעימת ${food.name} נשמרה! הופעל טיימר מעקב אלרגן ${hoursLabel}.`
        : `טעימת ${food.name} נשמרה ביומן!`,
      { type: 'success' }
    );
    onClose();
  };

  const handleEditAttempt = async (attemptId: string, updated: Partial<Attempt>): Promise<boolean> => {
    if (doesEditRemoveLastReaction(food.attempts, attemptId, updated.reaction)) {
      const accepted = await confirmDialog({
        title: 'הסרת תיעוד תגובה אלרגית',
        message: `שינוי התגובה יסיר את אזהרת הרגישות ואת שער האישור הרפואי מ"${food.name}". האם אתם בטוחים שלא הייתה תגובה אלרגית?`,
        confirmLabel: 'כן, שנה תגובה',
        cancelLabel: 'ביטול',
        destructive: true,
      });
      if (!accepted) return false;
    }
    editAttempt(food.id, attemptId, updated);
    if (updated.reaction === 'תגובה אלרגית' && activeProfile) {
      clearAllergenWatchesForFood(activeProfile.id, food.id);
    }
    showToast('פרטי הטעימה עודכנו בהצלחה', { type: 'success' });
    return true;
  };

  const handleDeleteAttempt = async (attemptId: string) => {
    const removesLastReaction = doesDeleteRemoveLastReaction(food.attempts, attemptId);
    const accepted = await confirmDialog({
      title: removesLastReaction ? 'מחיקת תיעוד תגובה אלרגית' : 'מחיקת טעימה',
      message: removesLastReaction
        ? `מחיקת טעימה זו תסיר את אזהרת הרגישות ואת שער האישור הרפואי מ"${food.name}". האם למחוק בכל זאת?`
        : 'האם למחוק תיעוד טעימה זו? סטטוס המאכל יחושב מחדש אוטומטית.',
      confirmLabel: removesLastReaction ? 'כן, מחק תגובה' : 'מחק טעימה',
      cancelLabel: 'ביטול',
      destructive: true,
    });
    if (accepted) {
      deleteAttempt(food.id, attemptId);
      clearAllergenWatchesForAttempt(attemptId);
      showToast('הטעימה נמחקה והסטטוס עודכן', { type: 'info' });
    }
  };

  const handleDeleteCustomFood = async () => {
    const accepted = await confirmDialog({
      title: 'מחיקת מאכל מותאם',
      message: `האם למחוק את המאכל "${food.name}"? כל הטעימות שלו יימחקו לצמיתות.`,
      confirmLabel: 'מחק מאכל',
      cancelLabel: 'ביטול',
      destructive: true,
    });
    if (accepted) {
      deleteCustomFood(food.id);
      if (activeProfile) clearAllergenWatchesForFood(activeProfile.id, food.id);
      showToast(`המאכל "${food.name}" נמחק`, { type: 'info' });
      onClose();
    }
  };

  const handleExportCSV = () => {
    if (food.attempts.length === 0) {
      showToast('אין עדיין טעימות לייצוא עבור מאכל זה.', { type: 'info' });
      setShowShareMenu(false);
      return;
    }
    setShowShareMenu(false);
    void exportSingleFoodToCSV(food).then(ok => {
      if (ok && !isNativeApp()) showToast('קובץ CSV ירד בהצלחה!', { type: 'success' });
    });
  };

  const handleExportExcel = () => {
    if (food.attempts.length === 0) {
      showToast('אין עדיין טעימות לייצוא עבור מאכל זה.', { type: 'info' });
      setShowShareMenu(false);
      return;
    }
    setShowShareMenu(false);
    void exportSingleFoodToExcel(food).then(ok => {
      if (ok && !isNativeApp()) showToast('קובץ Excel ירד בהצלחה!', { type: 'success' });
    });
  };

  const handlePrintMedicalPDF = async () => {
    setShowShareMenu(false);
    if (!activeProfile) return;
    try {
      const { shareReportPdf } = await import('../reports/pdf');
      const ok = await shareReportPdf(buildDoctorReport({ profile: activeProfile, foods, detailed: false }));
      if (ok && !isNativeApp()) showToast('הדו"ח ירד כקובץ PDF.', { type: 'success' });
    } catch (err) {
      console.error('Report failed', err);
      showToast('לא הצלחנו להכין את הדו"ח. נסו שוב.', { type: 'error' });
    }
  };

  // Mount the offscreen 1080×1080 share card and load html-to-image ONLY on demand.
  const downloadImage = () => {
    setShowShareMenu(false);
    setIsExportingShareCard(true);
    setTimeout(async () => {
      try {
        if (!shareCardRef.current) return;
        const htmlToImage = await import('html-to-image');
        const dataUrl = await htmlToImage.toPng(shareCardRef.current, {
          backgroundColor: '#FBF9F6',
          pixelRatio: 2,
          quality: 1,
        });
        const blob = dataUrlToBlob(dataUrl);
        const ok = await deliverFile(blob, `טעימלי_${sanitizeFilename(food.name)}.png`, food.name);
        if (ok && !isNativeApp()) showToast('תמונת השיתוף נשמרה!', { type: 'success' });
      } catch (error) {
        console.error('Failed to capture image', error);
        showToast('שגיאה ביצירת תמונת השיתוף.', { type: 'error' });
      } finally {
        setIsExportingShareCard(false);
      }
    }, 120);
  };

  const shareWhatsApp = () => {
    let text = `היי! רצינו לשתף שטעמנו *${food.name}* ${food.icon}!\n`;
    if (food.attempts.length > 0) {
      text += `היו לנו כבר ${food.attempts.length} התנסויות.\n`;
      const last = food.attempts[0];
      text += `בפעם האחרונה התגובה הייתה: ${reactionLabel(last.reaction, activeProfile?.sex)}.\n`;
      const summaryNote = attemptNoteText(last);
      if (summaryNote) {
        text += `הערות: ${summaryNote}\n`;
      }
    }
    text += `\nמתועד באפליקציית *טעימלי* 🥣`;
    openSafeExternalUrl(`https://wa.me/?text=${encodeURIComponent(text)}`);
    setShowShareMenu(false);
  };

  const displayStatusText =
    food.introducedPrior && eatenExposures < requiredAttempts && food.status === 'הושלם'
      ? 'דווח שכבר בתפריט'
      : FOOD_STATUS_LABELS[food.status]?.text || food.status;

  // Tab order: details (rightmost / 1st in RTL), form (middle), history (leftmost)
  const tabSlideX = activeTab === 'details' ? '0%' : activeTab === 'form' ? '-100%' : '-200%';

  return (
    <div
      className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-brand-olive/35 backdrop-blur-sm overflow-x-hidden overflow-y-auto overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label={food.name}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        ref={modalRef}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0 flex flex-col h-[88dvh] sm:h-[700px] max-h-[92dvh] border border-brand-sand/50 relative z-10 m-0 sm:m-4 touch-pan-y"
      >
        {/* Header */}
        <div className="px-4 py-3 flex justify-between items-center bg-white relative border-b border-brand-sand/40 select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            {food.image ? (
              <div className="w-10 h-10 rounded-lg overflow-hidden border border-brand-sand/60 bg-brand-cream flex items-center justify-center shrink-0">
                <img src={food.image} alt={food.name} className="w-full h-full object-cover" />
              </div>
            ) : (
              <span className="text-2xl shrink-0">{food.icon}</span>
            )}
            <div className="min-w-0">
              <h2 className="text-base font-serif font-bold text-brand-olive leading-tight truncate">{food.name}</h2>
              <div className="text-xs font-bold text-brand-sage truncate">
                {food.category} •{' '}
                {food.introducedPrior && eatenExposures < requiredAttempts
                  ? 'כבר בתפריט'
                  : `${Math.min(eatenExposures, requiredAttempts)}/${requiredAttempts} טעימות שנאכלו`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <motion.button
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowShareMenu(!showShareMenu)}
                title="שיתוף וייצוא"
                aria-label="שיתוף וייצוא"
                className="w-10 h-10 bg-brand-cream border border-brand-sand/60 text-brand-olive/75 rounded-lg shadow-soft flex items-center justify-center transition-all"
              >
                <Share2 size={16} />
              </motion.button>

              {showShareMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowShareMenu(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 5, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className="absolute left-0 top-full mt-2 w-56 bg-white rounded-xl shadow-xl border border-brand-sand z-50 p-1"
                  >
                    <div className="flex flex-col gap-0.5">
                      <button
                        type="button"
                        onClick={downloadImage}
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2.5 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors"
                      >
                        <div className="p-1 bg-brand-cream text-brand-sage rounded"><ImageIcon size={14} /></div>
                        שמירה כתמונת שיתוף
                      </button>
                      <button
                        type="button"
                        onClick={shareWhatsApp}
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2.5 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors"
                      >
                        <div className="p-1 bg-brand-cream text-brand-sage rounded"><MessageCircle size={14} /></div>
                        שיתוף בוואטסאפ
                      </button>
                      <div className="h-px bg-brand-sand/50 my-1 mx-2" />
                      <button
                        type="button"
                        disabled={food.attempts.length === 0}
                        onClick={handleExportCSV}
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2.5 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <div className="p-1 bg-brand-cream text-brand-sage rounded"><FileText size={14} /></div>
                        ייצוא מאכל זה (CSV)
                      </button>
                      <button
                        type="button"
                        disabled={food.attempts.length === 0}
                        onClick={handleExportExcel}
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2.5 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <div className="p-1 bg-brand-cream text-brand-sage rounded"><FileSpreadsheet size={14} /></div>
                        ייצוא מאכל זה (Excel)
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintMedicalPDF}
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2.5 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors"
                      >
                        <div className="p-1 bg-brand-cream text-brand-sage rounded"><File size={14} /></div>
                        דו"ח לרופא (PDF)
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.95 }}
              onClick={onClose}
              aria-label="סגירת חלון"
              className="w-10 h-10 flex items-center justify-center rounded-lg bg-brand-cream text-brand-olive/75 hover:text-brand-olive transition-colors"
            >
              <X size={18} />
            </motion.button>
          </div>
        </div>

        {/* Clean 3-Tab Segmented Control: פרטי המאכל | דיווח טעימה | היסטוריה */}
        <div className="px-4 py-2 bg-white border-b border-brand-sand/40">
          <div className="flex bg-brand-sand/35 p-1 rounded-lg relative" role="tablist" aria-label="תצוגת מאכל">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'details'}
              onClick={() => setActiveTab('details')}
              className={`flex-1 py-2 text-xs font-bold rounded transition-all relative z-10 ${
                activeTab === 'details' ? 'text-brand-sage font-extrabold' : 'text-brand-olive/70 hover:text-brand-olive'
              }`}
            >
              פרטי המאכל
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'form'}
              onClick={() => setActiveTab('form')}
              className={`flex-1 py-2 text-xs font-bold rounded transition-all relative z-10 ${
                activeTab === 'form' ? 'text-brand-sage font-extrabold' : 'text-brand-olive/70 hover:text-brand-olive'
              }`}
            >
              דיווח טעימה
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => food.attempts.length > 0 && setActiveTab('history')}
              disabled={food.attempts.length === 0}
              className={`flex-1 py-2 text-xs font-bold rounded transition-all relative z-10 ${
                activeTab === 'history' ? 'text-brand-sage font-extrabold' : 'text-brand-olive/70 hover:text-brand-olive'
              } ${food.attempts.length === 0 ? 'opacity-55 cursor-not-allowed' : ''}`}
            >
              היסטוריה ({food.attempts.length})
            </button>
            <motion.div
              layoutId="activeTabDetails"
              initial={false}
              animate={{ x: tabSlideX }}
              className="absolute top-1 bottom-1 right-1 w-[calc(33.333%-4px)] bg-white rounded shadow-soft border border-brand-sand/40 z-0"
              transition={{ type: 'spring', bounce: 0.15, duration: 0.35 }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-6 bg-brand-cream/25">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: 'easeInOut' }}
              className="flex flex-col gap-4"
            >
              {activeTab === 'details' ? (
                <FoodDetailsView food={food} />
              ) : activeTab === 'form' ? (
                <>
                  {/* Only keep critical safety alerts above form (hidden when stronger red reaction gate is shown) */}
                  {food.isAllergen && !hasPriorReaction && (
                    <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-3.5 flex flex-col gap-2.5 relative overflow-hidden shrink-0 shadow-soft">
                      <div className="absolute top-0 right-0 w-1 h-full bg-amber-500" />
                      <button
                        type="button"
                        onClick={() => setIsAllergenExpanded(!isAllergenExpanded)}
                        aria-expanded={isAllergenExpanded}
                        className="flex justify-between items-center w-full text-right cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <AlertCircle className="text-amber-700 shrink-0" size={16} />
                          <h4 className="font-serif font-bold text-amber-950 text-xs">
                            מזון אלרגני — הקפידו על חשיפה בבוקר ובכמות קטנה
                          </h4>
                        </div>
                        <ChevronDown
                          size={15}
                          className={`text-amber-800/70 transition-transform duration-300 shrink-0 ${
                            isAllergenExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isAllergenExpanded && (
                        <div className="flex flex-col gap-2 pr-1 text-xs text-brand-olive/80 font-semibold leading-relaxed">
                          <ul className="list-disc list-inside space-y-1 text-xs">
                            <li>חשפו בשעות הבוקר ביום בריא ועקבו במשך 2–3 שעות.</li>
                            <li>הכניסו אלרגן אחד בכל פעם, והמתינו כמה ימים לפני אלרגן חדש נוסף.</li>
                            <li>בפריחה מפושטת, נפיחות בפנים או בלשון, שיעול או קשיי נשימה, הקאות חוזרות או רפיון — הפסיקו מיד וחייגו 101.</li>
                            <li>אם ל{babyNoun(activeProfile?.sex)} יש אקזמה קשה או אלרגיה ידועה למזון, התייעצו עם רופא הילדים לפני החשיפה.</li>
                          </ul>
                          {!food.allergenWarningAcknowledged && (
                            <div className="flex justify-end pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  acknowledgeAllergen(food.id);
                                  setIsAllergenExpanded(false);
                                }}
                                className="bg-amber-700 text-white hover:bg-amber-800 text-xs font-bold py-2.5 px-4 rounded-lg shadow-soft"
                              >
                                קראתי ואני מאשר/ת
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {food.isAromaticOnly && (
                    <div className="bg-amber-50/40 border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-bold text-amber-900">
                      <AlertCircle size={15} className="text-amber-600 shrink-0" />
                      <span>תיבול בלבד — יש להוציא מהמרק לפני הטחינה וההגשה.</span>
                    </div>
                  )}

                  {/* Compact Exposure Progress Pill */}
                  <div className="bg-white border border-brand-sand/60 px-4 py-2.5 rounded-xl flex items-center justify-between gap-3 shadow-soft">
                    <div className="flex items-center gap-2">
                      <TrendingUp size={15} className="text-brand-sage shrink-0" />
                      <span className="text-xs font-bold text-brand-olive">
                        טעימות שנאכלו: {Math.min(eatenExposures, requiredAttempts)} מתוך {requiredAttempts}
                      </span>
                    </div>
                    <div className="flex gap-1 w-24">
                      {Array.from({ length: requiredAttempts }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`flex-1 h-1.5 rounded-full ${
                            idx < eatenExposures ? 'bg-brand-sage' : 'bg-brand-sand'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Shared AttemptForm for logging */}
                  <AttemptForm
                    mode="create"
                    food={food}
                    allFoods={foods}
                    babySex={activeProfile?.sex}
                    needsAllergenAck={needsAllergenAck}
                    onNeedsAllergenAck={() => setIsAllergenExpanded(true)}
                    onSubmit={handleCreateAttempt}
                  />
                </>
              ) : (
                <FoodHistoryView
                  food={food}
                  focusAttemptId={focusAttemptId}
                  autoEditReaction={autoEditReaction}
                  onEditAttempt={handleEditAttempt}
                  onDeleteAttempt={handleDeleteAttempt}
                  onOpenLightbox={(src) => setSelectedLightboxImage(src)}
                />
              )}

              {food.id.startsWith('custom-') && (
                <div className="pt-4 mt-2 border-t border-brand-sand/40 flex justify-center pb-2">
                  <button
                    type="button"
                    onClick={handleDeleteCustomFood}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition-colors text-xs font-bold shadow-soft"
                  >
                    <Trash2 size={14} />
                    <span>מחיקת מאכל מותאם אישית</span>
                  </button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Sticky Bottom CTA on Details tab (one-handed thumb reach) */}
        {activeTab === 'details' && (
          <div className="px-4 py-3 bg-white border-t border-brand-sand/50 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('form')}
              className="w-full py-3 bg-brand-sage text-white rounded-xl font-bold text-sm shadow-soft hover:bg-brand-sage/95 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              <Plus size={17} strokeWidth={2.5} />
              <span>
                {food.attempts.length === 0 ? `דיווח טעימה ראשונה של ${food.name}` : `דיווח טעימה של ${food.name}`}
              </span>
            </button>
          </div>
        )}
      </motion.div>

      {/* Lazy-Mounted Hidden Render Container for Image Export (mounted ONLY while exporting) */}
      {isExportingShareCard && (
        <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', zIndex: -1 }} aria-hidden="true">
          <div
            ref={shareCardRef}
            className="bg-[#FBF9F6] p-12 flex flex-col items-center justify-center font-sans tracking-tight"
            style={{ width: '1080px', height: '1080px', direction: 'rtl' }}
          >
            <div className="bg-white p-12 rounded-2xl shadow-soft flex flex-col items-center w-full h-full border border-brand-sand/50">
              <div className="text-center space-y-4 mt-8">
                <div className="w-24 h-24 bg-brand-cream rounded-full flex items-center justify-center mx-auto text-5xl shadow-soft border border-brand-sand overflow-hidden">
                  {activeProfile?.avatar ? (
                    <img src={activeProfile.avatar} alt={activeProfile.name} className="w-full h-full object-cover" />
                  ) : (
                    <span>🍼</span>
                  )}
                </div>
                <h1 className="text-3xl font-serif font-bold text-brand-olive">
                  היומן של {activeProfile?.name || babyNoun(activeProfile?.sex)}
                </h1>
              </div>

              <div className="mt-10 flex flex-col items-center flex-1 w-full p-10 bg-brand-cream rounded-xl border border-brand-sand/40 relative overflow-hidden">
                {food.image ? (
                  <div className="w-36 h-36 rounded-2xl overflow-hidden border-2 border-brand-sand bg-brand-cream flex items-center justify-center mb-4 shadow-soft">
                    <img src={food.image} alt={food.name} className="w-full h-full object-cover" />
                  </div>
                ) : (
                  <span className="text-[7rem] leading-none mb-4">{food.icon}</span>
                )}
                <h2 className="text-5xl font-serif font-bold text-brand-olive mb-2">{food.name}</h2>
                <div className="text-xl text-brand-sage font-bold mb-8 px-5 py-1 bg-white rounded-lg border border-brand-sand shadow-soft">
                  {food.category}
                </div>

                <div className="flex gap-6 w-full justify-center mt-4">
                  <div className="bg-white p-6 rounded-xl shadow-soft flex flex-col items-center flex-1 border border-brand-sand/35">
                    <span className="text-brand-olive/70 text-sm font-bold mb-2">מספר טעימות</span>
                    <span className="text-4xl font-serif font-bold text-brand-sage">{food.attempts.length}</span>
                  </div>
                  <div className="bg-white p-6 rounded-xl shadow-soft flex flex-col items-center flex-1 border border-brand-sand/35">
                    <span className="text-brand-olive/70 text-sm font-bold mb-2">סטטוס</span>
                    <span className="text-2xl font-serif font-bold text-brand-sage mt-2">{displayStatusText}</span>
                  </div>
                </div>
              </div>

              <div className="mt-8 text-center flex items-center gap-2 text-brand-sage text-lg font-bold">
                <span>נוצר באפליקציית טעימלי • יומן טעימות ראשונות</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      <AnimatePresence>
        {selectedLightboxImage && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="תצוגת תמונה מוגדלת"
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
            onClick={() => setSelectedLightboxImage(null)}
          >
            <motion.div
              ref={lightboxRef}
              tabIndex={-1}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative max-w-full max-h-full flex flex-col items-center gap-4 outline-none"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={selectedLightboxImage}
                alt="הגדלת תמונה"
                className="max-w-[90vw] max-h-[80dvh] rounded-lg shadow-2xl border-2 border-white/25 object-contain"
              />
              <button
                type="button"
                onClick={() => setSelectedLightboxImage(null)}
                className="px-6 py-2.5 bg-white text-brand-olive font-bold text-sm rounded-full shadow-soft active:scale-95 transition-all"
              >
                סגירה
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
