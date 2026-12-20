import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { initialFoods } from '../data';
import type { Attempt, FoodItem, Profile } from '../types';
import { calculateFoodStatusSafe, mergeIntroducedPrior } from '../utils/security';
import { doesDeleteRemoveLastReaction, getAllergenUpkeep, getProgressStats } from '../utils/insights';
import { matchesFoodSearch } from '../utils/foodSearch';
import {
  fromCloudProfile,
  isUntouchedProfile,
  mergeCloudProfiles,
  toCloudProfile,
} from '../cloud/model';
import { buildDoctorReport } from '../reports/doctorReport';
import { hashToNav, navToHash } from '../utils/navigation';
import {
  loadPhotoMap,
  loadStoredProfiles,
  resetStorageForTests,
  saveProfiles,
} from '../utils/storage';
import {
  buildBackupZipBytes,
  buildStoredZip,
  MAX_ZIP_PHOTO_BYTES,
  parseBackupBytes,
  readValidatedBackupZip,
} from '../utils/zipBackup';

const cloneFoods = (): FoodItem[] => initialFoods.map(f => ({ ...f, attempts: [] }));

const makeAttempt = (overrides: Partial<Attempt> = {}): Attempt => ({
  id: overrides.id ?? 'att-1',
  date: overrides.date ?? '2026-12-18',
  amount: overrides.amount ?? 'טעימה',
  reaction: overrides.reaction ?? 'אהב/ה',
  notes: overrides.notes ?? '',
  ...overrides,
});

const makeProfile = (overrides: Partial<Profile> = {}): Profile => ({
  id: overrides.id ?? 'p-test',
  name: overrides.name ?? 'נועה',
  birthDate: overrides.birthDate ?? '2026-04-20',
  sex: overrides.sex ?? 'girl',
  foods: overrides.foods ?? cloneFoods(),
  ...overrides,
});

