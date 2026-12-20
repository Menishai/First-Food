import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, X } from 'lucide-react';
import { isNativeApp } from '../native/platform';
import {
  AllergenWatchEntry,
  dismissAllergenWatch,
  formatClockHHMM,
  formatRemainingWatchTime,
  getProfileAllergenWatches,
  subscribeAllergenWatches,
} from '../utils/allergenWatch';
import { useToast } from './ToastProvider';

interface AllergenWatchBannerProps {
  profileId: string;
  onReportReaction: (watch: AllergenWatchEntry) => void;
}

export const AllergenWatchBanner: React.FC<AllergenWatchBannerProps> = ({
  profileId,
  onReportReaction,
}) => {
  const { showToast } = useToast();
  const [now, setNow] = useState(() => Date.now());
  const [watches, setWatches] = useState<AllergenWatchEntry[]>(() =>
    getProfileAllergenWatches(profileId)
  );

  useEffect(() => {
    const refresh = () => {
      const current = Date.now();
      setNow(current);
      setWatches(getProfileAllergenWatches(profileId, current));
    };
    refresh();
    const unsub = subscribeAllergenWatches(refresh);
    const interval = setInterval(refresh, 30_000);
    return () => {
      unsub();
      clearInterval(interval);
    };
  }, [profileId]);

  if (watches.length === 0) return null;

  const native = isNativeApp();

  return (
    <div className="flex flex-col gap-2" aria-label="מעקב השגחה לאחר חשיפה לאלרגן">
      {watches.map(watch => {
        const remainingMs = watch.checkAt - now;
        const isDue = remainingMs <= 0;

        return (
          <div
            key={watch.id}
            role={isDue ? 'alert' : 'status'}
            className={`rounded-xl p-3.5 border shadow-soft flex flex-col gap-2.5 text-right ${
              isDue
                ? 'bg-amber-50 border-amber-400'
                : 'bg-amber-50/55 border-amber-200'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                    isDue
                      ? 'bg-amber-100 border-amber-300 text-amber-800'
                      : 'bg-white border-amber-200 text-amber-700'
                  }`}
                >
                  <Clock size={18} />
                </div>
                <div className="min-w-0">
                  <h4 className="font-serif font-bold text-sm text-amber-950 leading-snug">
                    {isDue
                      ? `עברו ${watch.durationMinutes === 180 ? '3 שעות' : 'שעתיים'} מחשיפה ל${watch.foodName} — הכל בסדר?`
                      : `מעקב השגחה: ${watch.foodIcon} ${watch.foodName}`}
                  </h4>
                  <p className="text-xs font-semibold text-amber-900/85 mt-0.5 leading-relaxed">
                    {isDue
                      ? `נחשף בשעה ${formatClockHHMM(watch.startedAt)}. אשרו שהכל תקין או תעדו תגובה אם הופיעו תסמינים.`
                      : `נותרו ${formatRemainingWatchTime(remainingMs)} (עד ${formatClockHHMM(watch.checkAt)}). שימו לב לפריחה, נפיחות, הקאות או שיעול.`}
                  </p>
                </div>
              </div>

              {!isDue && (
                <button
                  type="button"
                  onClick={() => {
                    dismissAllergenWatch(watch.id);
                    showToast(`מעקב ${watch.foodName} הוסר`, { type: 'info' });
                  }}
                  aria-label={`ביטול מעקב ${watch.foodName}`}
                  className="w-9 h-9 flex items-center justify-center rounded-lg text-amber-900/70 hover:bg-amber-100 transition-colors shrink-0"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {!isDue && !native && (
              <p className="text-xs font-semibold text-amber-900/75 bg-white/70 border border-amber-200/70 rounded-lg px-2.5 py-1.5 leading-snug">
                בדפדפן לא מובטחת התראה כשהאפליקציה סגורה — הציצו כאן שוב ב-{formatClockHHMM(watch.checkAt)} או הגדירו שעון בטלפון.
              </p>
            )}

            {!isDue && native && watch.notificationDisabledByUser && (
              <p className="text-xs font-semibold text-amber-900/75 bg-white/70 border border-amber-200/70 rounded-lg px-2.5 py-1.5 leading-snug">
                התראת הטלפון למעקב אלרגן כבויה בהגדרות — הבאנר כאן נשאר פעיל עד {formatClockHHMM(watch.checkAt)}.
              </p>
            )}

            {!isDue && native && !watch.notificationDisabledByUser && watch.nativeNotificationScheduled === false && (
              <p className="text-xs font-semibold text-amber-900/85 bg-white/75 border border-amber-300/80 rounded-lg px-2.5 py-1.5 leading-snug">
                ההתראות כבויות במכשיר — הציצו כאן שוב ב-{formatClockHHMM(watch.checkAt)} או הפעילו התראות בהגדרות הטלפון.
              </p>
            )}

            {!isDue && native && !watch.notificationDisabledByUser && watch.nativeNotificationScheduled === true && (
              <p className="text-xs font-semibold text-brand-sage bg-white/75 border border-brand-sand rounded-lg px-2.5 py-1.5 leading-snug">
                🔔 תזכורת אוטומטית תישלח בשעה {formatClockHHMM(watch.checkAt)} גם כשהאפליקציה סגורה.
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              {isDue ? (
                <button
                  type="button"
                  onClick={() => {
                    dismissAllergenWatch(watch.id);
                    showToast(`מעולה! מעקב ${watch.foodName} הסתיים ללא תגובה.`, { type: 'success' });
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-brand-sage text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-soft hover:bg-brand-sage/95 active:scale-[0.98] transition-all"
                >
                  <CheckCircle2 size={15} />
                  <span>הכל תקין</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    dismissAllergenWatch(watch.id);
                    showToast(`מעקב ${watch.foodName} סומן כתקין`, { type: 'success' });
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-white border border-brand-sand text-brand-sage font-bold text-xs flex items-center justify-center gap-1.5 shadow-soft hover:bg-brand-cream transition-all"
                >
                  <CheckCircle2 size={15} />
                  <span>הכל תקין עד כה</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onReportReaction(watch)}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-red-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-soft hover:bg-red-700 active:scale-[0.98] transition-all"
              >
                <AlertTriangle size={15} />
                <span>הופיעה תגובה</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
