/**
 * Persistent storage for profiles.
 *
 * Profiles (including base64 photos) used to live in localStorage, which is
 * capped at about 5 MB and is cleared by Safari after 7 days without a visit.
 * They now live in IndexedDB, which has a much larger quota. localStorage is
 * kept only as a fallback when IndexedDB is unavailable (some private modes).
 */

export const LEGACY_PROFILES_KEY = 'babyFirstTastesProfiles';

const DB_NAME = 'teimali';
const DB_VERSION = 1;
const STORE = 'kv';
const PROFILES_KEY = 'profiles';

let dbPromise: Promise<IDBDatabase> | null = null;

const openDb = (): Promise<IDBDatabase> => {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
    request.onblocked = () => reject(new Error('IndexedDB open blocked'));
  }).catch((err) => {
    dbPromise = null; // allow a later retry
    throw err;
  });
  return dbPromise;
};

const idbGet = async (key: string): Promise<unknown> => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};

const idbSet = async (key: string, value: unknown): Promise<void> => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write aborted'));
  });
};

/** Profiles saved in IndexedDB, or `undefined` if nothing has been saved there yet. */
export const loadStoredProfiles = async (): Promise<unknown[] | undefined> => {
  const value = await idbGet(PROFILES_KEY);
  return Array.isArray(value) ? value : undefined;
};

export type SaveResult = 'indexeddb' | 'localstorage';

/**
 * Saves profiles to IndexedDB. Once that succeeds the old localStorage copy is
 * removed to free its quota. Falls back to localStorage if IndexedDB fails;
 * throws only if both fail.
 */
export const saveProfiles = async (profiles: unknown[]): Promise<SaveResult> => {
  try {
    await idbSet(PROFILES_KEY, profiles);
    try {
      localStorage.removeItem(LEGACY_PROFILES_KEY);
    } catch {
      // Nothing to clean up
    }
    return 'indexeddb';
  } catch {
    localStorage.setItem(LEGACY_PROFILES_KEY, JSON.stringify(profiles));
    return 'localstorage';
  }
};

/** Asks the browser not to evict this site's storage under pressure. Best effort. */
export const requestPersistentStorage = async (): Promise<boolean> => {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted?.()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
};
