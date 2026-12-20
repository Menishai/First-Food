import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { initialFoods } from '../data';
import { foodDetailsDatabase, getBlwGuidance, getScientificDetails } from '../data/foodDetails';
import { EATING_SKILLS, TEXTURE_MILESTONES } from '../data/milestones';
import type { Attempt, FoodItem, Profile } from '../types';
import { matchesFoodSearch } from '../utils/foodSearch';
import { sanitizeImportedProfile } from '../utils/security';
import { fromCloudProfile, mergeCloudProfiles, toCloudProfile } from '../cloud/model';
import { buildBackupZipResult, preserveLocalPhotosOnRestore } from '../utils/zipBackup';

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
  id: overrides.id ?? 'p-s3',
  name: overrides.name ?? 'נועה',
  birthDate: overrides.birthDate ?? '2026-04-20',
  sex: overrides.sex ?? 'girl',
  foods: overrides.foods ?? cloneFoods(),
  ...overrides,
});

describe('Sprint 3 — Expanded food catalog, Stage 3 & BLW guidance', () => {
  it('expands catalog to 78 foods with at least 14 foods in Stage 3 and complete details + BLW guidance', () => {
    expect(initialFoods.length).toBe(78);
    const stage3 = initialFoods.filter(f => f.recommendedPhase === 3);
    expect(stage3.length).toBeGreaterThanOrEqual(14);

    const seenIds = new Set<string>();
    for (const food of initialFoods) {
      expect(seenIds.has(food.id), `duplicate food id ${food.id}`).toBe(false);
      seenIds.add(food.id);

      const details = foodDetailsDatabase[food.id];
      expect(details, `details missing for ${food.id}`).toBeDefined();
      expect(details.description.trim().length).toBeGreaterThan(20);
      expect(details.preparation.age6m.trim().length).toBeGreaterThan(15);
      expect(details.preparation.age9m.trim().length).toBeGreaterThan(15);
      expect(details.preparation.age12m.trim().length).toBeGreaterThan(15);
      expect(details.safety.overview.trim().length).toBeGreaterThan(15);
      expect(details.safety.tips.length).toBeGreaterThan(0);

      const blw = getBlwGuidance(food, getScientificDetails(food));
      expect(blw.age6m.trim().length).toBeGreaterThan(15);
      expect(blw.age9m.trim().length).toBeGreaterThan(15);
    }
  });

  it('enforces clinical allergen tags and choking safety guidance on new foods', () => {
    const byId = Object.fromEntries(initialFoods.map(f => [f.id, f]));

    // Gluten allergens
    for (const id of ['f51', 'f52', 'f53', 'f55']) {
      expect(byId[id].isAllergen).toBe(true);
      expect(byId[id].allergenGroup).toBe('gluten');
    }
    // Dairy allergens
    for (const id of ['f66', 'f67']) {
      expect(byId[id].isAllergen).toBe(true);
      expect(byId[id].allergenGroup).toBe('milk');
    }

    // Critical choking warnings in free servingSuggestion + safety card
    expect(byId.f62.name).toBe('ענבים');
    expect(byId.f62.name).not.toContain('חצויים');
    expect(byId.f62.servingSuggestion).toContain('לאורך לרבעים');
    expect(byId.f59.servingSuggestion).toContain('למעוך');
    expect(byId.f56.servingSuggestion).toContain('פופקורן');
    expect(byId.f64.servingSuggestion).toContain('פעם בשבוע');

    // Zero raw markdown `**` anywhere in built-in food names, servingSuggestions or foodDetailsDatabase
    const allText = JSON.stringify(initialFoods) + JSON.stringify(foodDetailsDatabase);
    expect(allText).not.toContain('**');

    // Dedicated BLW guidance checks: no non-nut food should show nut warnings!
    const nutFoodIds = new Set(['f25', 'f45', 'f46', 'f47', 'f48', 'f49']);
    for (const food of initialFoods) {
      const blw = getBlwGuidance(food, getScientificDetails(food));
      if (!nutFoodIds.has(food.id)) {
        expect(blw.age6m + ' ' + blw.age9m, `non-nut BLW text for ${food.id}`).not.toContain('אגוז');
      }
    }
    // Bamba, cow's milk, yogurt, white cheese, fish, salmon, tofu all get tailored BLW text
    expect(getBlwGuidance(byId.f50, getScientificDetails(byId.f50)).age6m).toContain('במבה מומסת');
    expect(getBlwGuidance(byId.f28, getScientificDetails(byId.f28)).age6m).toContain('כמשקה מתחת לגיל שנה');
    expect(getBlwGuidance(byId.f35, getScientificDetails(byId.f35)).age6m).not.toContain('מדוללת');
    expect(getBlwGuidance(byId.f27, getScientificDetails(byId.f27)).age6m).toContain('עצם');
    expect(getBlwGuidance(byId.f41, getScientificDetails(byId.f41)).age6m).toContain('טופו');
  });

  it('supports new Hebrew synonyms for breads, iron, berries and herbs', () => {
    const breadIds = initialFoods.filter(f => matchesFoodSearch(f, 'טוסט')).map(f => f.id);
    expect(breadIds).toContain('f51');

    const ironIds = initialFoods.filter(f => matchesFoodSearch(f, 'ברזל')).map(f => f.id);
    expect(ironIds).toEqual(expect.arrayContaining(['f20', 'f21', 'f64', 'f65']));
    // Spinach is intentionally NOT counted as an iron powerhouse due to oxalates
    expect(ironIds).not.toContain('f36');

    const berryIds = initialFoods.filter(f => matchesFoodSearch(f, 'פירות יער')).map(f => f.id);
    expect(berryIds).toEqual(expect.arrayContaining(['f38', 'f59']));

    const herbIds = initialFoods.filter(f => matchesFoodSearch(f, 'עשבי תיבול')).map(f => f.id);
    expect(herbIds).toEqual(expect.arrayContaining(['s6', 's7', 's8', 's10']));
  });
});

