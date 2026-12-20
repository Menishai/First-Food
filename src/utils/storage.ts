/**
 * Persistent storage for profiles and attempt photos.
 *
 * DB v2 architecture:
 * - `kv` store holds lean profiles (attempt `photo` strings stripped out so routine
 *   UI edits never rewrite megabytes of image data).
 * - `photos` store holds attempt photos keyed by `attemptId`.
 * - Migrations (v1 -> v2) and saves happen inside ONE atomic `readwrite` transaction
 *   over both stores, with automatic garbage collection of orphaned photos whenever
 *   an attempt or profile is deleted.
 * - Falls back gracefully to `localStorage` when IndexedDB is unavailable.
 */

export const LEGACY_PROFILES_KEY = 'babyFirstTastesProfiles';

const DB_NAME = 'teimali';
const DB_VERSION = 2;
const STORE = 'kv';
const PHOTOS_STORE = 'photos';
const PROFILES_KEY = 'profiles';

let dbPromise: Promise<IDBDatabase> | null = null;
let openDbInstance: IDBDatabase | null = null;
/** Session cache of already-persisted photos so unchanged blobs are skipped when writing. */
const writtenPhotosCache = new Map<string, string>();

/** Quick capability check used to choose photo compression tier (800px in IDB vs 320px in localStorage). */
export const isIndexedDbAvailable = (): boolean => typeof indexedDB !== 'undefined';

/** Closes and resets the cached DB handle (useful for unit tests that recreate fake-indexeddb). */
export const resetStorageForTests = (): void => {
  if (openDbInstance) {
    try {
      openDbInstance.close();
    } catch {
      // Ignore close errors
    }
    openDbInstance = null;
  }
  dbPromise = null;
  writtenPhotosCache.clear();
};

const openDb = (): Promise<IDBDatabase> => {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(PHOTOS_STORE)) db.createObjectStore(PHOTOS_STORE);
    };
    request.onsuccess = () => {
      openDbInstance = request.result;
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
    request.onblocked = () => reject(new Error('IndexedDB open blocked'));
  }).catch((err) => {
    dbPromise = null; // allow a later retry
    throw err;
  });
  return dbPromise;
};

interface ExtractedProfiles {
  leanProfiles: unknown[];
  photos: Map<string, string>;
  hadInlinePhotos: boolean;
}

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** Separates `attempt.photo` strings from profiles into a `Map<attemptId, dataUrl>`. */
const extractAttemptPhotos = (profiles: unknown[]): ExtractedProfiles => {
  const photos = new Map<string, string>();
  let hadInlinePhotos = false;

  const leanProfiles = profiles.map(rawProfile => {
    if (!isObj(rawProfile) || !Array.isArray(rawProfile.foods)) return rawProfile;
    const leanFoods = rawProfile.foods.map(rawFood => {
      if (!isObj(rawFood) || !Array.isArray(rawFood.attempts)) return rawFood;
      const leanAttempts = rawFood.attempts.map(rawAttempt => {
        if (!isObj(rawAttempt)) return rawAttempt;
        const id = typeof rawAttempt.id === 'string' ? rawAttempt.id : '';
        const photo = typeof rawAttempt.photo === 'string' ? rawAttempt.photo : '';
        if (id && photo) {
          photos.set(id, photo);
          hadInlinePhotos = true;
          const { photo: _removed, ...rest } = rawAttempt;
          return rest;
        }
        return rawAttempt;
      });
      return { ...rawFood, attempts: leanAttempts };
    });
    return { ...rawProfile, foods: leanFoods };
  });

  return { leanProfiles, photos, hadInlinePhotos };
};

/** Reattaches photos from a `Map<attemptId, dataUrl>` onto loaded profiles. */
const attachAttemptPhotos = (profiles: unknown[], photoMap: ReadonlyMap<string, string>): unknown[] => {
  if (photoMap.size === 0) return profiles;
  return profiles.map(rawProfile => {
    if (!isObj(rawProfile) || !Array.isArray(rawProfile.foods)) return rawProfile;
    const foods = rawProfile.foods.map(rawFood => {
      if (!isObj(rawFood) || !Array.isArray(rawFood.attempts)) return rawFood;
      const attempts = rawFood.attempts.map(rawAttempt => {
        if (!isObj(rawAttempt)) return rawAttempt;
        const id = typeof rawAttempt.id === 'string' ? rawAttempt.id : '';
        const existingPhoto = typeof rawAttempt.photo === 'string' ? rawAttempt.photo : undefined;
        const storedPhoto = id ? photoMap.get(id) : undefined;
        if (!existingPhoto && storedPhoto) {
          return { ...rawAttempt, photo: storedPhoto };
        }
        return rawAttempt;
      });
      return { ...rawFood, attempts };
    });
    return { ...rawProfile, foods };
  });
};

