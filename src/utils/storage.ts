/**
 * Persistent storage for profiles and attempt photos.
 *
 * DB v2 architecture:
 * - `kv` store holds lean profiles (attempt `photo` strings stripped out so routine
 *   UI edits never rewrite megabytes of image data).
 * - `photos` store holds attempt photos keyed by `attemptId`.
 * - Migrations (v1 -> v2) and saves happen inside ONE atomic `readwrite` transaction
 *   over both stores.
 *
 * Safety invariants (preventing cross-tab upgrade data loss):
 * 1. `loadStoredProfilesDetailed()` strictly separates `'empty'` (fresh DB) from
 *    `'blocked'` (another tab holds an older DB version open), `'unavailable'`
 *    (IndexedDB missing/disabled), and `'error'` (unexpected open/read failure).
 * 2. When an upgrade is blocked (`onblocked`), we DO NOT fail into an empty default
 *    profile — we notify the UI and wait for the other tab to close so the upgrade
 *    completes cleanly with zero data loss.
 * 3. Every opened DB attaches `onversionchange` -> closes cleanly and notifies UI
 *    so future upgrades (v3+) are never blocked by this version.
 * 4. Once IndexedDB load fails, blocks, or hits `versionchange`, writes to IndexedDB
 *    are hard-refused in this layer (defense-in-depth).
 * 5. Photo GC ONLY deletes keys that were previously confirmed present in this
 *    session (`knownPhotoIds`) and are now absent — an unhydrated/empty profile can
 *    never wipe pre-existing photos.
 */

export const LEGACY_PROFILES_KEY = 'babyFirstTastesProfiles';

const DB_NAME = 'teimali';
const DB_VERSION = 2;
const STORE = 'kv';
const PHOTOS_STORE = 'photos';
const PROFILES_KEY = 'profiles';

export type LoadProfilesStatus = 'ok' | 'empty' | 'unavailable' | 'error';

export interface LoadProfilesResult {
  status: LoadProfilesStatus;
  profiles?: unknown[];
  error?: unknown;
}

export interface LoadProfilesOptions {
  /** Fired if opening/upgrading IndexedDB is blocked by another open tab. */
  onBlocked?: () => void;
  /** Fired if another tab upgrades the DB while this tab is open. */
  onVersionChange?: () => void;
}

type IdbLifecycleState = 'idle' | 'opening' | 'ready' | 'blocked' | 'unavailable' | 'error' | 'versionchange';

let dbPromise: Promise<IDBDatabase> | null = null;
let openDbInstance: IDBDatabase | null = null;
let idbState: IdbLifecycleState = 'idle';

/** Session cache of already-persisted photos so unchanged blobs are skipped when writing. */
const writtenPhotosCache = new Map<string, string>();
/**
 * Photo IDs confirmed to belong to the loaded/saved dataset in this session.
 * Photo GC may ONLY delete a key that is in `knownPhotoIds` and now missing from `profiles`.
 */
const knownPhotoIds = new Set<string>();

const blockedListeners = new Set<() => void>();
const versionChangeListeners = new Set<() => void>();

const notifyBlocked = () => {
  for (const fn of blockedListeners) {
    try {
      fn();
    } catch {
      // Ignore listener error
    }
  }
};

const notifyVersionChange = () => {
  for (const fn of versionChangeListeners) {
    try {
      fn();
    } catch {
      // Ignore listener error
    }
  }
};

export const subscribeIdbEvents = (handlers: LoadProfilesOptions): (() => void) => {
  if (handlers.onBlocked) blockedListeners.add(handlers.onBlocked);
  if (handlers.onVersionChange) versionChangeListeners.add(handlers.onVersionChange);
  return () => {
    if (handlers.onBlocked) blockedListeners.delete(handlers.onBlocked);
    if (handlers.onVersionChange) versionChangeListeners.delete(handlers.onVersionChange);
  };
};

/**
 * Returns true only when IndexedDB exists AND has not failed, blocked, or been
 * superseded by a newer schema version in another tab.
 */
export const isIndexedDbAvailable = (): boolean =>
  typeof indexedDB !== 'undefined' &&
  idbState !== 'unavailable' &&
  idbState !== 'blocked' &&
  idbState !== 'error' &&
  idbState !== 'versionchange';

