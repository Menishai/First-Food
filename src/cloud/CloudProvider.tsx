import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useFoodContext } from '../context';
import { useToast } from '../components/ToastProvider';
import { PRIVACY_POLICY_VERSION } from '../data/legal';
import { isAppleSignInEnabled, isCloudAvailable } from './config';
import { usePremium } from '../premium/PremiumProvider';
import {
  cloudErrorMessage,
  completeEmailSignIn,
  completeRedirectSignIn,
  confirmIdentityForDeletion,
  createInvite as apiCreateInvite,
  deleteCloudAccount,
  deleteFamilyData,
  ensureFamily,
  getUserRecord,
  joinFamily as apiJoinFamily,
  pendingConsentVersion,
  recordConsent,
  removeFamilyMember,
  sendEmailSignInLink,
  setFamilyPremiumUntil,
  signInWith,
  signOutCloud,
  urlHasEmailLink,
  watchAuth,
  watchFamily,
  type CloudUser,
  type FamilyInfo,
  type SignInMethod,
} from './api';
import { SyncEngine, type SyncStatus } from './syncEngine';
import { clearPendingProfileDeletes, getRememberedUid, setLinkedFamily, setRememberedUid } from './localState';

/**
 * off            – cloud not configured in this build (no Firebase settings)
 * signed-out     – no account on this device
 * loading        – connecting / checking the account
 * needs-email    – opened a sign-in link on another device; asks for the email again
 * needs-consent  – signed in but has not agreed to the privacy policy yet
 * ready          – signed in, family known, sync running
 */
export type CloudPhase = 'off' | 'signed-out' | 'loading' | 'needs-email' | 'needs-consent' | 'ready';

interface CloudContextValue {
  configured: boolean;
  appleEnabled: boolean;
  /** Backup and sync are allowed (Premium, own or the family's). */
  cloudAllowed: boolean;
  phase: CloudPhase;
  user: CloudUser | null;
  family: FamilyInfo | null;
  sync: SyncStatus | null;
  busy: boolean;
  signIn: (method: SignInMethod) => Promise<void>;
  sendEmailLink: (email: string) => Promise<boolean>;
  finishEmailLink: (email: string) => Promise<void>;
  giveConsent: () => Promise<void>;
  signOut: (options: { wipeLocal: boolean }) => Promise<void>;
  createInvite: () => Promise<{ code: string; expiresAt: number } | null>;
  joinFamily: (code: string) => Promise<boolean>;
  removeMember: (uid: string) => Promise<void>;
  leaveFamily: () => Promise<void>;
  deleteAccount: (options: { wipeLocal: boolean }) => Promise<boolean>;
  syncNow: () => void;
  /** Try connecting the account again after an error. */
  retry: () => void;
}

const CloudContext = createContext<CloudContextValue | undefined>(undefined);

/** A sign-in link works once; never try it twice in one page load (React may mount twice in development). */
let emailLinkHandled = false;

