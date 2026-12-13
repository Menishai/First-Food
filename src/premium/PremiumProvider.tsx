import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { useToast } from '../components/ToastProvider';
import { isNativeApp, nativePlatform } from '../native/platform';
import { isPremiumPreview, PREMIUM_ENTITLEMENT, revenueCatKeys, type PaywallReason } from './config';
import { Paywall } from './Paywall';

/** A subscription option as shown on the paywall. */
export interface PaywallPackage {
  id: string;
  kind: 'annual' | 'monthly' | 'other';
  priceString: string;
  price: number;
  /** e.g. "7 ימים", when the product starts with a free trial. */
  trial: string | null;
}

export type PremiumSource = 'store' | 'family' | 'preview' | null;

interface PremiumContextValue {
  /** Premium features unlocked (own subscription, the family's, or a preview build). */
  isPremium: boolean;
  /** This parent's own store subscription (not the family's). */
  storePremium: boolean;
  source: PremiumSource;
  /** When the parent's own subscription ends or renews (ms), if known. */
  expiresAt: number | null;
  willRenew: boolean | null;
  inTrial: boolean;
  /** Purchases work here (inside the app, with RevenueCat set up). */
  purchasesAvailable: boolean;
  packages: PaywallPackage[];
  loadingPackages: boolean;
  managementUrl: string | null;
  paywallReason: PaywallReason | null;
  openPaywall: (reason: PaywallReason) => void;
  closePaywall: () => void;
  /** True when Premium is active; otherwise opens the paywall and returns false. */
  requirePremium: (reason: PaywallReason) => boolean;
  loadPackages: () => Promise<void>;
  purchase: (packageId: string) => Promise<boolean>;
  restore: () => Promise<void>;
  /** The family's Premium (set by the cloud layer from the family record). */
  setFamilyPremiumUntil: (until: number | null) => void;
  /** Attach the store subscription to the signed-in account (or detach on sign-out). */
  linkStoreUser: (uid: string | null) => Promise<void>;
}

const PremiumContext = createContext<PremiumContextValue | undefined>(undefined);

type PurchasesModule = typeof import('@revenuecat/purchases-capacitor');

interface CustomerInfoLike {
  entitlements: {
    active: Record<string, { expirationDate?: string | null; willRenew?: boolean; periodType?: string } | undefined>;
  };
  managementURL?: string | null;
}

const errorCode = (err: unknown): string =>
  err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
const isCancelled = (err: unknown): boolean =>
  Boolean(err && typeof err === 'object' && 'userCancelled' in err && (err as { userCancelled?: boolean }).userCancelled) ||
  errorCode(err) === '1' ||
  errorCode(err) === 'PURCHASE_CANCELLED';

const PERIOD_UNITS_HE: Record<string, [string, string]> = {
  DAY: ['יום', 'ימים'],
  WEEK: ['שבוע', 'שבועות'],
  MONTH: ['חודש', 'חודשים'],
  YEAR: ['שנה', 'שנים'],
};

const describePeriod = (value: number, unit: string): string => {
  const [one, many] = PERIOD_UNITS_HE[unit.toUpperCase()] ?? ['', ''];
  if (!one) return '';
  return value === 1 ? one : `${value} ${many}`;
};

/** Free-trial length of a store product, from iOS intro offers or Android free phases. */
const trialOf = (product: unknown): string | null => {
  const p = product as {
    introPrice?: { price?: number; periodUnit?: string; periodNumberOfUnits?: number } | null;
    defaultOption?: { freePhase?: { billingPeriod?: { unit?: string; value?: number } } | null } | null;
  };
  if (p.introPrice && p.introPrice.price === 0 && p.introPrice.periodUnit && p.introPrice.periodNumberOfUnits) {
    return describePeriod(p.introPrice.periodNumberOfUnits, p.introPrice.periodUnit) || null;
  }
  const free = p.defaultOption?.freePhase?.billingPeriod;
  if (free?.unit && free.value) return describePeriod(free.value, free.unit) || null;
  return null;
};

