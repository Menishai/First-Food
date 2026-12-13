import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Plus,
  Calendar,
  AlertCircle,
  TrendingUp,
  ChevronDown,
  Share2,
  Image as ImageIcon,
  FileText,
  FileSpreadsheet,
  File,
  MessageCircle,
  Info,
  Trash2,
} from 'lucide-react';
import { FoodItem, Amount, Reaction, Preparation, Attempt, ReactionDetails } from '../types';
import { useFoodContext } from '../context';
import { usePremium } from '../premium/PremiumProvider';
import { FREE_PHOTO_LIMIT, countStoredPhotos } from '../premium/config';
import { getBabyAge, getLocalDateString } from '../utils/babyUtils';
import {
  exportSingleFoodToCSV,
  exportSingleFoodToExcel,
} from '../utils/exportUtils';
import { buildDoctorReport } from '../reports/doctorReport';
import { dataUrlToBlob, deliverFile } from '../native/files';
import { isNativeApp } from '../native/platform';
import { tapFeedback } from '../native/shell';
import { compressImage, openSafeExternalUrl, sanitizeFilename, countEatenExposures, REQUIRED_EXPOSURES } from '../utils/security';
import { useToast } from './ToastProvider';
import { FoodDetailsView, FOOD_STATUS_LABELS } from './FoodDetailsView';
import { REACTION_ONSETS, REACTION_SEVERITIES, REACTION_SYMPTOMS, SEVERE_REACTION_SYMPTOMS } from '../data/symptoms';
import { gendered, reactionLabel } from '../utils/gender';
import { FoodHistoryView } from './FoodHistoryView';
import * as htmlToImage from 'html-to-image';

interface FoodModalProps {
  food: FoodItem;
  onClose: () => void;
}

const AMOUNTS: Amount[] = ['טעימה', 'חצי מנה', 'מנה שלמה'];
const PREPARATIONS: Preparation[] = ['טחון', 'מעוך', 'מאודה', 'מבושל', 'חי', 'אחר'];
const SYMPTOMS = REACTION_SYMPTOMS;
const SEVERE_SYMPTOMS = SEVERE_REACTION_SYMPTOMS;
const AMOUNT_ICONS: Record<string, string> = {
  'טעימה': '🥄',
  'חצי מנה': '🥣',
  'מנה שלמה': '🍲',
};

const toggleSymptomInText = (currentText: string, symptom: string): string => {
  const parts = currentText
    .split(',')
    .map(p => p.trim())
    .filter(Boolean);
  const exists = parts.includes(symptom);
  const updated = exists ? parts.filter(p => p !== symptom) : [...parts, symptom];
  return updated.join(', ');
};

