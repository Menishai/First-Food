import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Crown, ShieldCheck, X } from 'lucide-react';
import { usePremium, type PaywallPackage } from './PremiumProvider';
import { PAYWALL_HEADLINES, type PaywallReason } from './config';
import { isCloudAvailable } from '../cloud/config';
import { isNativeApp, nativePlatform } from '../native/platform';
import { legalUrl, PRIVACY_POLICY_URL, TERMS_URL } from '../data/legal';
import { useModalA11y } from '../hooks/useModalA11y';

const PERIOD_LABEL: Record<PaywallPackage['kind'], string> = { annual: 'לשנה', monthly: 'לחודש', other: '' };
const NAME_LABEL: Record<PaywallPackage['kind'], string> = { annual: 'שנתי', monthly: 'חודשי', other: 'מנוי' };

const savingsPercent = (packages: PaywallPackage[]): number | null => {
  const annual = packages.find(p => p.kind === 'annual');
  const monthly = packages.find(p => p.kind === 'monthly');
  if (!annual || !monthly || monthly.price <= 0) return null;
  const pct = Math.round((1 - annual.price / (monthly.price * 12)) * 100);
  return pct >= 5 ? pct : null;
};

const formatDate = (ms: number) => new Date(ms).toLocaleDateString('he-IL');

