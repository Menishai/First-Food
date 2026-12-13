/**
 * Accounts and families on Firebase. Everything here runs only after the parent
 * chooses to sign in.
 *
 * Firestore layout (enforced by firestore.rules):
 *   users/{uid}                      → { familyId, consentVersion, consentAt }
 *   families/{familyId}              → { ownerUid, memberUids, members: { uid: { name, email, joinedAt } } }
 *   families/{familyId}/profiles/{id} → one baby profile (see model.ts)
 *   invites/{code}                   → { familyId, createdBy, createdAt, expiresAt }
 */
import type { User } from 'firebase/auth';
import type { DocumentSnapshot } from 'firebase/firestore';
import { getFirebase } from './firebase';
import { EMAIL_FOR_SIGN_IN_KEY, OPEN_ACCOUNT_TAB_KEY, PENDING_CONSENT_KEY, readFlag, writeFlag } from './localState';

export interface CloudUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  providerIds: string[];
  lastSignInAt: number | null;
}

export interface FamilyMember {
  uid: string;
  name: string;
  email?: string;
  isOwner: boolean;
}

export interface FamilyInfo {
  id: string;
  ownerUid: string;
  members: FamilyMember[];
  /** A member's Premium covers the family until this time (ms since epoch). */
  premiumUntil: number | null;
}

export type SignInMethod = 'google' | 'apple';

export const MAX_FAMILY_MEMBERS = 6;
const INVITE_TTL_MS = 48 * 60 * 60 * 1000;
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_LENGTH = 8;
const REDIRECT_PENDING_KEY = 'teimaliRedirectPending';
/** Firebase asks for a fresh sign-in before deleting an account; we check a little earlier. */
const RECENT_LOGIN_MS = 4 * 60 * 1000;

export class CloudError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

const errorCode = (err: unknown): string =>
  err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';

/** Hebrew message for a cloud error, or null when nothing should be shown (e.g. the parent closed the popup). */
export const cloudErrorMessage = (err: unknown): string | null => {
  const code = errorCode(err);
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return null;
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'אין חיבור לשרת כרגע. בדקו את החיבור לאינטרנט ונסו שוב.';
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'כתובת המייל לא תקינה.';
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'הקישור פג תוקף או שכבר השתמשו בו. בקשו קישור חדש.';
    case 'auth/too-many-requests':
    case 'auth/quota-exceeded':
      return 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.';
    case 'auth/account-exists-with-different-credential':
      return 'כבר קיים חשבון עם המייל הזה בשיטת כניסה אחרת. היכנסו בשיטה שבה נרשמתם בפעם הראשונה.';
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
      return 'שיטת הכניסה הזו עדיין לא הופעלה בהגדרות החשבון של האפליקציה.';
    case 'auth/requires-recent-login':
    case 'needs-fresh-sign-in':
      return 'מטעמי אבטחה צריך להיכנס שוב לפני הפעולה הזו. התנתקו, היכנסו מחדש ונסו שוב.';
    case 'permission-denied':
      return 'אין הרשאה לפעולה הזו.';
    case 'invite-invalid':
      return 'הקוד לא נמצא. בדקו שהקלדתם אותו נכון.';
    case 'invite-expired':
      return 'תוקף הקוד פג. בקשו מבן/בת הזוג קוד חדש.';
    case 'invite-join-failed':
      return 'לא הצלחנו להצטרף. ייתכן שהקוד פג תוקף או שהמשפחה מלאה (עד 6 בני משפחה).';
    case 'profile-too-large':
      return 'הפרופיל גדול מדי לגיבוי בענן. פנו אלינו ונעזור.';
    default:
      return 'משהו השתבש. נסו שוב.';
  }
};

const toCloudUser = (u: User): CloudUser => ({
  uid: u.uid,
  email: u.email,
  displayName: u.displayName,
  providerIds: u.providerData.map(p => p.providerId),
  lastSignInAt: u.metadata.lastSignInTime ? Date.parse(u.metadata.lastSignInTime) : null,
});

// ---------------------------------------------------------------------------
// Sign-in

export const watchAuth = async (onChange: (user: CloudUser | null) => void): Promise<() => void> => {
  const { auth, authMod } = await getFirebase();
  return authMod.onAuthStateChanged(auth, u => onChange(u ? toCloudUser(u) : null));
};

const providerFor = async (method: SignInMethod) => {
  const { authMod } = await getFirebase();
  if (method === 'google') {
    const provider = new authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return provider;
  }
  const provider = new authMod.OAuthProvider('apple.com');
  provider.addScope('email');
  provider.addScope('name');
  provider.setCustomParameters({ locale: 'he_IL' });
  return provider;
};