export const PremiumProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showToast } = useToast();
  const preview = isPremiumPreview();
  const apiKey = nativePlatform() === 'ios' ? revenueCatKeys.ios : nativePlatform() === 'android' ? revenueCatKeys.android : undefined;
  const purchasesAvailable = isNativeApp() && Boolean(apiKey);

  const [storePremium, setStorePremium] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [willRenew, setWillRenew] = useState<boolean | null>(null);
  const [inTrial, setInTrial] = useState(false);
  const [managementUrl, setManagementUrl] = useState<string | null>(null);
  const [familyPremiumUntil, setFamilyPremiumUntil] = useState<number | null>(null);
  const [packages, setPackages] = useState<PaywallPackage[]>([]);
  const [loadingPackages, setLoadingPackages] = useState(false);
  const [paywallReason, setPaywallReason] = useState<PaywallReason | null>(null);

  const purchasesRef = useRef<PurchasesModule | null>(null);
  const readyRef = useRef<Promise<PurchasesModule | null> | null>(null);
  const rawPackagesRef = useRef(new Map<string, unknown>());

  const applyCustomerInfo = useCallback((info: CustomerInfoLike) => {
    const entitlement = info.entitlements.active[PREMIUM_ENTITLEMENT];
    setStorePremium(Boolean(entitlement));
    setExpiresAt(entitlement?.expirationDate ? Date.parse(entitlement.expirationDate) : null);
    setWillRenew(entitlement ? Boolean(entitlement.willRenew) : null);
    setInTrial(entitlement?.periodType === 'TRIAL');
    setManagementUrl(info.managementURL ?? null);
  }, []);

  /** Configures RevenueCat once (native apps with a key only). */
  const ready = useCallback((): Promise<PurchasesModule | null> => {
    if (!purchasesAvailable || !apiKey) return Promise.resolve(null);
    if (!readyRef.current) {
      readyRef.current = (async () => {
        const mod = await import('@revenuecat/purchases-capacitor');
        if (import.meta.env.DEV) await mod.Purchases.setLogLevel({ level: mod.LOG_LEVEL.DEBUG });
        await mod.Purchases.configure({ apiKey });
        const { customerInfo } = await mod.Purchases.getCustomerInfo();
        applyCustomerInfo(customerInfo as unknown as CustomerInfoLike);
        await mod.Purchases.addCustomerInfoUpdateListener(info => applyCustomerInfo(info as unknown as CustomerInfoLike));
        purchasesRef.current = mod;
        return mod;
      })().catch(err => {
        console.warn('RevenueCat setup failed', err);
        readyRef.current = null;
        return null;
      });
    }
    return readyRef.current;
  }, [apiKey, applyCustomerInfo, purchasesAvailable]);

  useEffect(() => {
    void ready();
  }, [ready]);

  const loadPackages = useCallback(async () => {
    const mod = await ready();
    if (!mod) return;
    setLoadingPackages(true);
    try {
      const offerings = await mod.Purchases.getOfferings();
      const available = offerings.current?.availablePackages ?? [];
      rawPackagesRef.current = new Map(available.map(p => [p.identifier, p]));
      const mapped: PaywallPackage[] = available.map(p => ({
        id: p.identifier,
        kind: p.packageType === 'ANNUAL' ? 'annual' : p.packageType === 'MONTHLY' ? 'monthly' : 'other',
        priceString: p.product.priceString,
        price: p.product.price,
        trial: trialOf(p.product),
      }));
      const order = { annual: 0, monthly: 1, other: 2 } as const;
      setPackages(mapped.sort((a, b) => order[a.kind] - order[b.kind]));
    } catch (err) {
      console.warn('Loading subscriptions failed', err);
      setPackages([]);
    } finally {
      setLoadingPackages(false);
    }
  }, [ready]);

  const purchase = useCallback(
    async (packageId: string) => {
      const mod = await ready();
      const aPackage = rawPackagesRef.current.get(packageId);
      if (!mod || !aPackage) return false;
      try {
        const result = await mod.Purchases.purchasePackage({ aPackage: aPackage as never });
        applyCustomerInfo(result.customerInfo as unknown as CustomerInfoLike);
        const active = Boolean((result.customerInfo as unknown as CustomerInfoLike).entitlements.active[PREMIUM_ENTITLEMENT]);
        if (active) {
          showToast('ברוכים הבאים ל-Premium! 🎉', { type: 'success' });
          setPaywallReason(null);
        }
        return active;
      } catch (err) {
        if (!isCancelled(err)) {
          console.warn('Purchase failed', err);
          showToast('הרכישה לא הושלמה. לא חויבתם. נסו שוב בעוד רגע.', { type: 'error' });
        }
        return false;
      }
    },
    [applyCustomerInfo, ready, showToast]
  );

  const restore = useCallback(async () => {
    const mod = await ready();
    if (!mod) return;
    try {
      const { customerInfo } = await mod.Purchases.restorePurchases();
      applyCustomerInfo(customerInfo as unknown as CustomerInfoLike);
      const active = Boolean((customerInfo as unknown as CustomerInfoLike).entitlements.active[PREMIUM_ENTITLEMENT]);
      showToast(active ? 'המנוי שוחזר. Premium פעיל.' : 'לא נמצא מנוי פעיל בחשבון החנות הזה.', {
        type: active ? 'success' : 'info',
      });
      if (active) setPaywallReason(null);
    } catch (err) {
      console.warn('Restore failed', err);
      showToast('השחזור נכשל. בדקו את החיבור ונסו שוב.', { type: 'error' });
    }
  }, [applyCustomerInfo, ready, showToast]);

  const linkStoreUser = useCallback(
    async (uid: string | null) => {
      const mod = await ready();
      if (!mod) return;
      try {
        if (uid) {
          const { customerInfo } = await mod.Purchases.logIn({ appUserID: uid });
          applyCustomerInfo(customerInfo as unknown as CustomerInfoLike);
        } else {
          const { isAnonymous } = await mod.Purchases.isAnonymous();
          if (!isAnonymous) {
            const { customerInfo } = await mod.Purchases.logOut();
            applyCustomerInfo(customerInfo as unknown as CustomerInfoLike);
          }
        }
      } catch (err) {
        console.warn('Linking the subscription to the account failed', err);
      }
    },
    [applyCustomerInfo, ready]
  );

  const familyPremium = familyPremiumUntil !== null && familyPremiumUntil > Date.now();
  const isPremium = preview || storePremium || familyPremium;
  const source: PremiumSource = storePremium ? 'store' : familyPremium ? 'family' : preview ? 'preview' : null;

  const openPaywall = useCallback(
    (reason: PaywallReason) => {
      setPaywallReason(reason);
      void loadPackages();
    },
    [loadPackages]
  );
  const closePaywall = useCallback(() => setPaywallReason(null), []);
  const requirePremium = useCallback(
    (reason: PaywallReason) => {
      if (isPremium) return true;
      openPaywall(reason);
      return false;
    },
    [isPremium, openPaywall]
  );

  // The Android back button closes the paywall (see native/shell.ts).
  useEffect(() => {
    const onClose = () => setPaywallReason(null);
    window.addEventListener('teimali:close-paywall', onClose);
    return () => window.removeEventListener('teimali:close-paywall', onClose);
  }, []);

  const value = useMemo<PremiumContextValue>(
    () => ({
      isPremium,
      storePremium,
      source,
      expiresAt,
      willRenew,
      inTrial,
      purchasesAvailable,
      packages,
      loadingPackages,
      managementUrl,
      paywallReason,
      openPaywall,
      closePaywall,
      requirePremium,
      loadPackages,
      purchase,
      restore,
      setFamilyPremiumUntil,
      linkStoreUser,
    }),
    [
      isPremium,
      storePremium,
      source,
      expiresAt,
      willRenew,
      inTrial,
      purchasesAvailable,
      packages,
      loadingPackages,
      managementUrl,
      paywallReason,
      openPaywall,
      closePaywall,
      requirePremium,
      loadPackages,
      purchase,
      restore,
      linkStoreUser,
    ]
  );

  return (
    <PremiumContext.Provider value={value}>
      {children}
      <AnimatePresence>{paywallReason && <Paywall reason={paywallReason} />}</AnimatePresence>
    </PremiumContext.Provider>
  );
};

export const usePremium = (): PremiumContextValue => {
  const ctx = useContext(PremiumContext);
  if (!ctx) throw new Error('usePremium must be used within a PremiumProvider');
  return ctx;
};
