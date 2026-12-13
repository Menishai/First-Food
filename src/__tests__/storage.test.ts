import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LEGACY_PROFILES_KEY, loadStoredProfiles, saveProfiles } from '../utils/storage';

const memory = new Map<string, string>();
beforeEach(() => {
  memory.clear();
  globalThis.localStorage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
    clear: () => memory.clear(),
    key: () => null,
    length: 0,
  } as Storage;
});

describe('IndexedDB storage', () => {
  it('saves and loads profiles, and frees the old localStorage copy', async () => {
    localStorage.setItem(LEGACY_PROFILES_KEY, '[{"old":true}]');
    const profiles = [{ id: 'p1', name: 'נועה', foods: [] }];

    await expect(saveProfiles(profiles)).resolves.toBe('indexeddb');
    await expect(loadStoredProfiles()).resolves.toEqual(profiles);
    expect(localStorage.getItem(LEGACY_PROFILES_KEY)).toBeNull();
  });
});
