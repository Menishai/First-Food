import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { FoodItem, Attempt, Status, Profile, Category } from './types';
import { initialFoods } from './data';
import {
  calculateFoodStatusSafe,
  generateId,
  parseAndSanitizeBackup,
  sanitizeImportedProfile,
} from './utils/security';

export interface CustomFoodOptions {
  isAllergen?: boolean;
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
  updateStatus: (foodId: string, status: Status) => void;
  acknowledgeAllergen: (foodId: string) => void;
  importBackupData: (jsonData: string) => boolean;
  storageError: string | null;
  clearStorageError: () => void;
}

export const calculateFoodStatus = calculateFoodStatusSafe;

const cloneInitialFoods = (): FoodItem[] =>
  initialFoods.map(f => ({ ...f, attempts: [] }));

const FoodContext = createContext<FoodContextType | undefined>(undefined);

export const FoodProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [storageError, setStorageError] = useState<string | null>(null);

  const [profiles, setProfiles] = useState<Profile[]>(() => {
    try {
      const saved = localStorage.getItem('babyFirstTastesProfiles');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sanitized = parsed
            .map((raw) => {
              const s = sanitizeImportedProfile(raw, initialFoods);
              if (!s) return null;
              return { ...s, id: s.id || generateId('profile-') };
            })
            .filter((p): p is Profile => p !== null);

          if (sanitized.length > 0) {
            return sanitized;
          }
        }
      }

      // Migration from legacy app state
      const legacySaved = localStorage.getItem('babyFirstTastes');
      if (legacySaved) {
        const oldFoods = JSON.parse(legacySaved);
        if (Array.isArray(oldFoods)) {
          const migrated = sanitizeImportedProfile(
            { id: 'default', name: 'אריאל', foods: oldFoods },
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
    return [{ id: '1', name: 'אריאל', foods: cloneInitialFoods() }];
  });

  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    try {
      const storedId = localStorage.getItem('babyFirstTastesActiveProfile');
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

  useEffect(() => {
    try {
      localStorage.setItem('babyFirstTastesProfiles', JSON.stringify(profiles));
      setStorageError(null);
    } catch (err) {
      console.error('Failed to persist profiles to localStorage:', err);
      setStorageError(
        'שטח האחסון בדפדפן מלא — חלק מהשינויים (במיוחד תמונות) לא נשמרו. מומלץ לייצא גיבוי JSON ולמחוק תמונות מיותרות.'
      );
    }
  }, [profiles]);

  useEffect(() => {
    try {
      localStorage.setItem('babyFirstTastesActiveProfile', resolvedProfileId);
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
    };
    setProfiles(prev => [...prev, newProfile]);
    setActiveProfileId(newProfile.id);
  }, []);

  const deleteProfile = useCallback(
    (id: string) => {
      setProfiles(prev => {
        if (prev.length <= 1) return prev;
        const remaining = prev.filter(p => p.id !== id);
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
      setProfiles(prev =>
        prev.map(p => (p.id === resolvedProfileId ? { ...p, ...data } : p))
      );
    },
    [resolvedProfileId]
  );

  const addCustomFood = useCallback(
    (name: string, category: Category, icon: string, options: CustomFoodOptions = {}) => {
      const trimmed = name.trim().slice(0, 80);
      if (!trimmed) return;
      const newFood: FoodItem = {
        id: generateId('custom-'),
        name: trimmed,
        icon: icon.trim().slice(0, 8) || '🍽️',
        category,
        isAllergen: options.isAllergen ?? category === 'אלרגנים',
        recommendedPhase: options.recommendedPhase ?? 1,
        ...(options.servingSuggestion?.trim()
          ? { servingSuggestion: options.servingSuggestion.trim().slice(0, 500) }
          : {}),
        ...(options.image ? { image: options.image } : {}),
        status: 'נעול',
        attempts: [],
      };
      updateProfileFoods(current => [newFood, ...current]);
    },
    [updateProfileFoods]
  );

  const deleteCustomFood = useCallback(
    (foodId: string) => {
      updateProfileFoods(current => current.filter(f => f.id !== foodId));
    },
    [updateProfileFoods]
  );

  const addAttempt = useCallback(
    (foodId: string, attempt: Omit<Attempt, 'id'>): string => {
      const newId = generateId('att-');
      updateProfileFoods(current =>
        current.map(food => {
          if (food.id !== foodId) return food;

          const newAttempt: Attempt = { ...attempt, id: newId };
          const updatedAttempts = [newAttempt, ...food.attempts].sort((a, b) =>
            b.date.localeCompare(a.date)
          );
          const newStatus = calculateFoodStatusSafe(updatedAttempts);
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
            .map(a => (a.id === attemptId ? { ...a, ...updated } : a))
            .sort((a, b) => b.date.localeCompare(a.date));

          const newStatus = calculateFoodStatusSafe(updatedAttempts);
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
          const newStatus = calculateFoodStatusSafe(updatedAttempts);
          return { ...food, attempts: updatedAttempts, status: newStatus };
        })
      );
    },
    [updateProfileFoods]
  );

  const updateStatus = useCallback(
    (foodId: string, status: Status) => {
      updateProfileFoods(current =>
        current.map(food => (food.id === foodId ? { ...food, status } : food))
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
        updateStatus,
        acknowledgeAllergen,
        importBackupData,
        storageError,
        clearStorageError,
      }}
    >
      {children}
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
