import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  getDailyRecommendation,
  getRankedDailyRecommendations,
  hasRecentNewAllergen,
  NEW_ALLERGEN_SPACING_DAYS,
} from '../utils/recommendations';
import { extractAttemptSymptomsAndNotes } from '../data/symptoms';
import { attemptNoteText } from '../utils/exportUtils';
import { getBabyAge } from '../utils/babyUtils';
import { getProgressStats } from '../utils/insights';
import { sanitizeImportedProfile } from '../utils/security';
import { fromCloudProfile, mergeCloudProfiles, toCloudProfile } from '../cloud/model';
import { initialFoods } from '../data';
import type { Profile } from '../types';
import { attempt, food } from './helpers';

const TODAY = '2026-12-13';

beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 13, 10, 0, 0));
});
afterAll(() => {
  vi.useRealTimers();
});

describe('smart daily recommendation engine', () => {
  const sweetPotato = food('f1', [], { category: 'ירקות', recommendedPhase: 1 });
  const carrot = food('f2', [], { category: 'ירקות', recommendedPhase: 1 });
  const apple = food('f11', [], { category: 'פירות', recommendedPhase: 1 });
  const peanut = food('f25', [], { category: 'אלרגנים', isAllergen: true, recommendedPhase: 1 });
  const egg = food('f26', [], { category: 'אלרגנים', isAllergen: true, recommendedPhase: 1 });
  const broccoli = food('f6', [], { category: 'ירקות', recommendedPhase: 2 });

  it('skips allergens when allergy risk is reported and doctor has not approved yet', () => {
    const list = getRankedDailyRecommendations({
      foods: [peanut, egg, sweetPotato],
      recommendedStage: 1,
      today: TODAY,
      allergyRisk: { eczema: true },
      allergyRiskDoctorApproved: false,
    });
    expect(list.map(f => f.id)).toEqual(['f1']);
  });

  it('allows allergens once the parent confirms doctor approval', () => {
    const list = getRankedDailyRecommendations({
      foods: [peanut, sweetPotato],
      recommendedStage: 1,
      today: TODAY,
      allergyRisk: { eczema: true },
      allergyRiskDoctorApproved: true,
    });
    expect(list.map(f => f.id)).toEqual(['f25', 'f1']);
  });

  it('enforces a 3-day gap before recommending another new allergen', () => {
    const eggStartedYesterday = food('f26', [attempt('אהב/ה', '2026-12-12')], {
      category: 'אלרגנים',
      isAllergen: true,
      recommendedPhase: 1,
      status: 'בתהליך',
    });
    expect(NEW_ALLERGEN_SPACING_DAYS).toBe(3);
    expect(hasRecentNewAllergen([eggStartedYesterday, peanut], TODAY)).toBe(true);

    const list = getRankedDailyRecommendations({
      foods: [peanut, eggStartedYesterday, apple],
      recommendedStage: 1,
      today: TODAY,
    });
    // Untried peanut is blocked, while already-started egg (not eaten today) and apple are allowed.
    expect(list.map(f => f.id)).not.toContain('f25');
    expect(list.map(f => f.id)).toContain('f26');
    expect(list.map(f => f.id)).toContain('f11');

    // Once 3 days have passed since egg's first exposure, a new allergen can be recommended again.
    const eggStarted3DaysAgo = food('f26', [attempt('אהב/ה', '2026-12-10')], {
      category: 'אלרגנים',
      isAllergen: true,
      recommendedPhase: 1,
      status: 'בתהליך',
    });
    expect(hasRecentNewAllergen([eggStarted3DaysAgo, peanut], TODAY)).toBe(false);
    const unlocked = getRankedDailyRecommendations({
      foods: [peanut, eggStarted3DaysAgo, apple],
      recommendedStage: 1,
      today: TODAY,
    });
    expect(unlocked.map(f => f.id)).toContain('f25');
  });

  it('never recommends a food already logged today, completed, or with a reaction', () => {
    const eatenToday = food('f1', [attempt('אהב/ה', TODAY)], { category: 'ירקות', status: 'בתהליך' });
    const done = food('f2', [attempt('אהב/ה', '2026-12-10'), attempt('אהב/ה', '2026-12-11'), attempt('אהב/ה', '2026-12-12')], {
      category: 'ירקות',
      status: 'הושלם',
    });
    const allergic = food('f25', [attempt('תגובה אלרגית', '2026-12-01')], {
      category: 'אלרגנים',
      isAllergen: true,
      status: 'רגישות/תגובה',
    });

    const list = getRankedDailyRecommendations({
      foods: [eatenToday, done, allergic, apple],
      recommendedStage: 1,
      today: TODAY,
    });
    expect(list.map(f => f.id)).toEqual(['f11']);
  });

  it('diversifies categories compared to the most recently logged taste', () => {
    const recentVeggie = food('f1', [attempt('אהב/ה', '2026-12-12')], {
      category: 'ירקות',
      recommendedPhase: 1,
      status: 'הושלם',
    });
    const list = getRankedDailyRecommendations({
      foods: [recentVeggie, carrot, apple, broccoli],
      recommendedStage: 1,
      today: TODAY,
    });
    // Apple (different category, stage 1) comes before carrot (same category, stage 1) and broccoli (stage 2).
    expect(list.map(f => f.id)).toEqual(['f11', 'f2', 'f6']);
  });

  it('supports skipping suggestions ("suggest another") and wraps around', () => {
    const foods = [sweetPotato, apple];
    expect(getDailyRecommendation({ foods, recommendedStage: 1, today: TODAY })?.id).toBe('f1');
    expect(getDailyRecommendation({ foods, recommendedStage: 1, today: TODAY, skippedIds: new Set(['f1']) })?.id).toBe('f11');
    expect(getDailyRecommendation({ foods, recommendedStage: 1, today: TODAY, skippedIds: new Set(['f1', 'f11']) })?.id).toBe('f1');
  });
});

