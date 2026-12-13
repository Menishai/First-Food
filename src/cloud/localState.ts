/**
 * Small pieces of cloud-sync state kept in localStorage. Kept apart from the
 * Firebase code so the app can read them without loading the Firebase SDK.
 */

/** Firebase uid of the signed-in parent; tells the app to load cloud sync on start-up. */
const SIGNED_IN_KEY = 'teimaliCloudUser';
/** Family this device has already linked its data to (first-link merge done). */
const LINKED_FAMILY_KEY = 'teimaliLinkedFamily';
/** Profiles deleted on this device that still need a tombstone in the cloud. */
const PENDING_DELETES_KEY = 'teimaliPendingProfileDeletes';
/** Email typed when asking for a sign-in link, needed to finish email-link sign-in. */
export const EMAIL_FOR_SIGN_IN_KEY = 'teimaliEmailForSignIn';
/** Privacy-policy version the parent agreed to before an email link was sent. */
export const PENDING_CONSENT_KEY = 'teimaliPendingConsent';
/** Ask the settings screen to open the account tab (after email-link sign-in). */
export const OPEN_ACCOUNT_TAB_KEY = 'teimaliOpenAccountTab';

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null): void => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage unavailable (private mode); cloud sync then restarts its checks next time.
  }
};

export const getRememberedUid = (): string | null => read(SIGNED_IN_KEY);
export const setRememberedUid = (uid: string | null): void => write(SIGNED_IN_KEY, uid);

export const getLinkedFamily = (): string | null => read(LINKED_FAMILY_KEY);
export const setLinkedFamily = (familyId: string | null): void => write(LINKED_FAMILY_KEY, familyId);
export const isCloudLinked = (): boolean => Boolean(getLinkedFamily());

export const getPendingProfileDeletes = (): Record<string, number> => {
  try {
    const parsed = JSON.parse(read(PENDING_DELETES_KEY) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [id, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && Number.isFinite(ts)) out[id.slice(0, 120)] = ts;
    }
    return out;
  } catch {
    return {};
  }
};

export const addPendingProfileDelete = (id: string, at = Date.now()): void => {
  const current = getPendingProfileDeletes();
  current[id] = at;
  write(PENDING_DELETES_KEY, JSON.stringify(current));
};

export const clearPendingProfileDeletes = (ids?: string[]): void => {
  if (!ids) {
    write(PENDING_DELETES_KEY, null);
    return;
  }
  const current = getPendingProfileDeletes();
  for (const id of ids) delete current[id];
  write(PENDING_DELETES_KEY, Object.keys(current).length ? JSON.stringify(current) : null);
};

export const readFlag = (key: string): string | null => read(key);
export const writeFlag = (key: string, value: string | null): void => write(key, value);