/** Generates a deterministic valid base64 JPEG data URL of a target binary size. */
const makeFakeJpegDataUrl = (seed: number, byteLen: number): string => {
  const bytes = new Uint8Array(byteLen);
  // JPEG magic SOI header
  bytes[0] = 0xff;
  bytes[1] = 0xd8;
  bytes[2] = 0xff;
  bytes[3] = 0xe0;
  for (let i = 4; i < byteLen - 2; i++) {
    bytes[i] = (seed * 31 + i * 17) & 0xff;
  }
  bytes[byteLen - 2] = 0xff;
  bytes[byteLen - 1] = 0xd9;
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:image/jpeg;base64,${btoa(binary)}`;
};

// ============================================================================
// 1. introducedPrior (LWW) + Cloud Sync + Upkeep + Doctor Report
// ============================================================================
describe('Sprint 2 — introducedPrior (LWW) and clinical consistency', () => {
  it('marks food as completed when introducedPrior=true, while allergic reaction still overrides', () => {
    expect(calculateFoodStatusSafe([], true)).toBe('הושלם');
    expect(calculateFoodStatusSafe([], false)).toBe('נעול');
    expect(
      calculateFoodStatusSafe([makeAttempt({ reaction: 'תגובה אלרגית' })], true)
    ).toBe('רגישות/תגובה');
  });

  it('merges introducedPrior with LWW timestamps so un-checking propagates and ties are commutative', () => {
    // Device B unchecked later (2000 > 1000) -> uncheck wins!
    expect(mergeIntroducedPrior(true, 1000, undefined, 2000)).toEqual({
      introducedPrior: undefined,
      introducedPriorAt: 2000,
    });
    // Device A re-checked even later (3000 > 2000) -> check wins!
    expect(mergeIntroducedPrior(true, 3000, undefined, 2000)).toEqual({
      introducedPrior: true,
      introducedPriorAt: 3000,
    });
    // Exact timestamp tie is commutative
    const ab = mergeIntroducedPrior(true, 5000, undefined, 5000);
    const ba = mergeIntroducedPrior(undefined, 5000, true, 5000);
    expect(ab).toEqual(ba);
  });

  it('syncs introducedPrior foods with 0 attempts and lets un-checking win in mergeCloudProfiles', () => {
    const foodsA = cloneFoods().map(f =>
      f.id === 'f1' ? { ...f, introducedPrior: true, introducedPriorAt: 1000, status: 'הושלם' as const } : f
    );
    const foodsB = cloneFoods().map(f =>
      f.id === 'f1' ? { ...f, introducedPrior: undefined, introducedPriorAt: 2000, status: 'נעול' as const } : f
    );
    const cloudA = toCloudProfile(makeProfile({ foods: foodsA }));
    const cloudB = toCloudProfile(makeProfile({ foods: foodsB }));

    // Both devices emit the f1 record even though attempts is empty!
    expect(cloudA.foods?.f1?.prior).toBe(true);
    expect(cloudB.foods?.f1?.priorAt).toBe(2000);

    const mergedAB = mergeCloudProfiles(cloudA, cloudB);
    const mergedBA = mergeCloudProfiles(cloudB, cloudA);
    expect(mergedAB).toEqual(mergedBA);
    expect(mergedAB.foods?.f1?.prior).toBeUndefined();
    expect(mergedAB.foods?.f1?.priorAt).toBe(2000);

    const restored = fromCloudProfile(mergedAB);
    const f1 = restored.foods.find(f => f.id === 'f1')!;
    expect(f1.introducedPrior).toBeUndefined();
    expect(f1.status).toBe('נעול');
  });

  it('does not treat a profile with introducedPrior foods as untouched during firstLink', () => {
    const untouched = makeProfile({ name: 'התינוק/ת', birthDate: undefined, foods: cloneFoods() });
    expect(isUntouchedProfile(untouched)).toBe(true);

    const withPrior = makeProfile({
      name: 'התינוק/ת',
      birthDate: undefined,
      foods: cloneFoods().map(f => (f.id === 'f1' ? { ...f, introducedPrior: true, status: 'הושלם' } : f)),
    });
    expect(isUntouchedProfile(withPrior)).toBe(false);
  });

  it('includes introducedPrior allergens in AllergenUpkeep as due with null lastEaten', () => {
    const foods = cloneFoods().map(f =>
      f.id === 'f26' ? { ...f, introducedPrior: true, introducedPriorAt: 1000, status: 'הושלם' as const } : f
    );
    const upkeep = getAllergenUpkeep(foods, '2026-12-20');
    const egg = upkeep.find(u => u.food.id === 'f26');
    expect(egg).toBeDefined();
    expect(egg?.lastEaten).toBeNull();
    expect(egg?.daysSince).toBeNull();
    expect(egg?.due).toBe(true);
    expect(egg?.introducedPriorOnly).toBe(true);
  });

  it('counts introducedPrior in unified progress stats and labels it accurately in doctorReport', () => {
    const foods = cloneFoods().map(f =>
      f.id === 'f26' ? { ...f, introducedPrior: true, introducedPriorAt: 1000, status: 'הושלם' as const } : f
    );
    const stats = getProgressStats(foods);
    expect(stats.completed).toBe(1);
    expect(stats.tried).toBe(1);

    const report = buildDoctorReport({
      profile: makeProfile({ foods }),
      foods,
      detailed: true,
      today: '2026-12-20',
    });
    expect(report.body).toContain(
      '<td><strong>ביצה</strong></td><td><span class="badge badge-success">דווח ע&quot;י ההורה</span></td>'
    );
    expect(report.body).not.toContain(
      '<td><strong>ביצה</strong></td><td><span class="badge badge-success">3 טעימות ללא תגובה</span></td>'
    );
    expect(report.body).toContain(
      '<td><strong>🥚 ביצה</strong> <span class="badge badge-warning">אלרגן</span></td><td>אלרגנים</td><td class="center">—</td><td class="center">—</td><td class="center">0 / 0</td><td><span class="badge badge-success">דווח ע&quot;י ההורה</span></td>'
    );
  });
});

// ============================================================================
// 2. Delete-last-reaction guard
// ============================================================================
describe('Sprint 2 — doesDeleteRemoveLastReaction', () => {
  it('detects when deleting an attempt removes the final allergic reaction', () => {
    const singleReaction = [
      makeAttempt({ id: 'a1', reaction: 'תגובה אלרגית' }),
      makeAttempt({ id: 'a2', reaction: 'אהב/ה' }),
    ];
    expect(doesDeleteRemoveLastReaction(singleReaction, 'a1')).toBe(true);
    expect(doesDeleteRemoveLastReaction(singleReaction, 'a2')).toBe(false);

    const twoReactions = [
      makeAttempt({ id: 'a1', reaction: 'תגובה אלרגית' }),
      makeAttempt({ id: 'a2', reaction: 'תגובה אלרגית' }),
    ];
    expect(doesDeleteRemoveLastReaction(twoReactions, 'a1')).toBe(false);
  });
});

// ============================================================================
// 3. Hebrew search synonyms
// ============================================================================
describe('Sprint 2 — Hebrew food search synonyms', () => {
  it('matches tree nuts on "אגוזים", dairy on "חלבי", gluten on "גלוטן", fish on "דגים", legumes on "קטניות"', () => {
    const nutIds = initialFoods.filter(f => matchesFoodSearch(f, 'אגוזים')).map(f => f.id);
    expect(nutIds).toEqual(expect.arrayContaining(['f45', 'f46', 'f47', 'f48', 'f49']));
    expect(nutIds).not.toContain('f2'); // carrot

    const dairyIds = initialFoods.filter(f => matchesFoodSearch(f, 'חלבי')).map(f => f.id);
    expect(dairyIds).toEqual(expect.arrayContaining(['f28', 'f35', 'f40']));

    const glutenIds = initialFoods.filter(f => matchesFoodSearch(f, 'גלוטן')).map(f => f.id);
    expect(glutenIds).toEqual(expect.arrayContaining(['f37', 'f42']));

    const fishIds = initialFoods.filter(f => matchesFoodSearch(f, 'דגים')).map(f => f.id);
    expect(fishIds).toEqual(expect.arrayContaining(['f27', 'f32']));

    const legumeIds = initialFoods.filter(f => matchesFoodSearch(f, 'קטניות')).map(f => f.id);
    expect(legumeIds).toEqual(expect.arrayContaining(['f22', 'f23', 'f8', 'f9', 'f41']));

    const peanutIds = initialFoods.filter(f => matchesFoodSearch(f, 'בוטנים')).map(f => f.id);
    expect(peanutIds).toEqual(expect.arrayContaining(['f25', 'f50']));
  });
});

// ============================================================================
// 4. IndexedDB v2 Separate Photo Store + Orphan GC + Migration + Cloud Reattach
// ============================================================================
describe('Sprint 2 — IndexedDB v2 photo store', () => {
  const memory = new Map<string, string>();

  beforeEach(async () => {
    memory.clear();
    globalThis.localStorage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => void memory.set(k, v),
      removeItem: (k: string) => void memory.delete(k),
      clear: () => memory.clear(),
      key: () => null,
      length: 0,
    } as Storage;
    resetStorageForTests();
    await new Promise<void>(resolve => {
      const req = indexedDB.deleteDatabase('teimali');
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  });

  it('stores photos in dedicated `photos` store, keeps `kv` lean, and garbage-collects deleted attempts', async () => {
    const photo1 = makeFakeJpegDataUrl(1, 1024);
    const photo2 = makeFakeJpegDataUrl(2, 1024);
    const profile = makeProfile({
      foods: cloneFoods().map(f =>
        f.id === 'f1'
          ? {
              ...f,
              attempts: [
                makeAttempt({ id: 'att-keep', photo: photo1 }),
                makeAttempt({ id: 'att-del', photo: photo2 }),
              ],
            }
          : f
      ),
    });

    await expect(saveProfiles([profile])).resolves.toBe('indexeddb');

    // Verify `kv` store itself has NO inline photos!
    const rawKv = await new Promise<unknown>((resolve, reject) => {
      const req = indexedDB.open('teimali', 2);
      req.onsuccess = () => {
        const tx = req.result.transaction('kv', 'readonly');
        const getReq = tx.objectStore('kv').get('profiles');
        getReq.onsuccess = () => {
          req.result.close();
          resolve(getReq.result);
        };
        getReq.onerror = () => reject(getReq.error);
      };
      req.onerror = () => reject(req.error);
    });
    const rawF1 = ((rawKv as Profile[])[0].foods as FoodItem[]).find(f => f.id === 'f1')!;
    expect(rawF1.attempts[0].photo).toBeUndefined();
    expect(rawF1.attempts[1].photo).toBeUndefined();

    // `loadPhotoMap` and `loadStoredProfiles` reattach both photos
    const photoMap = await loadPhotoMap();
    expect(photoMap.get('att-keep')).toBe(photo1);
    expect(photoMap.get('att-del')).toBe(photo2);

    const loaded = (await loadStoredProfiles()) as Profile[];
    expect(loaded[0].foods.find(f => f.id === 'f1')!.attempts[0].photo).toBe(photo1);

    // Delete `att-del` and save -> orphaned photo must be GC'd from `photos` store
    const updatedProfile: Profile = {
      ...profile,
      foods: profile.foods.map(f =>
        f.id === 'f1' ? { ...f, attempts: f.attempts.filter(a => a.id !== 'att-del') } : f
      ),
    };
    await saveProfiles([updatedProfile]);
    const photoMapAfterDelete = await loadPhotoMap();
    expect(photoMapAfterDelete.has('att-keep')).toBe(true);
    expect(photoMapAfterDelete.has('att-del')).toBe(false);

    // `fromCloudProfile` reattaches photos via `photoLookup` even when local is omitted
    const cloudCopy = toCloudProfile(updatedProfile);
    const rehydrated = fromCloudProfile(cloudCopy, undefined, photoMapAfterDelete);
    expect(rehydrated.foods.find(f => f.id === 'f1')!.attempts[0].photo).toBe(photo1);
  });

  it('migrates legacy v1 inline photos in `kv` atomically to `photos` on load', async () => {
    const legacyPhoto = makeFakeJpegDataUrl(7, 512);
    const legacyProfile = makeProfile({
      foods: cloneFoods().map(f =>
        f.id === 'f2' ? { ...f, attempts: [makeAttempt({ id: 'att-v1', photo: legacyPhoto })] } : f
      ),
    });

    // Seed a v1-style inline profile directly into `kv`
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('teimali', 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos');
      };
      req.onsuccess = () => {
        const tx = req.result.transaction('kv', 'readwrite');
        tx.objectStore('kv').put([legacyProfile], 'profiles');
        tx.oncomplete = () => {
          req.result.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });

    const loaded = (await loadStoredProfiles()) as Profile[];
    expect(loaded[0].foods.find(f => f.id === 'f2')!.attempts[0].photo).toBe(legacyPhoto);

    const mapAfterMigration = await loadPhotoMap();
    expect(mapAfterMigration.get('att-v1')).toBe(legacyPhoto);
  });
});

// ============================================================================
// 5. Zero-Dep Safe ZIP Backup — 100 Photos End-to-End + Security Rejections
// ============================================================================
describe('Sprint 2 — Zero-dep safe ZIP backup & restore', () => {
  it('exports and restores 100 distinct photos (~13 MB as base64 JSON) through the real sanitizer', () => {
    // 100 attempts each with a ~95 KB binary JPEG (~127 KB base64 -> ~13 MB in raw JSON, exceeding 8 MB JSON cap!)
    const PHOTO_COUNT = 100;
    const expectedPhotos = new Map<string, string>();
    const foods = cloneFoods();

    for (let i = 0; i < PHOTO_COUNT; i++) {
      const targetFood = foods[i % 20];
      const attemptId = `att-zip-${i}`;
      const photo = makeFakeJpegDataUrl(i + 1, 95 * 1024);
      expectedPhotos.set(attemptId, photo);
      targetFood.attempts.push(
        makeAttempt({
          id: attemptId,
          date: `2026-11-${String((i % 28) + 1).padStart(2, '0')}`,
          time: '10:30',
          photo,
        })
      );
      targetFood.status = calculateFoodStatusSafe(targetFood.attempts);
    }

    const profile = makeProfile({ foods });
    const zipBytes = buildBackupZipBytes([profile], profile.id);

    // Check internal archive structure: backup.json must stay lean (< 200 KB) while 100 photos are stored as binaries
    const validated = readValidatedBackupZip(zipBytes);
    expect(validated).not.toBeNull();
    expect(validated!.backupJsonText.length).toBeLessThan(200_000);
    expect(validated!.photosByPath.size).toBe(PHOTO_COUNT);

    // Full restore via parseBackupBytes (runs real parseAndSanitizeBackup + photo validation!)
    const restored = parseBackupBytes(zipBytes, initialFoods);
    expect(restored).not.toBeNull();
    expect(restored!.activeProfileId).toBe(profile.id);

    const restoredPhotos = new Map<string, string>();
    for (const f of restored!.profiles[0].foods) {
      for (const a of f.attempts) {
        if (a.photo) restoredPhotos.set(a.id, a.photo);
      }
    }
    expect(restoredPhotos.size).toBe(PHOTO_COUNT);
    for (const [id, dataUrl] of expectedPhotos) {
      expect(restoredPhotos.get(id)).toBe(dataUrl);
    }
  });

  it('transparently restores legacy UTF-8 JSON backups via parseBackupBytes', () => {
    const profile = makeProfile();
    const jsonText = JSON.stringify({
      app: 'טעימלי (TeimaLI)',
      profiles: [profile],
      activeProfileId: profile.id,
      version: '2.0',
    });
    const restored = parseBackupBytes(new TextEncoder().encode(jsonText), initialFoods);
    expect(restored).not.toBeNull();
    expect(restored!.profiles[0].name).toBe('נועה');
  });

  it('rejects compressed entries, zip-slip paths, unexpected filenames, CRC tampering, and oversized photos', () => {
    const profile = makeProfile({
      foods: cloneFoods().map(f =>
        f.id === 'f1' ? { ...f, attempts: [makeAttempt({ id: 'att-sec', photo: makeFakeJpegDataUrl(3, 512) })] } : f
      ),
    });
    const validZip = buildBackupZipBytes([profile], profile.id);

    // 1. Tamper CRC / payload byte -> must fail
    const badCrcZip = new Uint8Array(validZip);
    badCrcZip[60] ^= 0xff;
    expect(parseBackupBytes(badCrcZip, initialFoods)).toBeNull();

    // 2. Flip compression method from 0 (STORE) to 8 (DEFLATE) -> must fail (anti-zip-bomb)
    const compressedZip = new Uint8Array(validZip);
    compressedZip[8] = 8; // local header compression method
    expect(readValidatedBackupZip(compressedZip)).toBeNull();

    // 3. Zip-slip path `../evil.jpg` -> must fail
    const zipSlip = buildStoredZip([
      { path: 'backup.json', data: new TextEncoder().encode('{"profiles":[],"activeProfileId":"1"}') },
      { path: '../evil.jpg', data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) },
    ]);
    expect(readValidatedBackupZip(zipSlip)).toBeNull();

    // 4. Unexpected file `payload.js` -> must fail
    const badExt = buildStoredZip([
      { path: 'backup.json', data: new TextEncoder().encode('{"profiles":[],"activeProfileId":"1"}') },
      { path: 'photos/payload.js', data: new TextEncoder().encode('alert(1)') },
    ]);
    expect(readValidatedBackupZip(badExt)).toBeNull();

    // 5. Oversized photo exceeding MAX_ZIP_PHOTO_BYTES -> must fail
    const oversized = buildStoredZip([
      { path: 'backup.json', data: new TextEncoder().encode('{"profiles":[],"activeProfileId":"1"}') },
      { path: 'photos/huge.jpg', data: new Uint8Array(MAX_ZIP_PHOTO_BYTES + 1) },
    ]);
    expect(readValidatedBackupZip(oversized)).toBeNull();
  });
});

// ============================================================================
// 6. Navigation overlay `list-sensitive`
// ============================================================================
describe('Sprint 2 — Navigation list-sensitive overlay', () => {
  it('round-trips #/home/list-sensitive cleanly', () => {
    const hash = navToHash({ tab: 'home', foodId: null, overlay: 'list-sensitive' });
    expect(hash).toBe('#/home/list-sensitive');
    expect(hashToNav(hash)).toEqual({ tab: 'home', foodId: null, overlay: 'list-sensitive' });
  });
});