/** Popup sign-in; falls back to a full-page redirect where popups are blocked. */
export const signInWith = async (method: SignInMethod, consentVersion: string): Promise<void> => {
  const { auth, authMod } = await getFirebase();
  writeFlag(PENDING_CONSENT_KEY, consentVersion);
  const provider = await providerFor(method);
  try {
    await authMod.signInWithPopup(auth, provider);
  } catch (err) {
    const code = errorCode(err);
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      writeFlag(REDIRECT_PENDING_KEY, '1');
      await authMod.signInWithRedirect(auth, provider);
      return;
    }
    throw err;
  }
};

/** Finishes a redirect sign-in started on a previous page load, if any. */
export const completeRedirectSignIn = async (): Promise<void> => {
  if (!readFlag(REDIRECT_PENDING_KEY)) return;
  writeFlag(REDIRECT_PENDING_KEY, null);
  const { auth, authMod } = await getFirebase();
  await authMod.getRedirectResult(auth);
};

/** True when the page was opened from a sign-in email. Cheap: does not load Firebase. */
export const urlHasEmailLink = (): boolean => {
  if (typeof window === 'undefined') return false;
  const search = window.location.search;
  return search.includes('oobCode') && search.includes('signIn');
};

/**
 * Called before the app renders: a sign-in email opens the app at the root URL,
 * so point it at the settings screen and ask for the account tab.
 */
export const prepareEmailLinkLanding = (): void => {
  if (!urlHasEmailLink()) return;
  const { pathname, search } = window.location;
  window.history.replaceState(null, '', `${pathname}${search}#/settings`);
  writeFlag(OPEN_ACCOUNT_TAB_KEY, '1');
};

export const sendEmailSignInLink = async (email: string, consentVersion: string): Promise<void> => {
  const { auth, authMod } = await getFirebase();
  const trimmed = email.trim();
  await authMod.sendSignInLinkToEmail(auth, trimmed, {
    url: `${window.location.origin}/`,
    handleCodeInApp: true,
  });
  writeFlag(EMAIL_FOR_SIGN_IN_KEY, trimmed);
  writeFlag(PENDING_CONSENT_KEY, consentVersion);
};

export type EmailLinkResult = 'no-link' | 'needs-email' | 'signed-in';

