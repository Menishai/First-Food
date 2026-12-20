import React, { useRef, useState } from 'react';
import { Download, Upload, FileSpreadsheet, ChevronDown } from 'lucide-react';
import { useFoodContext } from '../../context';
import { getBabyAge } from '../../utils/babyUtils';
import { babyNoun } from '../../utils/gender';
import { exportBackupZip, exportBackupJSON, exportAllToExcel } from '../../utils/exportUtils';
import { openSafeExternalUrl } from '../../utils/security';
import { isNativeApp } from '../../native/platform';
import { MEDICAL_DISCLAIMER_TEXT, MEDICAL_DISCLAIMER_TITLE, PRIVACY_POLICY_URL, TERMS_URL, legalUrl } from '../../data/legal';
import { DoctorReportButtons } from '../DoctorReportButtons';
import { useToast } from '../ToastProvider';

interface DataPanelProps {
  cloudConfigured: boolean;
}

export const DataPanel: React.FC<DataPanelProps> = ({ cloudConfigured }) => {
  const { profiles, activeProfile, activeProfileId, importBackupBytes, foods } = useFoodContext();
  const { showToast, confirmDialog } = useToast();
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [showAdvancedBackup, setShowAdvancedBackup] = useState(false);

  const babyAge = getBabyAge(activeProfile?.birthDate, activeProfile?.sex);
  const babyLabel = babyNoun(activeProfile?.sex);

  const handleExportExcel = async () => {
    const ok = await exportAllToExcel(foods, activeProfile?.name);
    if (ok) {
      showToast(isNativeApp() ? 'קובץ ה-Excel מוכן לשיתוף.' : 'קובץ ה-Excel ירד בהצלחה!', { type: 'success' });
    }
  };

  const handleBackupImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const accepted = await confirmDialog({
      title: 'שחזור מקובץ גיבוי',
      message: 'ייבוא קובץ גיבוי ידרוס את כל הפרופילים והנתונים הנוכחיים במכשיר זה. האם להמשיך?',
      confirmLabel: 'שחזר גיבוי',
      cancelLabel: 'ביטול',
      destructive: true,
    });

    if (!accepted) return;

    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const result = importBackupBytes(bytes);
      if (result.ok) {
        showToast('הגיבוי שוחזר בהצלחה כולל כל התמונות!', { type: 'success' });
      } else {
        showToast(result.error || 'שגיאה בשחזור הגיבוי. אנא ודאו שמדובר בקובץ תקין של טעימלי.', {
          type: 'error',
        });
      }
    } catch {
      showToast('לא ניתן לקרוא את הקובץ שנבחר.', { type: 'error' });
    }
  };

  const shareMedicalWhatsApp = () => {
    const completedList = foods.filter(f => f.status === 'הושלם');
    const sensitiveList = foods.filter(f => f.status === 'רגישות/תגובה');

    let text = `📋 *דו"ח טעימות עבור ${activeProfile?.name || babyLabel}* 👶\n`;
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
    <div className="flex flex-col gap-3.5 duration-300">
      {/* Clinical Medical Report Card */}
      <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 text-right">
        <div>
          <h3 className="font-serif text-sm font-bold text-[#2D2D2D]">
            📋 דו"ח לרופא או לטיפת חלב (PDF)
          </h3>
          <p className="text-xs text-brand-olive/75 font-semibold mt-0.5 leading-relaxed">
            בסיסי: חשד לתגובות, סטטוס האלרגנים, התקדמות וטעימות של השבועיים האחרונים. מפורט: גם גרפים, יומן מלא
            ומעקב תוספים.
          </p>
        </div>
        <DoctorReportButtons />
        <button
          type="button"
          onClick={shareMedicalWhatsApp}
          className="flex items-center justify-center gap-1.5 p-2.5 bg-[#25D366]/10 border border-[#25D366]/30 text-[#0F6E63] hover:bg-[#25D366]/20 rounded-lg font-bold text-xs shadow-soft transition-all active:scale-98"
        >
          <span>💬 סיכום קצר בוואטסאפ</span>
        </button>
      </div>

      {/* Unified Backup, Excel Export & Restore Card */}
      <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-3 text-right">
        <div>
          <h3 className="font-serif text-sm font-bold text-[#2D2D2D]">גיבוי ושחזור</h3>
          <p className="text-xs font-semibold text-brand-olive/75 mt-0.5 leading-relaxed">
            מומלץ: גיבוי ZIP מלא שומר את כל הפרופילים והתמונות באיכות גבוהה בקובץ אחד מאובטח.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={async () => {
              const res = await exportBackupZip(profiles, activeProfileId, activeProfile?.name);
              if (!res.delivered) return;
              if (res.omittedPhotos > 0) {
                const reasonText =
                  res.omittedReason === 'invalid-photo'
                    ? 'תמונות בפורמט פגום הושמטו'
                    : 'תמונות ישנות או גדולות מדי הושמטו כדי להישאר במגבלת 120MB';
                showToast(
                  `הגיבוי נשמר עם ${res.includedPhotos} תמונות (${res.omittedPhotos} ${reasonText}).`,
                  { type: 'warning', duration: 6500 }
                );
              } else {
                showToast(isNativeApp() ? 'קובץ הגיבוי (ZIP) מוכן לשיתוף.' : 'גיבוי מלא (ZIP) נשמר בהצלחה!', {
                  type: 'success',
                });
              }
            }}
            className="flex items-center justify-center gap-1.5 p-2.5 bg-brand-sage text-white hover:bg-brand-sage/95 transition-all rounded-lg font-bold text-xs shadow-soft"
            title="ייצוא קובץ ZIP מלא הכולל נתונים ותמונות באיכות גבוהה"
          >
            <Download size={14} />
            <span>גיבוי מלא (ZIP)</span>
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
          onClick={() => backupInputRef.current?.click()}
          className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-brand-sand hover:border-brand-sage/50 text-brand-olive hover:text-brand-sage transition-all rounded-lg font-bold text-xs bg-brand-cream/30"
        >
          <Upload size={14} />
          <span>טעינת קובץ גיבוי לשחזור (.zip / .json)</span>
        </button>
        <input
          type="file"
          ref={backupInputRef}
          onChange={handleBackupImport}
          accept=".zip,.json,application/zip,application/json"
          className="hidden"
        />

        {/* Advanced legacy JSON export */}
        <div className="pt-1 border-t border-brand-sand/35">
          <button
            type="button"
            aria-expanded={showAdvancedBackup}
            onClick={() => setShowAdvancedBackup(open => !open)}
            className="flex items-center justify-between w-full py-1 text-xs font-bold text-brand-olive/75 hover:text-brand-olive"
          >
            <span>אפשרויות מתקדמות</span>
            <ChevronDown size={14} className={`transition-transform ${showAdvancedBackup ? 'rotate-180' : ''}`} />
          </button>
          {showAdvancedBackup && (
            <button
              type="button"
              onClick={async () => {
                if (await exportBackupJSON(profiles, activeProfileId, activeProfile?.name)) {
                  showToast(isNativeApp() ? 'קובץ הגיבוי (JSON) מוכן לשיתוף.' : 'קובץ הגיבוי (JSON) נשמר בהצלחה!', {
                    type: 'success',
                  });
                }
              }}
              className="mt-2 w-full flex items-center justify-center gap-1.5 p-2 bg-brand-cream/40 border border-brand-sand/60 text-brand-olive/80 hover:bg-brand-cream rounded-lg font-bold text-xs"
            >
              <Download size={13} />
              <span>ייצוא גיבוי טקסטואלי ישן (JSON)</span>
            </button>
          )}
        </div>
      </div>

      {/* About and legal */}
      <div className="bg-white rounded-xl p-4 border border-brand-sand/50 shadow-soft flex flex-col gap-2 text-right">
        <h3 className="font-serif text-sm font-bold text-brand-olive">{MEDICAL_DISCLAIMER_TITLE}</h3>
        <p className="text-xs text-brand-olive/80 font-semibold leading-relaxed">{MEDICAL_DISCLAIMER_TEXT}</p>
        <p className="text-xs text-brand-olive/75 font-semibold leading-relaxed">
          מקורות עיקריים: חוזר אגף התזונה של משרד הבריאות על הזנת תינוקות ופעוטות (אוקטובר 2021) והנחיות עזרה ראשונה
          לתינוקות. הנתונים שתזינו נשמרים במכשיר זה
          {cloudConfigured ? ', ונשמרים גם בענן רק אם בחרתם להיכנס לחשבון.' : ' בלבד ואינם נשלחים לשרת.'}
        </p>
        <p className="text-xs font-bold text-brand-olive/85 flex gap-3">
          <a href={legalUrl(PRIVACY_POLICY_URL, isNativeApp())} target="_blank" rel="noopener" className="underline">
            מדיניות הפרטיות
          </a>
          <a href={legalUrl(TERMS_URL, isNativeApp())} target="_blank" rel="noopener" className="underline">
            תנאי השימוש
          </a>
        </p>
      </div>

      {/* App Info / Version — Unified טעימלי Branding (accessible contrast) */}
      <div className="text-center pt-1">
        <p className="text-xs font-bold tracking-wide text-brand-sage">טעימלי • TeimaLI v2.1</p>
        <p className="text-xs font-medium text-brand-olive/75 mt-0.5">
          יומן טעימות ראשונות — נעשה באהבה להורים טריים
        </p>
      </div>
    </div>
  );
};