export const getIdbLifecycleState = (): IdbLifecycleState => idbState;

/** Closes and resets the cached DB handle & lifecycle state (for unit tests). */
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
  idbState = 'idle';
  writtenPhotosCache.clear();
  knownPhotoIds.clear();
  blockedListeners.clear();
  versionChangeListeners.clear();
};

const isIdbUnavailableError = (err: unknown): boolean => {
  if (!err || typeof err !== 'object') return false;
  const name = 'name' in err ? String((err as { name: unknown }).name) : '';
  return name === 'SecurityError' || name === 'InvalidStateError' || name === 'NotSupportedError';
};

const openDb = (options?: LoadProfilesOptions): Promise<IDBDatabase> => {
  if (dbPromise) return dbPromise;
  idbState = 'opening';
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      idbState = 'unavailable';
      reject(new Error('IndexedDB is not available'));
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      idbState = isIdbUnavailableError(err) ? 'unavailable' : 'error';
      reject(err);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(PHOTOS_STORE)) db.createObjectStore(PHOTOS_STORE);
    };

    // CRITICAL: Do NOT reject on `onblocked`! Notify the UI so it can ask the parent
    // to close the older tab; the moment the old tab closes, `onsuccess` fires and
    // upgrades cleanly with zero data loss.
    request.onblocked = () => {
      idbState = 'blocked';
      options?.onBlocked?.();
      notifyBlocked();
    };

    request.onsuccess = () => {
      const db = request.result;
      openDbInstance = db;
      idbState = 'ready';
      // Release this connection immediately if a newer tab requests an upgrade (v3+).
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          // Ignore
        }
        openDbInstance = null;
        dbPromise = null;
        idbState = 'versionchange';
        options?.onVersionChange?.();
        notifyVersionChange();
      };
      resolve(db);
    };

    request.onerror = () => {
      const err = request.error ?? new Error('IndexedDB open failed');
      idbState = isIdbUnavailableError(err) ? 'unavailable' : 'error';
      reject(err);
    };
  }).catch((err) => {
    dbPromise = null; // allow an explicit retry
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

/** Atomically writes lean profiles + desired photos and safely GCs known deleted photos in ONE IDB transaction. */
const atomicSaveToIdb = async (profiles: unknown[]): Promise<void> => {
  // Defense-in-depth: never open or queue writes against IndexedDB after a blocked/failed load or version change.
  if (idbState === 'blocked' || idbState === 'error' || idbState === 'unavailable' || idbState === 'versionchange') {
    throw new Error(`Refusing IndexedDB write in state: ${idbState}`);
  }

  const db = await openDb();
  const { leanProfiles, photos } = extractAttemptPhotos(profiles);

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE, PHOTOS_STORE], 'readwrite');
    const kvStore = tx.objectStore(STORE);
    const photoStore = tx.objectStore(PHOTOS_STORE);

    const keysReq = photoStore.getAllKeys();
    keysReq.onsuccess = () => {
      const existingKeys = new Set(keysReq.result.map(k => String(k)));

      // Safe GC: ONLY delete keys that were confirmed in our session's loaded/saved state
      // and have now been intentionally removed. Never wipe pre-existing unknown photos.
      for (const existingKey of existingKeys) {
        if (!photos.has(existingKey) && knownPhotoIds.has(existingKey)) {
          photoStore.delete(existingKey);
          writtenPhotosCache.delete(existingKey);
          knownPhotoIds.delete(existingKey);
        }
      }

      // Write only new or modified photos.
      for (const [id, dataUrl] of photos) {
        if (!existingKeys.has(id) || writtenPhotosCache.get(id) !== dataUrl) {
          photoStore.put(dataUrl, id);
          writtenPhotosCache.set(id, dataUrl);
        }
        knownPhotoIds.add(id);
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
  if (idbState === 'blocked' || idbState === 'error' || idbState === 'unavailable' || idbState === 'versionchange') {
    return map;
  }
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
          knownPhotoIds.add(cursor.key);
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
 * Loads profiles from IndexedDB and explicitly distinguishes between:
 * - `'ok'`: loaded stored profiles (reattaching photos & migrating v1 inline photos)
 * - `'empty'`: IndexedDB opened cleanly and has no stored profiles yet
 * - `'unavailable'`: IndexedDB is not supported/permitted in this browser mode
 * - `'error'`: unexpected IndexedDB failure (caller MUST NOT overwrite with an empty profile!)
 */
export const loadStoredProfilesDetailed = async (
  options?: LoadProfilesOptions
): Promise<LoadProfilesResult> => {
  if (typeof indexedDB === 'undefined') {
    idbState = 'unavailable';
    return { status: 'unavailable' };
  }

  let db: IDBDatabase;
  try {
    db = await openDb(options);
  } catch (error) {
    return {
      status: idbState === 'unavailable' ? 'unavailable' : 'error',
      error,
    };
  }

  try {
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
          knownPhotoIds.add(cursor.key);
        }
        cursor.continue();
      };

      tx.oncomplete = () => resolve({ rawProfiles: kvReq.result, photoMap });
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB load failed'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB load aborted'));
    });

    if (!Array.isArray(rawProfiles)) {
      return { status: 'empty' };
    }

    const hydrated = attachAttemptPhotos(rawProfiles, photoMap);

    // One-time atomic v1 -> v2 migration if any inline photos were still stored inside `kv`.
    const { hadInlinePhotos, photos: inlinePhotos } = extractAttemptPhotos(rawProfiles);
    for (const id of inlinePhotos.keys()) knownPhotoIds.add(id);
    if (hadInlinePhotos) {
      try {
        await atomicSaveToIdb(hydrated);
      } catch (err) {
        console.warn('v1->v2 photo migration deferred:', err);
      }
    }

    return { status: 'ok', profiles: hydrated };
  } catch (error) {
    idbState = 'error';
    return { status: 'error', error };
  }
};