/** Atomically writes lean profiles + desired photos and deletes orphaned photos in ONE IDB transaction. */
const atomicSaveToIdb = async (profiles: unknown[]): Promise<void> => {
  const db = await openDb();
  const { leanProfiles, photos } = extractAttemptPhotos(profiles);

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE, PHOTOS_STORE], 'readwrite');
    const kvStore = tx.objectStore(STORE);
    const photoStore = tx.objectStore(PHOTOS_STORE);

    const keysReq = photoStore.getAllKeys();
    keysReq.onsuccess = () => {
      const existingKeys = new Set(keysReq.result.map(k => String(k)));

      // Garbage-collect photos whose attempts or profiles were deleted.
      for (const existingKey of existingKeys) {
        if (!photos.has(existingKey)) {
          photoStore.delete(existingKey);
          writtenPhotosCache.delete(existingKey);
        }
      }

      // Write only new or modified photos.
      for (const [id, dataUrl] of photos) {
        if (!existingKeys.has(id) || writtenPhotosCache.get(id) !== dataUrl) {
          photoStore.put(dataUrl, id);
          writtenPhotosCache.set(id, dataUrl);
        }
      }

      kvStore.put(leanProfiles, PROFILES_KEY);
    };
    keysReq.onerror = () => reject(keysReq.error ?? new Error('Failed to read photo keys'));

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
};

/** Reads all persisted attempt photos from the dedicated `photos` store. */
export const loadPhotoMap = async (): Promise<Map<string, string>> => {
  const map = new Map<string, string>();
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(PHOTOS_STORE, 'readonly');
      const photoStore = tx.objectStore(PHOTOS_STORE);
      const cursorReq = photoStore.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) return;
        if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
          map.set(cursor.key, cursor.value);
          writtenPhotosCache.set(cursor.key, cursor.value);
        }
        cursor.continue();
      };
      cursorReq.onerror = () => reject(cursorReq.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB unavailable — return empty map gracefully
  }
  return map;
};

/**
 * Loads profiles from IndexedDB and reattaches attempt photos from the `photos` store.
 * If legacy v1 inline photos are still present in `kv`, migrates them atomically in
 * a single transaction into the `photos` store.
 */
export const loadStoredProfiles = async (): Promise<unknown[] | undefined> => {
  const db = await openDb();
  const { rawProfiles, photoMap } = await new Promise<{
    rawProfiles: unknown;
    photoMap: Map<string, string>;
  }>((resolve, reject) => {
    const tx = db.transaction([STORE, PHOTOS_STORE], 'readonly');
    const kvReq = tx.objectStore(STORE).get(PROFILES_KEY);
    const photoMap = new Map<string, string>();
    const cursorReq = tx.objectStore(PHOTOS_STORE).openCursor();

    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result;
      if (!cursor) return;
      if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
        photoMap.set(cursor.key, cursor.value);
        writtenPhotosCache.set(cursor.key, cursor.value);
      }
      cursor.continue();
    };

    tx.oncomplete = () => resolve({ rawProfiles: kvReq.result, photoMap });
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB load failed'));
  });

  if (!Array.isArray(rawProfiles)) return undefined;

  const hydrated = attachAttemptPhotos(rawProfiles, photoMap);

  // One-time atomic v1 -> v2 migration if any inline photos were still stored inside `kv`.
  const { hadInlinePhotos } = extractAttemptPhotos(rawProfiles);
  if (hadInlinePhotos) {
    try {
      await atomicSaveToIdb(hydrated);
    } catch (err) {
      console.warn('v1->v2 photo migration deferred:', err);
    }
  }

  return hydrated;
};

export type SaveResult = 'indexeddb' | 'localstorage' | 'localstorage-lean';

/**
 * Saves profiles to IndexedDB (with photos isolated in the `photos` store).
 * Once that succeeds, removes the old localStorage copy to free its quota.
 * Falls back to localStorage if IndexedDB is unavailable (dropping inline photos
 * only if full localStorage save exceeds quota).
 */
export const saveProfiles = async (profiles: unknown[]): Promise<SaveResult> => {
  try {
    await atomicSaveToIdb(profiles);
    try {
      localStorage.removeItem(LEGACY_PROFILES_KEY);
    } catch {
      // Nothing to clean up
    }
    return 'indexeddb';
  } catch {
    try {
      localStorage.setItem(LEGACY_PROFILES_KEY, JSON.stringify(profiles));
      return 'localstorage';
    } catch {
      // Last-resort fallback without inline photos so text logs are never lost.
      const { leanProfiles } = extractAttemptPhotos(profiles);
      localStorage.setItem(LEGACY_PROFILES_KEY, JSON.stringify(leanProfiles));
      return 'localstorage-lean';
    }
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