export const CloudProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profiles, replaceProfiles, activeProfileId, switchProfile } = useFoodContext();
  const { showToast } = useToast();
  const premium = usePremium();
  const configured = isCloudAvailable();
  // Backup and sync are Premium; a partner in a Premium family is covered by it.
  const cloudAllowed = premium.isPremium;

  const [phase, setPhase] = useState<CloudPhase>(configured ? 'signed-out' : 'off');
  const [user, setUser] = useState<CloudUser | null>(null);
  const [family, setFamily] = useState<FamilyInfo | null>(null);
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [busy, setBusy] = useState(false);

  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;
  const activeIdRef = useRef(activeProfileId);
  activeIdRef.current = activeProfileId;
  const engineRef = useRef<SyncEngine | null>(null);
  const familyUnsubRef = useRef<(() => void) | null>(null);
  const authUnsubRef = useRef<(() => void) | null>(null);
  const watchingRef = useRef<Promise<void> | null>(null);
  const userRef = useRef<CloudUser | null>(null);
  const familyRef = useRef<FamilyInfo | null>(null);
  familyRef.current = family;
  const activationRef = useRef(0);

  const report = useCallback(
    (err: unknown) => {
      const message = cloudErrorMessage(err);
      if (message) showToast(message, { type: 'error' });
    },
    [showToast]
  );

  const stopEngine = useCallback(() => {
    engineRef.current?.stop();
    engineRef.current = null;
    setSync(null);
  }, []);

  const stopSync = useCallback(() => {
    stopEngine();
    familyUnsubRef.current?.();
    familyUnsubRef.current = null;
  }, [stopEngine]);

  const startSync = useCallback(
    (familyId: string) => {
      engineRef.current?.stop();
      const engine = new SyncEngine(familyId, {
        getProfiles: () => profilesRef.current,
        applyProfiles: replaceProfiles,
        onRenamed: renamed => {
          const next = renamed[activeIdRef.current];
          if (next) setTimeout(() => switchProfile(next), 0);
        },
        onStatus: setSync,
      });
      engineRef.current = engine;
      void engine.start();
    },
    [replaceProfiles, switchProfile]
  );

  /** Signed in: check consent, find or create the family, start syncing. */
  const activate = useCallback(
    async (u: CloudUser): Promise<void> => {
      const token = ++activationRef.current;
      setPhase('loading');
      try {
        const record = await getUserRecord(u.uid);
        if (token !== activationRef.current) return;
        if (!record.consentVersion) {
          const pending = pendingConsentVersion();
          if (!pending) {
            setPhase('needs-consent');
            return;
          }
          await recordConsent(u.uid, pending);
        }
        const fam = await ensureFamily(u);
        if (token !== activationRef.current) return;
        setFamily(fam);
        familyUnsubRef.current?.();
        familyUnsubRef.current = await watchFamily(
          fam.id,
          next => setFamily(next),
          () => {
            // Removed from the family (or it was deleted): keep the data on this device and start a new family.
            if (token !== activationRef.current || !userRef.current) return;
            stopSync();
            setLinkedFamily(null);
            showToast('כבר אינך חלק מהמשפחה המשותפת. הנתונים נשארו במכשיר ויגובו בחשבון שלך.', { type: 'info' });
            void activate(userRef.current);
          }
        );
        if (token !== activationRef.current) return;
        setPhase('ready');
      } catch (err) {
        if (token !== activationRef.current) return;
        report(err);
        setPhase('ready');
      }
    },
    [report, showToast, stopSync]
  );

  /** Loads Firebase and follows the sign-in state (once). */
  const ensureWatching = useCallback((): Promise<void> => {
    if (!configured) return Promise.reject(new Error('cloud-not-configured'));
    if (!watchingRef.current) {
      watchingRef.current = (async () => {
        await completeRedirectSignIn().catch(report);
        authUnsubRef.current = await watchAuth(u => {
          userRef.current = u;
          setUser(u);
          if (u) {
            setRememberedUid(u.uid);
            void activate(u);
          } else {
            activationRef.current++;
            stopSync();
            setFamily(null);
            setRememberedUid(null);
            setPhase(current => (current === 'needs-email' ? current : 'signed-out'));
          }
        });
      })().catch(err => {
        watchingRef.current = null;
        throw err;
      });
    }
    return watchingRef.current;
  }, [activate, configured, report, stopSync]);

  // Start-up: only load Firebase if this device has an account or arrived from a sign-in email.
  useEffect(() => {
    if (!configured) return;
    const arrivedFromEmail = urlHasEmailLink();
    if (!getRememberedUid() && !arrivedFromEmail) return;
    setPhase('loading');
    (async () => {
      try {
        await ensureWatching();
        if (arrivedFromEmail && !emailLinkHandled) {
          emailLinkHandled = true;
          const result = await completeEmailSignIn();
          if (result === 'needs-email') setPhase('needs-email');
        }
      } catch (err) {
        report(err);
        setPhase(getRememberedUid() ? 'ready' : 'signed-out');
      }
    })();
    return () => {
      authUnsubRef.current?.();
      authUnsubRef.current = null;
      watchingRef.current = null;
      stopSync();
    };
    // Runs once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push local changes.
  useEffect(() => {
    engineRef.current?.notifyLocalChange();
  }, [profiles]);

  // Sync runs only while Premium covers this parent (own subscription or the family's).
  const familyId = family?.id ?? null;
  useEffect(() => {
    if (phase !== 'ready' || !familyId) return;
    if (cloudAllowed && !engineRef.current) startSync(familyId);
    if (!cloudAllowed && engineRef.current) stopEngine();
  }, [cloudAllowed, familyId, phase, startSync, stopEngine]);

  // The family record tells the app whether the family has Premium.
  const { setFamilyPremiumUntil: shareFamilyPremium, storePremium, expiresAt, linkStoreUser } = premium;
  useEffect(() => {
    shareFamilyPremium(family?.premiumUntil ?? null);
  }, [family?.premiumUntil, shareFamilyPremium]);

  // A subscriber extends Premium to the family, so a partner can sync without paying again.
  useEffect(() => {
    if (!storePremium || !family) return;
    const DAY = 24 * 60 * 60 * 1000;
    const until = Math.min(expiresAt ?? Date.now() + 35 * DAY, Date.now() + 400 * DAY);
    if (family.premiumUntil !== null && family.premiumUntil >= until - DAY) return;
    setFamilyPremiumUntil(family.id, until).catch(err => console.warn('Sharing Premium with the family failed', err));
  }, [expiresAt, family, storePremium]);

  // Attach the store subscription to the account, so it follows the parent to a new phone.
  const userUid = user?.uid ?? null;
  useEffect(() => {
    void linkStoreUser(userUid);
  }, [linkStoreUser, userUid]);

  const withBusy = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    try {
      return await fn();
    } catch (err) {
      report(err);
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [report]);

  const signIn = useCallback(
    async (method: SignInMethod) => {
      await withBusy(async () => {
        await ensureWatching();
        await signInWith(method, PRIVACY_POLICY_VERSION);
      });
    },
    [ensureWatching, withBusy]
  );

  const sendEmailLink = useCallback(
    async (email: string) => {
      const ok = await withBusy(async () => {
        await ensureWatching();
        await sendEmailSignInLink(email, PRIVACY_POLICY_VERSION);
        return true;
      });
      return ok === true;
    },
    [ensureWatching, withBusy]
  );

  const finishEmailLink = useCallback(
    async (email: string) => {
      await withBusy(async () => {
        await ensureWatching();
        const result = await completeEmailSignIn(email);
        if (result === 'signed-in') setPhase('loading');
      });
    },
    [ensureWatching, withBusy]
  );

  const giveConsent = useCallback(async () => {
    const u = userRef.current;
    if (!u) return;
    await withBusy(async () => {
      await recordConsent(u.uid, PRIVACY_POLICY_VERSION);
      await activate(u);
    });
  }, [activate, withBusy]);

  const forgetCloudOnDevice = useCallback(
    (wipeLocal: boolean) => {
      setLinkedFamily(null);
      setRememberedUid(null);
      clearPendingProfileDeletes();
      if (wipeLocal) replaceProfiles(() => []);
    },
    [replaceProfiles]
  );

  const signOut = useCallback(
    async ({ wipeLocal }: { wipeLocal: boolean }) => {
      await withBusy(async () => {
        activationRef.current++;
        stopSync();
        await signOutCloud();
        forgetCloudOnDevice(wipeLocal);
        showToast(wipeLocal ? 'התנתקת והנתונים נמחקו מהמכשיר.' : 'התנתקת. הנתונים נשארו במכשיר.', { type: 'info' });
      });
    },
    [forgetCloudOnDevice, showToast, stopSync, withBusy]
  );

  const createInvite = useCallback(async () => {
    const u = userRef.current;
    const fam = familyRef.current;
    if (!u || !fam) return null;
    return (await withBusy(() => apiCreateInvite(fam.id, u.uid))) ?? null;
  }, [withBusy]);

  const joinFamily = useCallback(
    async (code: string) => {
      const u = userRef.current;
      if (!u) return false;
      const previous = familyRef.current;
      const ok = await withBusy(async () => {
        const familyId = await apiJoinFamily(code, u);
        if (previous && previous.id === familyId) return true;
        activationRef.current++;
        stopSync();
        // A family of one is just this parent's own backup; its data is merged into the new family below.
        if (previous && previous.ownerUid === u.uid && previous.members.length === 1) {
          await deleteFamilyData(previous.id, u.uid).catch(err => console.warn('Old family cleanup failed', err));
        }
        setLinkedFamily(null);
        await activate(u);
        return true;
      });
      if (ok) showToast('הצטרפתם למשפחה! הטעימות של כולם מסונכרנות עכשיו.', { type: 'success' });
      else if (previous && !engineRef.current && cloudAllowed) startSync(previous.id);
      return ok === true;
    },
    [activate, cloudAllowed, showToast, startSync, stopSync, withBusy]
  );

  const removeMember = useCallback(
    async (uid: string) => {
      const fam = familyRef.current;
      if (!fam) return;
      await withBusy(() => removeFamilyMember(fam.id, uid));
    },
    [withBusy]
  );

  const leaveFamily = useCallback(async () => {
    const u = userRef.current;
    const fam = familyRef.current;
    if (!u || !fam) return;
    await withBusy(async () => {
      activationRef.current++;
      stopSync();
      await removeFamilyMember(fam.id, u.uid);
      setLinkedFamily(null);
      await activate(u);
      showToast('יצאת מהמשפחה המשותפת. הנתונים במכשיר נשמרו בחשבון שלך.', { type: 'info' });
    });
  }, [activate, showToast, stopSync, withBusy]);

  const deleteAccount = useCallback(
    async ({ wipeLocal }: { wipeLocal: boolean }) => {
      const u = userRef.current;
      if (!u) return false;
      const ok = await withBusy(async () => {
        await confirmIdentityForDeletion(u);
        activationRef.current++;
        stopSync();
        await deleteCloudAccount(u, familyRef.current);
        forgetCloudOnDevice(wipeLocal);
        return true;
      });
      if (ok) showToast('החשבון והנתונים בענן נמחקו.', { type: 'success' });
      return ok === true;
    },
    [forgetCloudOnDevice, showToast, stopSync, withBusy]
  );

  const syncNow = useCallback(() => engineRef.current?.syncNow(), []);

  const retry = useCallback(() => {
    if (userRef.current) void activate(userRef.current);
    else void ensureWatching().catch(report);
  }, [activate, ensureWatching, report]);

  const value = useMemo<CloudContextValue>(
    () => ({
      configured,
      appleEnabled: isAppleSignInEnabled(),
      cloudAllowed,
      phase,
      user,
      family,
      sync,
      busy,
      signIn,
      sendEmailLink,
      finishEmailLink,
      giveConsent,
      signOut,
      createInvite,
      joinFamily,
      removeMember,
      leaveFamily,
      deleteAccount,
      syncNow,
      retry,
    }),
    [
      configured,
      cloudAllowed,
      phase,
      user,
      family,
      sync,
      busy,
      signIn,
      sendEmailLink,
      finishEmailLink,
      giveConsent,
      signOut,
      createInvite,
      joinFamily,
      removeMember,
      leaveFamily,
      deleteAccount,
      syncNow,
      retry,
    ]
  );

  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>;
};

export const useCloud = (): CloudContextValue => {
  const ctx = useContext(CloudContext);
  if (!ctx) throw new Error('useCloud must be used within a CloudProvider');
  return ctx;
};