describe('Sprint 3 — Feeding style, textures & self-feeding skills (sanitization + LWW cloud sync)', () => {
  it('sanitizes feedingStyle, textureMilestones and eatingSkills and drops invalid keys', () => {
    expect(TEXTURE_MILESTONES).toHaveLength(5);
    expect(EATING_SKILLS).toHaveLength(5);

    const t1 = 1_790_000_001_000;
    const t2 = 1_790_000_002_000;
    const sanitized = sanitizeImportedProfile(
      {
        id: 'p1',
        name: 'נועה',
        feedingStyle: 'blw',
        textureMilestones: {
          smooth_puree: { achieved: true, at: t1 },
          bogus_key: { achieved: true, at: t1 },
        },
        eatingSkills: {
          open_cup: { achieved: true, at: t2 },
          pincer_grasp: { achieved: 'yes', at: t2 }, // invalid non-boolean
        },
        foods: [],
      },
      initialFoods
    );

    expect(sanitized).not.toBeNull();
    expect(sanitized!.feedingStyle).toBe('blw');
    expect(sanitized!.textureMilestones).toEqual({ smooth_puree: { achieved: true, at: t1 } });
    expect(sanitized!.eatingSkills).toEqual({ open_cup: { achieved: true, at: t2 } });
  });

  it('merges feedingStyle by metaUpdatedAt and texture/skill milestones LWW per key (un-tick propagates)', () => {
    const baseTs = 1_790_000_000_000;
    const profileA = makeProfile({
      feedingStyle: 'purees',
      metaUpdatedAt: baseTs + 1000,
      textureMilestones: {
        smooth_puree: { achieved: true, at: baseTs + 1000 },
        soft_strips_blw: { achieved: true, at: baseTs + 1000 },
      },
      eatingSkills: {
        open_cup: { achieved: true, at: baseTs + 1500 },
      },
    });
    const profileB = makeProfile({
      feedingStyle: 'blw',
      metaUpdatedAt: baseTs + 2000,
      textureMilestones: {
        smooth_puree: { achieved: true, at: baseTs + 1000 },
        soft_strips_blw: { achieved: false, at: baseTs + 2500 }, // un-ticked later on device B!
      },
      eatingSkills: {
        open_cup: { achieved: false, at: baseTs + 1200 }, // older un-tick loses to +1500
        pincer_grasp: { achieved: true, at: baseTs + 3000 },
      },
    });

    const cloudA = toCloudProfile(profileA);
    const cloudB = toCloudProfile(profileB);
    const mergedAB = mergeCloudProfiles(cloudA, cloudB);
    const mergedBA = mergeCloudProfiles(cloudB, cloudA);

    expect(mergedAB).toEqual(mergedBA);
    expect(mergedAB.feedingStyle).toBe('blw');
    expect(mergedAB.textureMilestones?.soft_strips_blw).toEqual({ achieved: false, at: baseTs + 2500 });
    expect(mergedAB.eatingSkills?.open_cup).toEqual({ achieved: true, at: baseTs + 1500 });
    expect(mergedAB.eatingSkills?.pincer_grasp).toEqual({ achieved: true, at: baseTs + 3000 });

    const hydrated = fromCloudProfile(mergedAB);
    expect(hydrated.feedingStyle).toBe('blw');
    expect(hydrated.textureMilestones?.soft_strips_blw?.achieved).toBe(false);
    expect(hydrated.eatingSkills?.pincer_grasp?.achieved).toBe(true);
  });
});

