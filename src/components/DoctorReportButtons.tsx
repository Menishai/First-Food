import React, { useState } from 'react';
import { Crown, FileText, Loader2 } from 'lucide-react';
import { useFoodContext } from '../context';
import { useToast } from './ToastProvider';
import { usePremium } from '../premium/PremiumProvider';
import { buildDoctorReport } from '../reports/doctorReport';
import { isNativeApp } from '../native/platform';

/** Basic report (free) and detailed report with charts (Premium), as PDF. */
export const DoctorReportButtons: React.FC<{ onDone?: () => void }> = ({ onDone }) => {
  const { activeProfile, foods } = useFoodContext();
  const { showToast } = useToast();
  const premium = usePremium();
  const [busy, setBusy] = useState<'basic' | 'detailed' | null>(null);

  const make = async (detailed: boolean) => {
    if (!activeProfile || busy) return;
    if (detailed && !premium.requirePremium('report')) return;
    setBusy(detailed ? 'detailed' : 'basic');
    try {
      const report = buildDoctorReport({ profile: activeProfile, foods, detailed });
      const { shareReportPdf } = await import('../reports/pdf');
      const ok = await shareReportPdf(report);
      if (ok && !isNativeApp()) showToast('הדו"ח ירד כקובץ PDF.', { type: 'success' });
      onDone?.();
    } catch (err) {
      console.error('Report failed', err);
      showToast('לא הצלחנו להכין את הדו"ח. נסו שוב.', { type: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const btn =
    'flex items-center justify-center gap-1.5 p-2.5 rounded-lg font-bold text-xs shadow-soft transition-all active:scale-98 disabled:opacity-60';

  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        disabled={busy !== null}
        onClick={() => void make(false)}
        className={`${btn} bg-brand-cream/60 border border-brand-sand text-brand-sage hover:bg-brand-cream`}
      >
        {busy === 'basic' ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
        <span>דו"ח בסיסי</span>
      </button>
      <button
        type="button"
        disabled={busy !== null}
        onClick={() => void make(true)}
        className={`${btn} bg-brand-sage text-white`}
      >
        {busy === 'detailed' ? <Loader2 size={14} className="animate-spin" /> : <Crown size={14} />}
        <span>דו"ח מפורט{premium.isPremium ? '' : ' · Premium'}</span>
      </button>
    </div>
  );
};
