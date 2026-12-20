import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useModalA11y } from '../hooks/useModalA11y';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  type?: ToastType;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface ConfirmState extends ConfirmOptions {
  resolve: (result: boolean) => void;
}

interface ToastContextType {
  showToast: (message: string, options?: ToastOptions) => void;
  confirmDialog: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const confirmRef = useRef<HTMLDivElement>(null);

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, options: ToastOptions = {}) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const { type = 'success', actionLabel, onAction, duration = actionLabel ? 5500 : 3500 } = options;

      setToasts(prev => [...prev.slice(-2), { id, message, type, actionLabel, onAction }]);

      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const confirmDialog = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ ...options, resolve });
    });
  }, []);

  const handleConfirmChoice = useCallback(
    (accepted: boolean) => {
      if (confirmState) {
        confirmState.resolve(accepted);
        setConfirmState(null);
      }
    },
    [confirmState]
  );

  const cancelConfirm = useCallback(() => handleConfirmChoice(false), [handleConfirmChoice]);
  useModalA11y(confirmRef, cancelConfirm, Boolean(confirmState));

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(t => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const iconByType: Record<ToastType, React.ReactNode> = {
    success: <CheckCircle2 size={16} className="text-brand-sage shrink-0" />,
    error: <AlertCircle size={16} className="text-red-600 shrink-0" />,
    warning: <AlertTriangle size={16} className="text-amber-600 shrink-0" />,
    info: <Info size={16} className="text-brand-sage shrink-0" />,
  };

  const borderByType: Record<ToastType, string> = {
    success: 'border-brand-sage/40 bg-white text-brand-olive',
    error: 'border-red-300 bg-red-50 text-red-900',
    warning: 'border-amber-300 bg-amber-50 text-amber-900',
    info: 'border-brand-sand bg-white text-brand-olive',
  };

  return (
    <ToastContext.Provider value={{ showToast, confirmDialog }}>
      {children}

      {/* Toast Container */}
      <div
        className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[260] w-[92%] max-w-md flex flex-col gap-2 pointer-events-none"
        dir="rtl"
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-xl text-xs font-bold ${borderByType[toast.type]}`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {iconByType[toast.type]}
                <span className="leading-snug">{toast.message}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {toast.actionLabel && toast.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.onAction?.();
                      dismissToast(toast.id);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-brand-sage text-white text-xs font-bold hover:bg-brand-sage/90 transition-colors"
                  >
                    {toast.actionLabel}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="סגירת הודעה"
                  className="p-1 rounded-lg text-brand-olive/70 hover:text-brand-olive transition-colors"
                >
                  <X size={14} />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Confirm Dialog */}
      <AnimatePresence>
        {confirmState && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[270] flex items-center justify-center bg-brand-olive/40 backdrop-blur-sm p-4"
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            onClick={(e) => e.target === e.currentTarget && handleConfirmChoice(false)}
          >
            <motion.div
              ref={confirmRef}
              tabIndex={-1}
              initial={{ scale: 0.95, opacity: 0, y: 8 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 8 }}
              className="bg-white w-full max-w-sm rounded-2xl border border-brand-sand/60 shadow-2xl p-6 flex flex-col gap-4 text-right outline-none"
            >
              <div className="flex items-start gap-3">
                <div
                  className={`p-2 rounded-xl shrink-0 ${
                    confirmState.destructive
                      ? 'bg-red-50 text-red-600 border border-red-200'
                      : 'bg-brand-cream text-brand-sage border border-brand-sand'
                  }`}
                >
                  {confirmState.destructive ? <AlertTriangle size={20} /> : <Info size={20} />}
                </div>
                <div className="flex flex-col gap-1">
                  <h3 id="confirm-dialog-title" className="font-serif font-bold text-base text-brand-olive">
                    {confirmState.title}
                  </h3>
                  <p className="text-xs text-brand-olive/70 font-semibold leading-relaxed">
                    {confirmState.message}
                  </p>
                </div>
              </div>

              <div className="flex gap-2.5 mt-1">
                <button
                  type="button"
                  onClick={() => handleConfirmChoice(true)}
                  className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold shadow-soft active:scale-98 transition-all ${
                    confirmState.destructive
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-brand-sage text-white hover:bg-brand-sage/90'
                  }`}
                >
                  {confirmState.confirmLabel || 'אישור'}
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmChoice(false)}
                  className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-brand-cream text-brand-olive/70 border border-brand-sand hover:bg-brand-sand/50 active:scale-98 transition-all"
                >
                  {confirmState.cancelLabel || 'ביטול'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextType => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};