export const Paywall: React.FC<{ reason: PaywallReason }> = ({ reason }) => {
  const premium = usePremium();
  const native = isNativeApp();
  const store = nativePlatform() === 'ios' ? 'App Store' : 'Google Play';
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);
  useModalA11y(modalRef, premium.closePaywall);

  useEffect(() => {
    if (!selected && premium.packages.length) setSelected(premium.packages[0].id);
  }, [premium.packages, selected]);

  const chosen = premium.packages.find(p => p.id === selected) ?? null;
  const savings = savingsPercent(premium.packages);

  const features = [
    'דו"ח מפורט לרופא: גרפים, יומן מלא ומעקב תוספים',
    'תכנית האכלה שבועית חכמה: מזונות חדשים, אלרגנים ומקורות ברזל',
    'מעקב אחרי יותר מתינוק אחד',
    'המדריך המלא לכל המזונות: רכיבים תזונתיים והכנה לפי גיל',
    // Cloud sync is offered where it works (the web app today; the phone apps in the next update).
    ...(isCloudAvailable() ? ['גיבוי בענן ושיתוף עם בן/בת הזוג (בן/בת הזוג מצטרפים בחינם)'] : []),
  ];

  const buy = async () => {
    if (!chosen) return;
    setBusy(true);
    await premium.purchase(chosen.id);
    setBusy(false);
  };

  const restore = async () => {
    setBusy(true);
    await premium.restore();
    setBusy(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center bg-brand-olive/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paywall-title"
      data-paywall-open="true"
      onClick={e => {
        if (e.target === e.currentTarget) premium.closePaywall();
      }}
      dir="rtl"
    >
      <motion.div
        ref={modalRef}
        tabIndex={-1}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-xl shadow-xl flex flex-col max-h-[92dvh] overflow-hidden pb-[env(safe-area-inset-bottom)] outline-none"
      >
        <div className="relative bg-brand-sage text-white px-5 pt-5 pb-4 text-right">
          <button
            type="button"
            onClick={premium.closePaywall}
            aria-label="סגירה"
            className="absolute left-3 top-3 w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10"
          >
            <X size={20} />
          </button>
          <div className="flex items-center gap-2 text-xs font-bold text-white/85">
            <Crown size={16} /> טעימלי Premium
          </div>
          <h2 id="paywall-title" className="font-serif font-bold text-xl mt-1 leading-snug pl-10">
            {PAYWALL_HEADLINES[reason]}
          </h2>
        </div>

        <div className="p-5 flex flex-col gap-4 overflow-y-auto no-scrollbar text-right">
          {premium.isPremium ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-bold text-brand-sage flex items-center gap-1.5">
                <Check size={16} /> Premium פעיל
                {premium.source === 'family' ? ' (דרך המשפחה המשותפת)' : premium.source === 'preview' ? ' (גרסת בדיקה)' : ''}
              </p>
              {premium.source === 'store' && premium.expiresAt && (
                <p className="text-sm font-semibold text-brand-olive/80">
                  {premium.inTrial ? 'תקופת הניסיון' : 'המנוי'} {premium.willRenew ? 'מתחדש' : 'מסתיים'} ב-{formatDate(premium.expiresAt)}.
                </p>
              )}
              {premium.source === 'store' && premium.managementUrl && (
                <a
                  href={premium.managementUrl}
                  target="_blank"
                  rel="noopener"
                  className="text-sm font-bold text-brand-olive underline"
                >
                  ניהול או ביטול המנוי ב-{store}
                </a>
              )}
            </div>
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {features.map(f => (
                  <li key={f} className="flex items-start gap-2 text-sm font-semibold text-brand-olive">
                    <Check size={16} className="text-brand-sage shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
              <p className="text-xs font-semibold text-brand-olive/70 flex items-start gap-1.5 leading-relaxed">
                <ShieldCheck size={14} className="shrink-0 mt-0.5" />
                כל מה שקשור לבטיחות נשאר חינמי תמיד: יומן הטעימות, אזהרות אלרגנים, מדריך חנק ועזרה ראשונה, והדו"ח הבסיסי
                לרופא.
              </p>

              {!native ? (
                <p className="p-3 rounded-lg bg-brand-cream/60 border border-brand-sand text-sm font-semibold text-brand-olive">
                  את Premium אפשר להפעיל באפליקציית טעימלי לאנדרואיד ולאייפון.
                </p>
              ) : !premium.purchasesAvailable ? (
                <p className="p-3 rounded-lg bg-brand-cream/60 border border-brand-sand text-sm font-semibold text-brand-olive">
                  הרכישה עדיין לא זמינה בגרסה הזו של האפליקציה.
                </p>
              ) : premium.loadingPackages ? (
                <p className="text-sm font-semibold text-brand-olive/70" role="status">
                  טוענים את המחירים…
                </p>
              ) : premium.packages.length === 0 ? (
                <p className="text-sm font-semibold text-brand-olive/80">
                  לא הצלחנו לטעון את המינויים כרגע. בדקו את החיבור לאינטרנט ונסו שוב.
                </p>
              ) : (
                <>
                  <div className="flex flex-col gap-2" role="radiogroup" aria-label="בחירת מנוי">
                    {premium.packages.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={selected === p.id}
                        onClick={() => setSelected(p.id)}
                        className={`p-3 rounded-xl border-2 flex items-center justify-between gap-2 text-right transition-all ${
                          selected === p.id ? 'border-brand-sage bg-brand-cream/60' : 'border-brand-sand bg-white'
                        }`}
                      >
                        <span className="flex flex-col">
                          <span className="text-sm font-bold text-brand-olive">
                            {NAME_LABEL[p.kind]}
                            {p.kind === 'annual' && savings ? (
                              <span className="mr-2 text-xs font-bold text-white bg-brand-sage rounded-full px-2 py-0.5">
                                חיסכון של {savings}%
                              </span>
                            ) : null}
                          </span>
                          {p.trial && <span className="text-xs font-semibold text-brand-olive/70">{p.trial} ראשונים חינם</span>}
                        </span>
                        <span className="text-base font-extrabold text-brand-olive" dir="ltr">
                          {p.priceString}
                          <span className="text-xs font-semibold text-brand-olive/70"> {PERIOD_LABEL[p.kind]}</span>
                        </span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={!chosen || busy}
                    onClick={() => void buy()}
                    className="w-full py-3.5 rounded-xl bg-brand-sage text-white font-bold text-base shadow-soft disabled:opacity-50"
                  >
                    {chosen?.trial ? `התחלת ${chosen.trial} ניסיון חינם` : 'הצטרפות ל-Premium'}
                  </button>

                  {chosen && (
                    <p className="text-[12px] leading-relaxed font-semibold text-brand-olive/70">
                      {chosen.trial
                        ? `${chosen.trial} ראשונים חינם, ואחר כך ${chosen.priceString} ${PERIOD_LABEL[chosen.kind]}. `
                        : `${chosen.priceString} ${PERIOD_LABEL[chosen.kind]}. `}
                      המנוי מתחדש אוטומטית עד שמבטלים. אפשר לבטל בכל עת בהגדרות {store}, ולפחות 24 שעות לפני סוף התקופה
                      כדי שלא תחויבו על התקופה הבאה.
                    </p>
                  )}
                </>
              )}
            </>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold text-brand-olive/80 border-t border-brand-sand/50 pt-3">
            {native && premium.purchasesAvailable && (
              <button type="button" disabled={busy} onClick={() => void restore()} className="underline">
                שחזור רכישות
              </button>
            )}
            <a href={legalUrl(TERMS_URL, native)} target="_blank" rel="noopener" className="underline">
              תנאי שימוש
            </a>
            <a href={legalUrl(PRIVACY_POLICY_URL, native)} target="_blank" rel="noopener" className="underline">
              מדיניות פרטיות
            </a>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