/**
 * Convenience wrapper used by tests: returns profiles on `'ok'`, `undefined` on `'empty'`,
 * and throws on `'unavailable'` / `'error'`.
 */
export const loadStoredProfiles = async (): Promise<unknown[] | undefined> => {
  const result = await loadStoredProfilesDetailed();
  if (result.status === 'ok') return result.profiles;
  if (result.status === 'empty') return undefined;
  throw result.error ?? new Error(`IndexedDB load failed (${result.status})`);
};

export type SaveResult = 'indexeddb' | 'localstorage' | 'localstorage-lean';

export interface SaveOptions {
  /** Set to `'localstorage'` when the session intentionally booted without IndexedDB. */
  mode?: 'indexeddb' | 'localstorage';
}

const saveToLocalStorage = (profiles: unknown[]): 'localstorage' | 'localstorage-lean' => {
  try {
    localStorage.setItem(LEGACY_PROFILES_KEY, JSON.stringify(profiles));
    return 'localstorage';
  } catch {
    // Last-resort fallback without inline photos so text logs are never lost.
    const { leanProfiles } = extractAttemptPhotos(profiles);
    localStorage.setItem(LEGACY_PROFILES_KEY, JSON.stringify(leanProfiles));
    return 'localstorage-lean';
  }
};

/**
 * Saves profiles to IndexedDB (with photos isolated in the `photos` store).
 * Once that succeeds, removes the old localStorage copy to free its quota.
 *
 * Refuses to write to IndexedDB if IndexedDB is blocked, errored, or superseded
 * by a version change — protecting existing data from accidental overwrite.
 */
export const saveProfiles = async (profiles: unknown[], options?: SaveOptions): Promise<SaveResult> => {
  if (options?.mode === 'localstorage') {
    return saveToLocalStorage(profiles);
  }

  // Never silently fall back to localStorage or queue IDB writes after a blocked/versionchange event.
  if (idbState === 'blocked' || idbState === 'versionchange') {
    throw new Error(`Refusing save while IndexedDB is in state: ${idbState}`);
  }

  if (idbState === 'unavailable' || typeof indexedDB === 'undefined') {
    return saveToLocalStorage(profiles);
  }

  try {
    await atomicSaveToIdb(profiles);
    try {
      localStorage.removeItem(LEGACY_PROFILES_KEY);
    } catch {
      // Nothing to clean up
    }
    return 'indexeddb';
  } catch (err) {
    if (getIdbLifecycleState() === 'unavailable') {
      return saveToLocalStorage(profiles);
    }
    throw err;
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