/** Completes email-link sign-in. Needs the email again if the link was opened on another device. */
export const completeEmailSignIn = async (emailInput?: string): Promise<EmailLinkResult> => {
  const { auth, authMod } = await getFirebase();
  const href = window.location.href;
  if (!authMod.isSignInWithEmailLink(auth, href)) return 'no-link';
  const email = (emailInput ?? readFlag(EMAIL_FOR_SIGN_IN_KEY) ?? '').trim();
  if (!email) return 'needs-email';
  await authMod.signInWithEmailLink(auth, email, href);
  writeFlag(EMAIL_FOR_SIGN_IN_KEY, null);
  // Remove the one-time code from the address bar and history.
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.hash || '#/settings'}`);
  return 'signed-in';
};

export const signOutCloud = async (): Promise<void> => {
  const { auth, authMod } = await getFirebase();
  await authMod.signOut(auth);
};

// ---------------------------------------------------------------------------
// Consent and family

export interface UserRecord {
  familyId?: string;
  consentVersion?: string;
}

export const getUserRecord = async (uid: string): Promise<UserRecord> => {
  const { db, fsMod } = await getFirebase();
  const snap = await fsMod.getDoc(fsMod.doc(db, 'users', uid));
  const data = snap.data() as Record<string, unknown> | undefined;
  return {
    familyId: typeof data?.familyId === 'string' ? data.familyId : undefined,
    consentVersion: typeof data?.consentVersion === 'string' ? data.consentVersion : undefined,
  };
};

export const recordConsent = async (uid: string, version: string): Promise<void> => {
  const { db, fsMod } = await getFirebase();
  await fsMod.setDoc(
    fsMod.doc(db, 'users', uid),
    { consentVersion: version, consentAt: fsMod.serverTimestamp() },
    { merge: true }
  );
  writeFlag(PENDING_CONSENT_KEY, null);
};

/** Consent given in this browser just before signing in (checkbox), if any. */
export const pendingConsentVersion = (): string | null => readFlag(PENDING_CONSENT_KEY);

const memberEntry = async (user: CloudUser) => {
  const { fsMod } = await getFirebase();
  return {
    name: (user.displayName || user.email?.split('@')[0] || 'הורה').slice(0, 60),
    email: user.email ?? null,
    joinedAt: fsMod.serverTimestamp(),
  };
};

const parseFamily = (snap: DocumentSnapshot): FamilyInfo | null => {
  const data = snap.data() as Record<string, unknown> | undefined;
  if (!data || typeof data.ownerUid !== 'string' || !Array.isArray(data.memberUids)) return null;
  const members = (data.members ?? {}) as Record<string, { name?: string; email?: string | null }>;
  return {
    id: snap.id,
    ownerUid: data.ownerUid,
    premiumUntil: typeof data.premiumUntil === 'number' && Number.isFinite(data.premiumUntil) ? data.premiumUntil : null,
    members: (data.memberUids as string[]).map(uid => ({
      uid,
      name: members[uid]?.name || 'הורה',
      ...(members[uid]?.email ? { email: members[uid]?.email as string } : {}),
      isOwner: uid === data.ownerUid,
    })),
  };
};

/** The parent's family; creates one (with the parent as owner) on first use or after leaving a family. */
export const ensureFamily = async (user: CloudUser): Promise<FamilyInfo> => {
  const { db, fsMod } = await getFirebase();
  const record = await getUserRecord(user.uid);
  if (record.familyId) {
    try {
      const snap = await fsMod.getDoc(fsMod.doc(db, 'families', record.familyId));
      const family = parseFamily(snap);
      if (family && family.members.some(m => m.uid === user.uid)) return family;
    } catch (err) {
      if (errorCode(err) !== 'permission-denied') throw err;
      // Removed from that family: start a new one below.
    }
  }
  const familyRef = fsMod.doc(fsMod.collection(db, 'families'));
  const batch = fsMod.writeBatch(db);
  batch.set(familyRef, {
    ownerUid: user.uid,
    memberUids: [user.uid],
    members: { [user.uid]: await memberEntry(user) },
    createdAt: fsMod.serverTimestamp(),
  });
  batch.set(fsMod.doc(db, 'users', user.uid), { familyId: familyRef.id }, { merge: true });
  await batch.commit();
  return {
    id: familyRef.id,
    ownerUid: user.uid,
    premiumUntil: null,
    members: [{ uid: user.uid, name: (await memberEntry(user)).name, isOwner: true }],
  };
};

/** Live family membership. `onLost` fires if the family is deleted or this parent is removed. */
export const watchFamily = async (
  familyId: string,
  onChange: (family: FamilyInfo) => void,
  onLost: () => void
): Promise<() => void> => {
  const { db, fsMod } = await getFirebase();
  return fsMod.onSnapshot(
    fsMod.doc(db, 'families', familyId),
    snap => {
      const family = snap.exists() ? parseFamily(snap) : null;
      if (family) onChange(family);
      else onLost();
    },
    err => {
      if (errorCode(err) === 'permission-denied') onLost();
    }
  );
};

const randomInviteCode = (): string => {
  const bytes = new Uint8Array(INVITE_LENGTH);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => INVITE_ALPHABET[b % INVITE_ALPHABET.length]).join('');
};

/** Shown as ABCD-EFGH; typed back in any case, with or without the dash. */
export const formatInviteCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;
export const normaliseInviteCode = (input: string) =>
  input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, INVITE_LENGTH);

export const createInvite = async (familyId: string, uid: string): Promise<{ code: string; expiresAt: number }> => {
  const { db, fsMod } = await getFirebase();
  const code = randomInviteCode();
  const expiresAt = Date.now() + INVITE_TTL_MS;
  await fsMod.setDoc(fsMod.doc(db, 'invites', code), {
    familyId,
    createdBy: uid,
    createdAt: fsMod.serverTimestamp(),
    expiresAt: fsMod.Timestamp.fromMillis(expiresAt),
  });
  return { code, expiresAt };
};

/** Joins the family behind an invite code. Returns the family id. */
export const joinFamily = async (codeInput: string, user: CloudUser): Promise<string> => {
  const { db, fsMod } = await getFirebase();
  const code = normaliseInviteCode(codeInput);
  if (code.length !== INVITE_LENGTH) throw new CloudError('invite-invalid');
  const invite = await fsMod.getDoc(fsMod.doc(db, 'invites', code));
  const data = invite.data() as { familyId?: string; expiresAt?: { toMillis(): number } } | undefined;
  if (!invite.exists() || !data?.familyId) throw new CloudError('invite-invalid');
  if (!data.expiresAt || data.expiresAt.toMillis() < Date.now()) throw new CloudError('invite-expired');

  const familyRef = fsMod.doc(db, 'families', data.familyId);
  let alreadyMember = false;
  try {
    const snap = await fsMod.getDoc(familyRef);
    alreadyMember = Boolean(parseFamily(snap)?.members.some(m => m.uid === user.uid));
  } catch {
    // Not a member yet, so the family cannot be read: expected.
  }
  if (!alreadyMember) {
    try {
      await fsMod.updateDoc(familyRef, {
        memberUids: fsMod.arrayUnion(user.uid),
        [`members.${user.uid}`]: await memberEntry(user),
        joinInvite: code,
      });
    } catch (err) {
      if (errorCode(err) === 'permission-denied') throw new CloudError('invite-join-failed');
      throw err;
    }
  }
  await fsMod.setDoc(fsMod.doc(db, 'users', user.uid), { familyId: data.familyId }, { merge: true });
  return data.familyId;
};

/** A subscribed member extends Premium to the whole family (partners join free). */
export const setFamilyPremiumUntil = async (familyId: string, until: number): Promise<void> => {
  const { db, fsMod } = await getFirebase();
  await fsMod.updateDoc(fsMod.doc(db, 'families', familyId), { premiumUntil: Math.round(until) });
};

/** Owner removes another parent, or a parent removes themself (leaving). */
export const removeFamilyMember = async (familyId: string, memberUid: string): Promise<void> => {
  const { db, fsMod } = await getFirebase();
  await fsMod.updateDoc(fsMod.doc(db, 'families', familyId), {
    memberUids: fsMod.arrayRemove(memberUid),
    [`members.${memberUid}`]: fsMod.deleteField(),
  });
};

/** Deletes every baby profile, the parent's invites and the family itself. */
export const deleteFamilyData = async (familyId: string, uid: string): Promise<void> => {
  const { db, fsMod } = await getFirebase();
  const profiles = await fsMod.getDocs(fsMod.collection(db, 'families', familyId, 'profiles'));
  const invites = await fsMod.getDocs(fsMod.query(fsMod.collection(db, 'invites'), fsMod.where('createdBy', '==', uid)));
  const refs = [...profiles.docs.map(d => d.ref), ...invites.docs.map(d => d.ref)];
  for (let i = 0; i < refs.length; i += 400) {
    const batch = fsMod.writeBatch(db);
    for (const ref of refs.slice(i, i + 400)) batch.delete(ref);
    await batch.commit();
  }
  await fsMod.deleteDoc(fsMod.doc(db, 'families', familyId));
};

// ---------------------------------------------------------------------------
// Account deletion

const isRecentLogin = (user: CloudUser) => user.lastSignInAt !== null && Date.now() - user.lastSignInAt < RECENT_LOGIN_MS;

/**
 * Makes sure the parent signed in within the last few minutes (Firebase requires
 * it to delete an account). Google and Apple re-confirm in a popup; email users
 * must sign in again.
 */
export const confirmIdentityForDeletion = async (user: CloudUser): Promise<void> => {
  if (isRecentLogin(user)) return;
  const { auth, authMod } = await getFirebase();
  const current = auth.currentUser;
  if (!current) throw new CloudError('needs-fresh-sign-in');
  const method: SignInMethod | null = user.providerIds.includes('google.com')
    ? 'google'
    : user.providerIds.includes('apple.com')
      ? 'apple'
      : null;
  if (!method) throw new CloudError('needs-fresh-sign-in');
  await authMod.reauthenticateWithPopup(current, await providerFor(method));
};

/**
 * Deletes the parent's account. Shared family data stays with the other
 * parents (ownership passes to one of them); a family of one is deleted.
 */
export const deleteCloudAccount = async (user: CloudUser, family: FamilyInfo | null): Promise<void> => {
  const { auth, authMod, db, fsMod } = await getFirebase();
  if (family) {
    const others = family.members.filter(m => m.uid !== user.uid);
    if (others.length === 0) {
      await deleteFamilyData(family.id, user.uid);
    } else if (family.ownerUid === user.uid) {
      await fsMod.updateDoc(fsMod.doc(db, 'families', family.id), {
        ownerUid: others[0].uid,
        memberUids: fsMod.arrayRemove(user.uid),
        [`members.${user.uid}`]: fsMod.deleteField(),
      });
    } else {
      await removeFamilyMember(family.id, user.uid);
    }
  }
  await fsMod.deleteDoc(fsMod.doc(db, 'users', user.uid));
  const current = auth.currentUser;
  if (current) await authMod.deleteUser(current);
};