describe('Sprint 3 — Sprint 2 review carry-over polish', () => {
  it('preserves existing local photos when restoring a partial backup on the same device', () => {
    const localPhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==';
    const backupPhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAA==';

    const current = makeProfile({
      foods: cloneFoods().map(f =>
        f.id === 'f1'
          ? {
              ...f,
              attempts: [
                makeAttempt({ id: 'att-omitted', photo: localPhoto }),
                makeAttempt({ id: 'att-included', photo: localPhoto }),
              ],
            }
          : f
      ),
    });

    const restoredPartial = makeProfile({
      foods: cloneFoods().map(f =>
        f.id === 'f1'
          ? {
              ...f,
              attempts: [
                makeAttempt({ id: 'att-omitted' }), // photo omitted in partial ZIP
                makeAttempt({ id: 'att-included', photo: backupPhoto }),
              ],
            }
          : f
      ),
    });

    const merged = preserveLocalPhotosOnRestore([restoredPartial], [current]);
    const f1 = merged[0].foods.find(f => f.id === 'f1')!;
    expect(f1.attempts.find(a => a.id === 'att-omitted')?.photo).toBe(localPhoto);
    expect(f1.attempts.find(a => a.id === 'att-included')?.photo).toBe(backupPhoto);
  });

  it('sets omittedReason="invalid-photo" when an attempt carries a malformed photo string', () => {
    const profile = makeProfile({
      foods: cloneFoods().map(f =>
        f.id === 'f1' ? { ...f, attempts: [makeAttempt({ id: 'att-bad', photo: 'not-a-valid-data-url' })] } : f
      ),
    });
    const res = buildBackupZipResult([profile], profile.id);
    expect(res.omittedPhotos).toBe(1);
    expect(res.omittedReason).toBe('invalid-photo');
  });
});

describe('Sprint 3 — Verified 1200x750 studio food photos & credits.json', () => {
  it('lists all Wave 1 verified studio images in credits.json with valid <200KB JPEGs on disk', () => {
    const creditsPath = resolve('public', 'images', 'credits.json');
    expect(existsSync(creditsPath)).toBe(true);
    const credits = JSON.parse(readFileSync(creditsPath, 'utf-8')) as {
      images: Record<string, { safetyReviewed: boolean; dimensions: string }>;
    };
    const entries = Object.entries(credits.images);
    expect(entries.length).toBeGreaterThanOrEqual(14);

    for (const [fileName, meta] of entries) {
      expect(meta.safetyReviewed, `${fileName} safetyReviewed`).toBe(true);
      expect(meta.dimensions, `${fileName} dimensions`).toBe('1200x750');
      const filePath = resolve('public', 'images', fileName);
      expect(existsSync(filePath), `${fileName} exists`).toBe(true);
      const stat = statSync(filePath);
      expect(stat.size, `${fileName} under 200KB`).toBeLessThan(200 * 1024);
      const header = readFileSync(filePath).subarray(0, 3);
      expect([header[0], header[1], header[2]]).toEqual([0xff, 0xd8, 0xff]);
    }
  });
});
