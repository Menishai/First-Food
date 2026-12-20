import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AllergenGroup, FoodItem, Attempt, Profile, Category } from './types';
import { initialFoods } from './data';
import {
  calculateFoodStatusSafe,
  generateId,
  parseAndSanitizeBackup,
  sanitizeImportedProfile,
} from './utils/security';
import { getLocalDateString, getLocalTimeString } from './utils/babyUtils';
import {
  LEGACY_PROFILES_KEY,
  loadStoredProfilesDetailed,
  requestPersistentStorage,
  saveProfiles,
  subscribeIdbEvents,
} from './utils/storage';
import { parseBackupBytesDetailed, preserveLocalPhotosOnRestore } from './utils/zipBackup';
import { addPendingProfileDelete, isCloudLinked } from './cloud/localState';

/** Profile fields that sync between devices; changing one stamps metaUpdatedAt. */
const SYNCED_META_KEYS: readonly (keyof Profile)[] = [
  'name',
  'birthDate',
  'sex',
  'gestationalWeeks',
  'earlyIronPrescribed',
  'allergyRisk',
  'allergyRiskDoctorApproved',
  'supplementsHidden',
  'feedingStyle',
];

const ACTIVE_PROFILE_KEY = 'babyFirstTastesActiveProfile';

export interface CustomFoodOptions {
  isAllergen?: boolean;
  allergenGroup?: AllergenGroup;
  recommendedPhase?: 1 | 2 | 3;
  servingSuggestion?: string;
  image?: string;
}

interface FoodContextType {
  profiles: Profile[];
  activeProfileId: string;
  activeProfile: Profile;
  addProfile: (name: string) => void;
  deleteProfile: (id: string) => void;
  switchProfile: (id: string) => void;
  updateActiveProfile: (data: Partial<Profile>) => void;
  foods: FoodItem[];
  addAttempt: (foodId: string, attempt: Omit<Attempt, 'id'>) => string;
  editAttempt: (foodId: string, attemptId: string, updated: Partial<Attempt>) => void;
  deleteAttempt: (foodId: string, attemptId: string) => void;
  addCustomFood: (name: string, category: Category, icon: string, options?: CustomFoodOptions) => void;
  deleteCustomFood: (foodId: string) => void;
  setIntroducedPrior: (foodId: string, introduced: boolean) => void;
  markFoodsIntroducedPrior: (foodIds: string[]) => void;
  acknowledgeAllergen: (foodId: string) => void;
  importBackupData: (jsonData: string) => boolean;
  importBackupBytes: (bytes: Uint8Array) => { ok: boolean; error?: string };
  storageError: string | null;
  clearStorageError: () => void;
  /** For cloud sync only: replace the whole profile list (already merged and sanitised). */
  replaceProfiles: (updater: (prev: Profile[]) => Profile[]) => void;
}

export const calculateFoodStatus = calculateFoodStatusSafe;

const cloneInitialFoods = (): FoodItem[] =>
  initialFoods.map(f => ({ ...f, attempts: [] }));

const FoodContext = createContext<FoodContextType | undefined>(undefined);

/** Sanitizes a stored or imported list of profiles; drops anything invalid. */
const sanitizeProfileList = (raw: unknown): Profile[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const s = sanitizeImportedProfile(item, initialFoods);
      if (!s) return null;
      return { ...s, id: s.id || generateId('profile-') };
    })
    .filter((p): p is Profile => p !== null);
};

