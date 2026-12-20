import React, { useRef } from 'react';
import { motion } from 'motion/react';
import { ShieldAlert } from 'lucide-react';
import { MEDICAL_DISCLAIMER_TEXT, MEDICAL_DISCLAIMER_TITLE, recordDisclaimerAccepted } from '../data/legal';
import { useModalA11y } from '../hooks/useModalA11y';

interface DisclaimerModalProps {
  onAccept: () => void;
}

/** One-time notice for users who finished onboarding before the disclaimer existed. */
export const DisclaimerModal: React.FC<DisclaimerModalProps> = ({ onAccept }) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useModalA11y(modalRef);

  const accept = () => {
    recordDisclaimerAccepted();
    onAccept();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[220] flex items-center justify-center bg-brand-olive/45 backdrop-blur-sm p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="disclaimer-title"
    >
      <motion.div
        ref={modalRef}
        tabIndex={-1}
        initial={{ scale: 0.96, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.96, opacity: 0, y: 6 }}
        className="bg-white w-full max-w-md rounded-2xl border border-brand-sand/60 shadow-2xl p-6 flex flex-col gap-4 text-right outline-none"
      >
        <div className="flex items-center gap-3">
          <div className="bg-brand-cream text-brand-sage p-2 rounded-xl border border-brand-sand/40">
            <ShieldAlert size={20} />
          </div>
          <h2 id="disclaimer-title" className="font-serif text-base font-bold text-brand-olive leading-snug">
            {MEDICAL_DISCLAIMER_TITLE}
          </h2>
        </div>
        <p className="text-sm text-brand-olive/80 font-semibold leading-relaxed">{MEDICAL_DISCLAIMER_TEXT}</p>
        <button
          type="button"
          onClick={accept}
          autoFocus
          className="w-full py-3.5 bg-brand-sage text-white rounded-xl font-bold text-sm shadow-soft hover:bg-brand-sage/95 active:scale-[0.98] transition-all"
        >
          הבנתי
        </button>
      </motion.div>
    </motion.div>
  );
};