export const FoodModal: React.FC<FoodModalProps> = ({ food: initialFood, onClose }) => {
  const { foods, profiles, addAttempt, editAttempt, deleteAttempt, deleteCustomFood, activeProfile, acknowledgeAllergen } =
    useFoodContext();
  const premium = usePremium();
  const storedPhotos = countStoredPhotos(profiles);
  const photosLeft = Math.max(0, FREE_PHOTO_LIMIT - storedPhotos);
  const { showToast, confirmDialog } = useToast();
  const food = foods.find(f => f.id === initialFood.id) || initialFood;

  // Smart default tab: untried foods open on 'details' (hero + safe serving guide + CTA); tried foods open on 'form'
  const [activeTab, setActiveTab] = useState<'details' | 'form' | 'history'>(() =>
    initialFood.attempts.length === 0 ? 'details' : 'form'
  );
  const [date, setDate] = useState(() => getLocalDateString());
  const [amount, setAmount] = useState<Amount>('טעימה');
  const [reaction, setReaction] = useState<Reaction>('אהב/ה');
  const [preparation, setPreparation] = useState<Preparation>('טחון');
  const [notes, setNotes] = useState('');
  const [isAllergenExpanded, setIsAllergenExpanded] = useState(!food.allergenWarningAcknowledged);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [selectedLightboxImage, setSelectedLightboxImage] = useState<string | null>(null);

  const shareCardRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const eatenExposures = countEatenExposures(food.attempts);
  const requiredAttempts = REQUIRED_EXPOSURES;

  // Auto-switch away from history if user deletes the very last attempt
  useEffect(() => {
    if (activeTab === 'history' && food.attempts.length === 0) {
      setActiveTab('form');
    }
  }, [activeTab, food.attempts.length]);

  // Escape key closes lightbox -> share menu -> modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (selectedLightboxImage) {
        setSelectedLightboxImage(null);
      } else if (showShareMenu) {
        setShowShareMenu(false);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLightboxImage, showShareMenu, onClose]);

  const needsAllergenAck = Boolean(food.isAllergen && !food.allergenWarningAcknowledged);
  const selectedSymptoms = notes.split(',').map(p => p.trim()).filter(Boolean);
  const hasSevereSymptom = selectedSymptoms.some(s => SEVERE_SYMPTOMS.has(s));
  const [severity, setSeverity] = useState<ReactionDetails['severity']>(undefined);
  const [onsetMinutes, setOnsetMinutes] = useState<number | undefined>(undefined);
  const effectiveSeverity = severity ?? (hasSevereSymptom ? 'severe' : undefined);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (needsAllergenAck) {
      setIsAllergenExpanded(true);
      showToast('לפני שמירת טעימה ראשונה של אלרגן, קראו ואשרו את ההנחיות שבראש הטופס', { type: 'warning' });
      return;
    }
    const reactionDetails: ReactionDetails | undefined =
      reaction === 'תגובה אלרגית'
        ? {
            symptoms: selectedSymptoms.filter(s => (SYMPTOMS as readonly string[]).includes(s)),
            ...(effectiveSeverity ? { severity: effectiveSeverity } : {}),
            ...(onsetMinutes !== undefined ? { onsetMinutes } : {}),
          }
        : undefined;
    addAttempt(food.id, {
      date,
      amount,
      reaction,
      preparation,
      notes,
      photo,
      ...(reactionDetails ? { reactionDetails } : {}),
    });
    tapFeedback();
    showToast(`טעימת ${food.name} נשמרה ביומן!`, { type: 'success' });
    setAmount('טעימה');
    setReaction('אהב/ה');
    setPreparation('טחון');
    setNotes('');
    setPhoto(undefined);
    setSeverity(undefined);
    setOnsetMinutes(undefined);
    onClose();
  };

  const handleEditAttempt = (attemptId: string, updated: Partial<Attempt>) => {
    editAttempt(food.id, attemptId, updated);
    showToast('פרטי הטעימה עודכנו בהצלחה', { type: 'success' });
  };

  const handleDeleteAttempt = async (attemptId: string) => {
    const accepted = await confirmDialog({
      title: 'מחיקת טעימה',
      message: 'האם למחוק תיעוד טעימה זו? סטטוס המאכל יחושב מחדש אוטומטית.',
      confirmLabel: 'מחק טעימה',
      cancelLabel: 'ביטול',
      destructive: true,
    });
    if (accepted) {
      deleteAttempt(food.id, attemptId);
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
      showToast(`המאכל "${food.name}" נמחק`, { type: 'info' });
      onClose();
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImage(file, 320, 0.76);
      setPhoto(compressed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'שגיאה בטעינת התמונה';
      showToast(msg, { type: 'error' });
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

  const downloadImage = () => {
    setShowShareMenu(false);
    setTimeout(async () => {
      if (!shareCardRef.current) return;
      try {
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
      }
    }, 100);
  };

  const shareWhatsApp = () => {
    let text = `היי! רצינו לשתף שטעמנו *${food.name}* ${food.icon}!\n`;
    if (food.attempts.length > 0) {
      text += `היו לנו כבר ${food.attempts.length} התנסויות.\n`;
      const last = food.attempts[0];
      text += `בפעם האחרונה התגובה הייתה: ${reactionLabel(last.reaction, activeProfile?.sex)}.\n`;
      if (last.notes) {
        text += `הערות: ${last.notes}\n`;
      }
    }
    text += `\nמתועד באפליקציית *טעימלי* 🥣`;
    openSafeExternalUrl(`https://wa.me/?text=${encodeURIComponent(text)}`);
    setShowShareMenu(false);
  };

  const displayStatusText = FOOD_STATUS_LABELS[food.status]?.text || food.status;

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
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0 flex flex-col h-[88dvh] sm:h-[700px] max-h-[92dvh] border border-brand-sand/50 relative z-10 m-0 sm:m-4 touch-pan-y"
      >
        {/* Header */}
        <div className="px-5 py-3.5 flex justify-between items-center bg-white relative border-b border-brand-sand/40 select-none">
          <div className="flex items-center gap-2.5">
            {food.image ? (
              <div className="w-9 h-9 rounded-lg overflow-hidden border border-brand-sand/60 bg-brand-cream flex items-center justify-center shrink-0">
                <img src={food.image} alt={food.name} className="w-full h-full object-cover" />
              </div>
            ) : (
              <span className="text-2xl">{food.icon}</span>
            )}
            <div>
              <h2 className="text-base font-serif font-bold text-brand-olive leading-tight">{food.name}</h2>
              <div className="text-xs font-bold text-brand-sage">
                {food.category} • {Math.min(eatenExposures, requiredAttempts)}/{requiredAttempts} טעימות שנאכלו
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowShareMenu(!showShareMenu)}
                title="שיתוף וייצוא"
                aria-label="שיתוף וייצוא"
                className="w-8 h-8 bg-brand-cream border border-brand-sand/60 text-brand-olive/70 rounded-lg shadow-soft flex items-center justify-center transition-all"
              >
                <Share2 size={14} />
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
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors"
                      >
                        <div className="p-1 bg-brand-cream text-brand-sage rounded"><ImageIcon size={14} /></div>
                        שמירה כתמונת שיתוף
                      </button>
                      <button
                        type="button"
                        onClick={shareWhatsApp}
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors"
                      >
                        <div className="p-1 bg-brand-cream text-brand-sage rounded"><MessageCircle size={14} /></div>
                        שיתוף בוואטסאפ
                      </button>
                      <div className="h-px bg-brand-sand/50 my-1 mx-2" />
                      <button
                        type="button"
                        disabled={food.attempts.length === 0}
                        onClick={handleExportCSV}
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <div className="p-1 bg-brand-cream text-brand-sage rounded"><FileText size={14} /></div>
                        ייצוא מאכל זה (CSV)
                      </button>
                      <button
                        type="button"
                        disabled={food.attempts.length === 0}
                        onClick={handleExportExcel}
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <div className="p-1 bg-brand-cream text-brand-sage rounded"><FileSpreadsheet size={14} /></div>
                        ייצוא מאכל זה (Excel)
                      </button>
                      <button
                        type="button"
                        onClick={handlePrintMedicalPDF}
                        className="flex items-center gap-2 w-full text-right px-2.5 py-2 text-xs font-bold text-brand-olive/80 hover:bg-brand-cream rounded-lg transition-colors"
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
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={onClose}
              aria-label="סגירת חלון"
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-brand-cream text-brand-olive/70 hover:text-brand-olive transition-colors"
            >
              <X size={18} />
            </motion.button>
          </div>
        </div>

        {/* Clean 3-Tab Segmented Control: פרטי המאכל | דיווח טעימה | היסטוריה */}
        <div className="px-5 py-2 bg-white border-b border-brand-sand/40">
          <div className="flex bg-brand-sand/35 p-1 rounded-lg relative">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`flex-1 py-1.5 text-xs font-bold rounded transition-all relative z-10 ${
                activeTab === 'details' ? 'text-brand-sage font-extrabold' : 'text-brand-olive/70 hover:text-brand-olive'
              }`}
            >
              פרטי המאכל
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('form')}
              className={`flex-1 py-1.5 text-xs font-bold rounded transition-all relative z-10 ${
                activeTab === 'form' ? 'text-brand-sage font-extrabold' : 'text-brand-olive/70 hover:text-brand-olive'
              }`}
            >
              דיווח טעימה
            </button>
            <button
              type="button"
              onClick={() => food.attempts.length > 0 && setActiveTab('history')}
              disabled={food.attempts.length === 0}
              className={`flex-1 py-1.5 text-xs font-bold rounded transition-all relative z-10 ${
                activeTab === 'history' ? 'text-brand-sage font-extrabold' : 'text-brand-olive/70 hover:text-brand-olive'
              } ${food.attempts.length === 0 ? 'opacity-30 cursor-not-allowed' : ''}`}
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
                <FoodDetailsView food={food} onLogClick={() => setActiveTab('form')} />
              ) : activeTab === 'form' ? (
                <>
                  {/* Only keep critical safety alerts above form (full tips & prep live cleanly on Details tab!) */}
                  {food.isAllergen && (
                    <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-3.5 flex flex-col gap-2.5 relative overflow-hidden shrink-0 shadow-soft">
                      <div className="absolute top-0 right-0 w-1 h-full bg-amber-500" />
                      <button
                        type="button"
                        onClick={() => setIsAllergenExpanded(!isAllergenExpanded)}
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
                          className={`text-amber-800/60 transition-transform duration-300 shrink-0 ${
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
                            <li>אם לתינוק יש אקזמה קשה או אלרגיה ידועה למזון, התייעצו עם רופא הילדים לפני החשיפה.</li>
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

                  {/* Clean Focused Add Attempt Form (visible immediately without scrolling!) */}
                  <form
                    onSubmit={handleSubmit}
                    className="flex flex-col gap-4 shrink-0 bg-white p-5 rounded-xl border border-brand-sand/50 shadow-soft"
                  >
                    <h3 className="text-sm font-serif font-bold flex items-center gap-2 text-brand-olive leading-none">
                      <div className="bg-brand-cream p-1.5 rounded border border-brand-sand/50 text-brand-sage shadow-soft">
                        <Plus size={14} strokeWidth={2.5} />
                      </div>
                      דיווח טעימה חדשה
                    </h3>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-brand-olive/70">תאריך</label>
                      <div className="relative">
                        <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-sage pointer-events-none" size={16} />
                        <input
                          type="date"
                          required
                          max={getLocalDateString()}
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className="p-2.5 pr-9 border border-brand-sand rounded-lg w-full text-xs font-semibold text-brand-olive focus:ring-2 focus:ring-brand-sage/10 focus:border-brand-sage focus:outline-none transition-all bg-brand-cream/10"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-brand-olive/70">כמות</label>
                      <div className="flex rounded-lg bg-brand-sand/30 p-1 border border-brand-sand/20">
                        {AMOUNTS.map(a => (
                          <button
                            key={a}
                            type="button"
                            onClick={() => setAmount(a)}
                            className={`flex-1 py-1.5 px-0.5 text-xs font-bold rounded transition-all ${
                              amount === a
                                ? 'bg-white border border-brand-sand/40 text-brand-sage shadow-soft'
                                : 'text-brand-olive/70 hover:text-brand-olive'
                            }`}
                          >
                            <span className="flex flex-col items-center gap-0.5">
                              <span className="text-base">{AMOUNT_ICONS[a]}</span>
                              {a}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-brand-olive/70">צורת הגשה</label>
                      <div className="grid grid-cols-3 gap-1 bg-brand-sand/30 p-1 rounded-lg border border-brand-sand/20">
                        {PREPARATIONS.map(p => (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setPreparation(p)}
                            className={`py-1.5 px-1 text-xs font-bold rounded transition-all ${
                              preparation === p
                                ? 'bg-white border border-brand-sand/40 text-brand-sage shadow-soft'
                                : 'text-brand-olive/70 hover:text-brand-olive'
                            }`}
                          >
                            {p}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-brand-olive/70">
                        {gendered(activeProfile?.sex, { m: 'איך התינוק הגיב?', f: 'איך התינוקת הגיבה?', n: 'איך התינוק/ת הגיב/ה?' })}
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {[
                          { id: 'אהב/ה', label: reactionLabel('אהב/ה', activeProfile?.sex), emoji: '😍', colorClass: 'border-green-300 text-green-800 bg-green-50' },
                          { id: 'ניטרלי', label: reactionLabel('ניטרלי', activeProfile?.sex), emoji: '😐', colorClass: 'border-blue-200 text-blue-800 bg-blue-50/60' },
                          { id: 'סירב/ה', label: reactionLabel('סירב/ה', activeProfile?.sex), emoji: '🙅', colorClass: 'border-amber-300 text-amber-900 bg-amber-50' },
                          { id: 'תגובה אלרגית', label: 'חשד לתגובה', emoji: '⚠️', colorClass: 'border-red-300 text-red-800 bg-red-50' },
                        ].map((r) => {
                          const isSelected = reaction === r.id;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => setReaction(r.id as Reaction)}
                              className={`py-2 px-1 border rounded-lg font-bold transition-all text-xs flex flex-col items-center justify-center gap-1 shadow-soft ${
                                isSelected
                                  ? `${r.colorClass} border-2 ring-1 ring-brand-sage/20`
                                  : 'bg-white border-brand-sand text-brand-olive/70 hover:bg-brand-cream'
                              }`}
                            >
                              <span className="text-lg">{r.emoji}</span>
                              <span className="truncate">{r.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {reaction === 'סירב/ה' && (
                        <div className="mt-1 bg-brand-cream border border-brand-sand/50 p-2.5 rounded-lg flex gap-2 items-start">
                          <Info size={14} className="text-brand-sage shrink-0 mt-0.5" />
                          <p className="text-xs text-brand-olive/75 leading-relaxed font-semibold">
                            לא לדאוג! לעיתים נדרשות 10–15 חשיפות למאכל חדש כדי להתרגל. נסו שיטת הכנה אחרת.
                          </p>
                        </div>
                      )}
                    </div>

                    {reaction === 'תגובה אלרגית' && (
                      <div className="flex flex-col gap-3 bg-red-50/70 border border-red-200 p-4 rounded-lg">
                        <div className="bg-white p-2.5 rounded border border-red-200 flex gap-2 items-start">
                          <AlertCircle size={14} className="text-red-600 shrink-0 mt-0.5" />
                          <p className="text-xs text-red-900 leading-relaxed font-bold">
                            הפסיקו להציע את המזון ופנו לרופא הילדים להתייעצות. בנפיחות בפנים או בלשון, קשיי נשימה, הקאות חוזרות או רפיון — חייגו 101 מיד. תעדו כאן את התסמינים לרופא.
                          </p>
                        </div>
                        <a
                          href="tel:101"
                          className={`w-full flex items-center justify-center gap-2 py-3 rounded-lg font-bold text-sm shadow-soft transition-all ${
                            hasSevereSymptom
                              ? 'bg-red-600 text-white hover:bg-red-700'
                              : 'bg-white text-red-700 border border-red-300 hover:bg-red-50'
                          }`}
                        >
                          {hasSevereSymptom ? 'סימן לתגובה חמורה — חייגו 101 עכשיו' : 'חיוג למד"א 101'}
                        </a>
                        <div>
                          <label className="text-xs font-bold text-red-800 block mb-1.5">תסמינים שנצפו:</label>
                          <div className="flex flex-wrap gap-1.5">
                            {SYMPTOMS.map(symptom => {
                              const isSelected = notes.split(',').map(p => p.trim()).includes(symptom);
                              return (
                                <button
                                  key={symptom}
                                  type="button"
                                  onClick={() => setNotes(toggleSymptomInText(notes, symptom))}
                                  className={`py-1 px-2.5 text-xs font-bold rounded border transition-all ${
                                    isSelected
                                      ? 'bg-red-700 text-white border-red-700'
                                      : 'bg-white text-red-800 border-red-200 hover:bg-red-50'
                                  }`}
                                >
                                  {symptom}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div>
                          <span className="text-xs font-bold text-red-800 block mb-1.5">עד כמה חמור?</span>
                          <div className="grid grid-cols-3 gap-1.5">
                            {REACTION_SEVERITIES.map(option => (
                              <button
                                key={option.id}
                                type="button"
                                aria-pressed={effectiveSeverity === option.id}
                                onClick={() => setSeverity(option.id)}
                                className={`py-2 text-xs font-bold rounded border transition-all ${
                                  effectiveSeverity === option.id
                                    ? 'bg-red-700 text-white border-red-700'
                                    : 'bg-white text-red-800 border-red-200'
                                }`}
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div>
                          <label htmlFor="reaction-onset" className="text-xs font-bold text-red-800 block mb-1.5">
                            כמה זמן אחרי האכילה הופיע הסימן הראשון?
                          </label>
                          <select
                            id="reaction-onset"
                            value={onsetMinutes ?? ''}
                            onChange={e => setOnsetMinutes(e.target.value === '' ? undefined : Number(e.target.value))}
                            className="w-full p-2.5 bg-white border border-red-200 rounded-lg font-semibold text-red-900"
                          >
                            <option value="">לא בטוח/ה</option>
                            {REACTION_ONSETS.map(option => (
                              <option key={option.minutes} value={option.minutes}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-brand-olive/70">
                        הוספת תמונה של הטעימה
                        {!premium.isPremium && (
                          <span className="font-semibold text-brand-olive/50">
                            {' '}
                            · {Math.min(storedPhotos, FREE_PHOTO_LIMIT)} מתוך {FREE_PHOTO_LIMIT} בגרסה החינמית
                          </span>
                        )}
                      </label>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            // Free plan: up to FREE_PHOTO_LIMIT photos. Replacing the chosen photo is always fine.
                            if (!photo && photosLeft === 0 && !premium.requirePremium('photos')) return;
                            photoInputRef.current?.click();
                          }}
                          className="flex items-center gap-2 px-4 py-2 bg-white border border-brand-sand rounded-lg text-xs font-bold text-brand-sage shadow-soft hover:bg-brand-cream transition-all"
                        >
                          <ImageIcon size={14} />
                          <span>{photo ? 'שינוי תמונה' : 'בחירת תמונה (מצלמה/גלריה)'}</span>
                        </button>
                        <input
                          type="file"
                          ref={photoInputRef}
                          onChange={handlePhotoChange}
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                        />
                        {photo && (
                          <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-brand-sand shadow-soft shrink-0">
                            <img src={photo} alt="תמונה מצורפת" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setPhoto(undefined)}
                              aria-label="הסרת תמונה"
                              className="absolute -top-1 -left-1 w-5 h-5 bg-red-600 text-white rounded-full flex items-center justify-center text-xs font-bold shadow-soft"
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        className={`text-xs font-bold ${
                          reaction === 'תגובה אלרגית' ? 'text-red-700' : 'text-brand-olive/70'
                        }`}
                      >
                        {reaction === 'תגובה אלרגית' ? 'פירוט נוסף לרופא' : 'הערות'}
                      </label>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="p-2.5 border border-brand-sand rounded-lg w-full text-xs text-brand-olive focus:outline-none transition-all font-semibold bg-brand-cream/5 focus:ring-2 focus:ring-brand-sage/15"
                        placeholder={
                          reaction === 'תגובה אלרגית'
                            ? 'תארו את התגובה, זמן ההופעה ומשך התסמינים...'
                            : 'איך היה? (אופציונלי)'
                        }
                      />
                    </div>

                    <button
                      type="submit"
                      aria-disabled={needsAllergenAck}
                      className={`w-full py-3 rounded-lg font-bold text-sm shadow-soft transition-all ${
                        needsAllergenAck
                          ? 'bg-brand-sand text-brand-olive/70'
                          : 'bg-brand-sage text-white hover:bg-brand-sage/95 active:scale-[0.98]'
                      }`}
                    >
                      {needsAllergenAck ? 'קראו ואשרו את הנחיות האלרגן כדי לשמור' : 'שמירת טעימה'}
                    </button>
                  </form>
                </>
              ) : (
                <FoodHistoryView
                  food={food}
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
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 transition-colors text-xs font-bold shadow-soft"
                  >
                    <Trash2 size={14} />
                    <span>מחיקת מאכל מותאם אישית</span>
                  </button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>

      {/* Hidden Render Container for Image Export */}
      <div style={{ position: 'absolute', top: '-9999px', left: '-9999px', zIndex: -1 }}>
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
                היומן של {activeProfile?.name || 'התינוק/ת'}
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

            <div className="mt-8 text-center flex items-center gap-2 text-brand-sage/65 text-lg font-bold">
              <span>נוצר באפליקציית טעימלי • יומן טעימות ראשונות</span>
            </div>
          </div>
        </div>
      </div>

      {/* Lightbox Modal */}
      <AnimatePresence>
        {selectedLightboxImage && (
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
            onClick={() => setSelectedLightboxImage(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative max-w-full max-h-full flex flex-col items-center gap-4"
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
                className="px-6 py-2 bg-white text-brand-olive font-bold text-xs rounded-full shadow-soft active:scale-95 transition-all"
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