export const FoodProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [storageError, setStorageError] = useState<string | null>(null);

  const [profiles, setProfiles] = useState<Profile[]>(() => {
    try {
      // Pre-IndexedDB copy (or the fallback when IndexedDB is unavailable).
      // IndexedDB data, if any, replaces this during hydration below.
      const saved = localStorage.getItem(LEGACY_PROFILES_KEY);
      if (saved) {
        const sanitized = sanitizeProfileList(JSON.parse(saved));
        if (sanitized.length > 0) {
          return sanitized;
        }
      }

      // Migration from legacy app state
      const legacySaved = localStorage.getItem('babyFirstTastes');
      if (legacySaved) {
        const oldFoods = JSON.parse(legacySaved);
        if (Array.isArray(oldFoods)) {
          const migrated = sanitizeImportedProfile(
            { id: 'default', name: 'התינוק/ת', foods: oldFoods },
            initialFoods
          );
          if (migrated) {
            return [{ ...migrated, id: 'default' }];
          }
        }
      }
    } catch (e) {
      console.error('Failed to parse profiles from local storage', e);
    }
    return [{ id: '1', name: 'התינוק/ת', foods: cloneInitialFoods() }];
  });

  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    try {
      const storedId = localStorage.getItem(ACTIVE_PROFILE_KEY);
      if (storedId && profiles.some(p => p.id === storedId)) {
        return storedId;
      }
    } catch {
      // Ignore storage read failure
    }
    return profiles[0]?.id || '1';
  });

  // Ensure activeProfileId always matches an existing profile
  const activeProfile = profiles.find(p => p.id === activeProfileId) || profiles[0];
  const resolvedProfileId = activeProfile?.id || profiles[0]?.id || '1';
  const foods = activeProfile?.foods || [];

  useEffect(() => {
    if (resolvedProfileId !== activeProfileId) {
      setActiveProfileId(resolvedProfileId);
    }
  }, [resolvedProfileId, activeProfileId]);

  // Strictly separate "loading", "ready", and failure/blocked states so a failed or
  // blocked IndexedDB open can NEVER hydrate an empty profile and overwrite real data.
  const [storageState, setStorageState] = useState<
    'loading' | 'ready-idb' | 'ready-localstorage' | 'blocked' | 'versionchange' | 'error'
  >('loading');
  const [retryCounter, setRetryCounter] = useState(0);

  const hydrated = storageState === 'ready-idb' || storageState === 'ready-localstorage';

  useEffect(() => {
    let cancelled = false;
    setStorageState('loading');

    const unsubscribe = subscribeIdbEvents({
      onBlocked: () => {
        if (!cancelled) setStorageState('blocked');
      },
      onVersionChange: () => {
        if (!cancelled) setStorageState('versionchange');
      },
    });

    (async () => {
      const result = await loadStoredProfilesDetailed({
        onBlocked: () => {
          if (!cancelled) setStorageState('blocked');
        },
        onVersionChange: () => {
          if (!cancelled) setStorageState('versionchange');
        },
      });
      if (cancelled) return;

      if (result.status === 'ok') {
        const fromDb = sanitizeProfileList(result.profiles);
        if (fromDb.length > 0) {
          let storedId: string | null = null;
          try {
            storedId = localStorage.getItem(ACTIVE_PROFILE_KEY);
          } catch {
            // Ignore
          }
          setProfiles(fromDb);
          setActiveProfileId(storedId && fromDb.some(p => p.id === storedId) ? storedId : fromDb[0].id);
        }
        setStorageState('ready-idb');
        void requestPersistentStorage();
        return;
      }

      if (result.status === 'empty') {
        setStorageState('ready-idb');
        void requestPersistentStorage();
        return;
      }

      if (result.status === 'unavailable') {
        console.warn('IndexedDB unavailable; using localStorage instead.', result.error);
        setStorageState('ready-localstorage');
        return;
      }

      // Unexpected IndexedDB error: NEVER overwrite with an empty default profile!
      console.error('IndexedDB load failed; refusing to overwrite existing data.', result.error);
      setStorageState('error');
    })();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [retryCounter]);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    const mode = storageState === 'ready-localstorage' ? 'localstorage' : 'indexeddb';
    saveProfiles(profiles, { mode })
      .then((result) => {
        if (cancelled) return;
        if (result === 'localstorage-lean') {
          setStorageError(
            'אחסון IndexedDB אינו זמין ושטח הזיכרון המקומי מלא — הטעימות נשמרו, אך התמונות לא נשמרו. מומלץ לייצא גיבוי ZIP.'
          );
        } else {
          setStorageError(null);
        }
      })
      .catch((err) => {
        console.error('Failed to persist profiles:', err);
        if (!cancelled) {
          setStorageError(
            'שטח האחסון במכשיר מלא או חסום — חלק מהשינויים לא נשמרו. מומלץ לייצא גיבוי ZIP ולרענן את העמוד.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [profiles, hydrated, storageState]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_PROFILE_KEY, resolvedProfileId);
    } catch {
      // Handled via storageError above
    }
  }, [resolvedProfileId]);

  const clearStorageError = useCallback(() => setStorageError(null), []);

  const addProfile = useCallback((name: string) => {
    const trimmed = name.trim().slice(0, 60);
    if (!trimmed) return;
    const newProfile: Profile = {
      id: generateId('profile-'),
      name: trimmed,
      foods: cloneInitialFoods(),
      metaUpdatedAt: Date.now(),
    };
    setProfiles(prev => [...prev, newProfile]);
    setActiveProfileId(newProfile.id);
  }, []);

  const deleteProfile = useCallback(
    (id: string) => {
      setProfiles(prev => {
        if (prev.length <= 1) return prev;
        const remaining = prev.filter(p => p.id !== id);
        // Signed in: leave a tombstone so the deletion reaches the family's other devices.
        if (remaining.length !== prev.length && isCloudLinked()) addPendingProfileDelete(id);
        if (resolvedProfileId === id && remaining[0]) {
          setActiveProfileId(remaining[0].id);
        }
        return remaining;
      });
    },
    [resolvedProfileId]
  );

  const switchProfile = useCallback((id: string) => {
    setActiveProfileId(id);
  }, []);

  const updateProfileFoods = useCallback(
    (updater: (currentFoods: FoodItem[]) => FoodItem[]) => {
      setProfiles(prev =>
        prev.map(p => (p.id === resolvedProfileId ? { ...p, foods: updater(p.foods) } : p))
      );
    },
    [resolvedProfileId]
  );

  const updateActiveProfile = useCallback(
    (data: Partial<Profile>) => {
      const touchesSyncedMeta = SYNCED_META_KEYS.some(key => key in data);
      setProfiles(prev =>
        prev.map(p =>
          p.id === resolvedProfileId
            ? { ...p, ...data, ...(touchesSyncedMeta ? { metaUpdatedAt: Date.now() } : {}) }
            : p
        )
      );
    },
    [resolvedProfileId]
  );

  /** Records a deleted taste or custom food on the active profile. */
  const addTombstone = useCallback(
    (kind: 'deletedAttempts' | 'deletedFoods', id: string) => {
      setProfiles(prev =>
        prev.map(p =>
          p.id === resolvedProfileId ? { ...p, [kind]: { ...(p[kind] ?? {}), [id]: Date.now() } } : p
        )
      );
    },
    [resolvedProfileId]
  );

  const addCustomFood = useCallback(
    (name: string, category: Category, icon: string, options: CustomFoodOptions = {}) => {
      const trimmed = name.trim().slice(0, 80);
      if (!trimmed) return;
      const isAllergen = options.isAllergen ?? category === 'אלרגנים';
      const newFood: FoodItem = {
        id: generateId('custom-'),
        name: trimmed,
        icon: icon.trim().slice(0, 8) || '🍽️',
        category,
        isAllergen,
        ...(isAllergen && options.allergenGroup ? { allergenGroup: options.allergenGroup } : {}),
        recommendedPhase: options.recommendedPhase ?? 1,
        ...(options.servingSuggestion?.trim()
          ? { servingSuggestion: options.servingSuggestion.trim().slice(0, 500) }
          : {}),
        ...(options.image ? { image: options.image } : {}),
        status: 'נעול',
        attempts: [],
        updatedAt: Date.now(),
      };
      updateProfileFoods(current => [newFood, ...current]);
    },
    [updateProfileFoods]
  );

  const deleteCustomFood = useCallback(
    (foodId: string) => {
      updateProfileFoods(current => current.filter(f => f.id !== foodId));
      addTombstone('deletedFoods', foodId);
    },
    [updateProfileFoods, addTombstone]
  );

  const addAttempt = useCallback(
    (foodId: string, attempt: Omit<Attempt, 'id'>): string => {
      const newId = generateId('att-');
      updateProfileFoods(current =>
        current.map(food => {
          if (food.id !== foodId) return food;

          // Stamp the time for tastes logged today (useful for allergen timing and reaction onset).
          const time = attempt.time ?? (attempt.date === getLocalDateString() ? getLocalTimeString() : undefined);
          const newAttempt: Attempt = { ...attempt, ...(time ? { time } : {}), id: newId, updatedAt: Date.now() };
          const updatedAttempts = [newAttempt, ...food.attempts].sort(
            (a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '')
          );
          const newStatus = calculateFoodStatusSafe(updatedAttempts, food.introducedPrior);
          return { ...food, attempts: updatedAttempts, status: newStatus };
        })
      );
      return newId;
    },
    [updateProfileFoods]
  );

  const editAttempt = useCallback(
    (foodId: string, attemptId: string, updated: Partial<Attempt>) => {
      updateProfileFoods(current =>
        current.map(food => {
          if (food.id !== foodId) return food;

          const updatedAttempts = food.attempts
            .map(a => (a.id === attemptId ? { ...a, ...updated, updatedAt: Date.now() } : a))
            .sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? ''));

          const newStatus = calculateFoodStatusSafe(updatedAttempts, food.introducedPrior);
          return { ...food, attempts: updatedAttempts, status: newStatus };
        })
      );
    },
    [updateProfileFoods]
  );

  const deleteAttempt = useCallback(
    (foodId: string, attemptId: string) => {
      updateProfileFoods(current =>
        current.map(food => {
          if (food.id !== foodId) return food;

          const updatedAttempts = food.attempts.filter(a => a.id !== attemptId);
          const newStatus = calculateFoodStatusSafe(updatedAttempts, food.introducedPrior);
          return { ...food, attempts: updatedAttempts, status: newStatus };
        })
      );
      addTombstone('deletedAttempts', attemptId);
    },
    [updateProfileFoods, addTombstone]
  );

  const setIntroducedPrior = useCallback(
    (foodId: string, introduced: boolean) => {
      const now = Date.now();
      updateProfileFoods(current =>
        current.map(food => {
          if (food.id !== foodId) return food;
          const nextPrior = introduced ? true : undefined;
          return {
            ...food,
            introducedPrior: nextPrior,
            introducedPriorAt: now,
            status: calculateFoodStatusSafe(food.attempts, nextPrior),
          };
        })
      );
    },
    [updateProfileFoods]
  );

  const markFoodsIntroducedPrior = useCallback(
    (foodIds: string[]) => {
      if (foodIds.length === 0) return;
      const targetSet = new Set(foodIds);
      const now = Date.now();
      updateProfileFoods(current =>
        current.map(food => {
          if (!targetSet.has(food.id)) return food;
          return {
            ...food,
            introducedPrior: true,
            introducedPriorAt: now,
            status: calculateFoodStatusSafe(food.attempts, true),
          };
        })
      );
    },
    [updateProfileFoods]
  );

  const acknowledgeAllergen = useCallback(
    (foodId: string) => {
      updateProfileFoods(current =>
        current.map(food =>
          food.id === foodId ? { ...food, allergenWarningAcknowledged: true } : food
        )
      );
    },
    [updateProfileFoods]
  );

  const importBackupData = useCallback((jsonData: string): boolean => {
    const sanitized = parseAndSanitizeBackup(jsonData, initialFoods);
    if (!sanitized) return false;
    setProfiles(sanitized.profiles);
    setActiveProfileId(sanitized.activeProfileId);
    return true;
  }, []);

  const importBackupBytes = useCallback((bytes: Uint8Array): { ok: boolean; error?: string } => {
    const res = parseBackupBytesDetailed(bytes, initialFoods);
    if (!res.ok || !res.profiles || !res.activeProfileId) {
      return { ok: false, error: res.message };
    }
    const restoredProfiles = res.profiles;
    setProfiles(prev => preserveLocalPhotosOnRestore(restoredProfiles, prev));
    setActiveProfileId(res.activeProfileId);
    return { ok: true };
  }, []);

  const replaceProfiles = useCallback((updater: (prev: Profile[]) => Profile[]) => {
    setProfiles(prev => {
      const next = updater(prev);
      // Never leave the app without a profile.
      return next.length > 0 ? next : [{ id: generateId('profile-'), name: 'התינוק/ת', foods: cloneInitialFoods() }];
    });
  }, []);

  return (
    <FoodContext.Provider
      value={{
        profiles,
        activeProfileId: resolvedProfileId,
        activeProfile,
        addProfile,
        deleteProfile,
        switchProfile,
        updateActiveProfile,
        foods,
        addAttempt,
        editAttempt,
        deleteAttempt,
        addCustomFood,
        deleteCustomFood,
        setIntroducedPrior,
        markFoodsIntroducedPrior,
        acknowledgeAllergen,
        importBackupData,
        importBackupBytes,
        storageError,
        clearStorageError,
        replaceProfiles,
      }}
    >
      {hydrated ? (
        children
      ) : storageState === 'loading' ? (
        <div className="min-h-screen bg-brand-cream" aria-busy="true" />
      ) : (
        <div
          className="min-h-screen bg-brand-cream flex items-center justify-center p-5 text-right"
          dir="rtl"
          role="alert"
        >
          <div className="bg-white w-full max-w-md rounded-2xl border border-brand-sand shadow-xl p-6 flex flex-col gap-3">
            <h1 className="font-serif text-lg font-bold text-brand-sage">
              {storageState === 'blocked'
                ? 'טעימלי פתוחה בלשונית אחרת'
                : storageState === 'versionchange'
                  ? 'גרסה חדשה של טעימלי זמינה'
                  : 'לא הצלחנו לטעון את הנתונים מהמכשיר'}
            </h1>
            <p className="text-sm font-semibold text-brand-olive/80 leading-relaxed">
              {storageState === 'blocked'
                ? 'כדי לשמור על כל הטעימות והתמונות בזמן עדכון האפליקציה, סגרו את הלשונית השנייה של טעימלי (המסך ייפתח אוטומטית) או רעננו את העמוד.'
                : storageState === 'versionchange'
                  ? 'לשונית אחרת עדכנה את מסד הנתונים של טעימלי. רעננו את העמוד כדי להמשיך בבטחה.'
                  : 'כדי לא לדרוס נתונים קיימים במכשיר, השמירה הושהתה. נסו לטעון שוב או לרענן את העמוד.'}
            </p>
            <div className="flex gap-2 pt-1">
              {storageState === 'error' && (
                <button
                  type="button"
                  onClick={() => setRetryCounter(c => c + 1)}
                  className="flex-1 py-3 px-4 rounded-xl bg-brand-sage text-white text-sm font-bold shadow-soft"
                >
                  נסו שוב
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 py-3 px-4 rounded-xl bg-brand-cream border border-brand-sand text-brand-sage text-sm font-bold shadow-soft"
              >
                רענון העמוד
              </button>
            </div>
          </div>
        </div>
      )}
    </FoodContext.Provider>
  );
};

export const useFoodContext = () => {
  const context = useContext(FoodContext);
  if (!context) {
    throw new Error('useFoodContext must be used within a FoodProvider');
  }
  return context;
};