describe('separated symptoms and free-text notes', () => {
  it('preserves commas in free-text notes when symptoms are stored separately', () => {
    const entry = {
      notes: 'אכל בבוקר, אחרי חצי שעה נרגע, חזר לשחק',
      reactionDetails: { symptoms: ['פריחה סביב הפה', 'אי שקט'], severity: 'mild' as const, onsetMinutes: 20 },
    };
    expect(extractAttemptSymptomsAndNotes(entry)).toEqual({
      symptoms: ['פריחה סביב הפה', 'אי שקט'],
      notes: 'אכל בבוקר, אחרי חצי שעה נרגע, חזר לשחק',
    });
    expect(attemptNoteText(entry)).toBe(
      'חומרה: קלה · הופעה: 15–30 דקות · פריחה סביב הפה, אי שקט · אכל בבוקר, אחרי חצי שעה נרגע, חזר לשחק'
    );
  });

  it('cleanly migrates legacy comma-concatenated symptom notes without duplicating them', () => {
    const legacy = {
      notes: 'הקאה, פריחה סביב הפה, נבדק אצל רופא',
      reactionDetails: { symptoms: ['הקאה', 'פריחה סביב הפה'], severity: 'moderate' as const, onsetMinutes: 45 },
    };
    expect(extractAttemptSymptomsAndNotes(legacy)).toEqual({
      symptoms: ['הקאה', 'פריחה סביב הפה'],
      notes: 'נבדק אצל רופא',
    });
    expect(attemptNoteText(legacy)).toBe(
      'חומרה: בינונית · הופעה: 30–60 דקות · הקאה, פריחה סביב הפה · נבדק אצל רופא'
    );
  });

  it('extracts symptoms from very old entries without reactionDetails', () => {
    const veryOld = { notes: 'פריחה סביב הפה, נעלם תוך שעה' };
    expect(extractAttemptSymptomsAndNotes(veryOld)).toEqual({
      symptoms: ['פריחה סביב הפה'],
      notes: 'נעלם תוך שעה',
    });
  });
});

describe('gendered baby age and unified progress stats', () => {
  it('adapts getBabyAge wording to boy, girl, and neutral', () => {
    expect(getBabyAge('2026-06-13', 'boy')).toBe('בן 6 חודשים');
    expect(getBabyAge('2026-06-13', 'girl')).toBe('בת 6 חודשים');
    expect(getBabyAge('2026-06-13')).toBe('בן/בת 6 חודשים');
    expect(getBabyAge(TODAY, 'boy')).toBe('נולד היום!');
    expect(getBabyAge(TODAY, 'girl')).toBe('נולדה היום!');
    expect(getBabyAge(TODAY)).toBe('נולד/ה היום!');
  });

  it('computes one consistent progress percentage and counts', () => {
    const foods = [
      food('f1', [attempt('אהב/ה'), attempt('אהב/ה'), attempt('אהב/ה')], { status: 'הושלם' }),
      food('f2', [attempt('אהב/ה')], { status: 'בתהליך' }),
      food('f3', [attempt('תגובה אלרגית')], { status: 'רגישות/תגובה' }),
      food('f4', [], { status: 'נעול' }),
    ];
    expect(getProgressStats(foods)).toEqual({
      total: 4,
      tried: 3,
      completed: 1,
      inProgress: 1,
      sensitive: 1,
      completedPct: 25,
      triedPct: 75,
    });
  });

  it('sanitizes and syncs allergyRiskDoctorApproved across devices', () => {
    const sanitized = sanitizeImportedProfile(
      { name: 'נועה', allergyRisk: { eczema: true }, allergyRiskDoctorApproved: true, foods: [] },
      initialFoods
    );
    expect(sanitized?.allergyRiskDoctorApproved).toBe(true);

    const local: Profile = {
      id: 'p1',
      name: 'נועה',
      allergyRisk: { eczema: true },
      allergyRiskDoctorApproved: true,
      metaUpdatedAt: 2000,
      foods: initialFoods.map(f => ({ ...f, attempts: [] })),
    };
    const cloud = toCloudProfile(local);
    expect(cloud.allergyRiskDoctorApproved).toBe(true);
    expect(fromCloudProfile(cloud).allergyRiskDoctorApproved).toBe(true);

    const older = toCloudProfile({ ...local, allergyRiskDoctorApproved: undefined, metaUpdatedAt: 1000 });
    expect(mergeCloudProfiles(older, cloud).allergyRiskDoctorApproved).toBe(true);
  });
});
