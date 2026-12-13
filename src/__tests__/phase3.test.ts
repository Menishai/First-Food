import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getFeedingBirthDate, usesCorrectedAge, daysBetween, getLocalTimeString } from '../utils/babyUtils';
import {
  ALLERGEN_UPKEEP_DAYS,
  getAllergenUpkeep,
  getLastEatenDate,
  getRecentFoods,
  getSupplementPlan,
  shouldShowSupplements,
} from '../utils/insights';
import { sanitizeImportedProfile } from '../utils/security';
import { attemptNoteText } from '../utils/exportUtils';
import { formatReactionDetails, REACTION_ONSETS } from '../data/symptoms';
import { initialFoods } from '../data';
import { hashToNav, navToHash } from '../utils/navigation';
import type { Profile } from '../types';
import { attempt, food } from './helpers';

// "Today" for every test in this file: 13 Dec 2026, local time.
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 13, 10, 0, 0));
});
afterAll(() => {
  vi.useRealTimers();
});

describe('corrected age for babies born early', () => {
  it('moves the feeding birth date to the due date', () => {
    // Born at 32 weeks → 8 weeks (56 days) early.
    expect(getFeedingBirthDate('2026-06-01', 32)).toBe('2026-07-27');
    expect(usesCorrectedAge('2026-06-01', 32)).toBe(true);
  });

  it('leaves term babies and unknown weeks alone', () => {
    expect(getFeedingBirthDate('2026-06-01', 38)).toBe('2026-06-01');
    expect(getFeedingBirthDate('2026-06-01', 37)).toBe('2026-06-01');
    expect(getFeedingBirthDate('2026-06-01', undefined)).toBe('2026-06-01');
    expect(usesCorrectedAge('2026-06-01', undefined)).toBe(false);
    expect(getFeedingBirthDate(undefined, 30)).toBeUndefined();
  });

  it('stops correcting at 24 months of chronological age', () => {
    expect(getFeedingBirthDate('2024-06-01', 30)).toBe('2024-06-01');
  });
});

describe('date helpers', () => {
  it('counts whole days between local dates', () => {
    expect(daysBetween('2026-12-01', '2026-12-13')).toBe(12);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2); // across the DST change
  });

  it('formats the local time as HH:MM', () => {
    expect(getLocalTimeString(new Date(2026, 0, 1, 7, 5))).toBe('07:05');
  });
});

describe('allergen upkeep', () => {
  const egg = food('egg', [attempt('אהב/ה', '2026-12-01'), attempt('סירב/ה', '2026-12-12')], {
    isAllergen: true,
    status: 'בתהליך',
  });
  const peanut = food('peanut', [attempt('ניטרלי', '2026-12-10')], { isAllergen: true, status: 'בתהליך' });
  const fish = food('fish', [attempt('תגובה אלרגית', '2026-12-01')], { isAllergen: true, status: 'רגישות/תגובה' });
  const sesame = food('sesame', [attempt('סירב/ה', '2026-11-01')], { isAllergen: true, status: 'בתהליך' });
  const carrot = food('carrot', [attempt('אהב/ה', '2026-11-01')]);

  it('ignores refusals when finding the last eaten date', () => {
    expect(getLastEatenDate(egg)).toBe('2026-12-01');
    expect(getLastEatenDate(sesame)).toBeNull();
  });

  it('lists introduced allergens, longest gap first, and flags the due ones', () => {
    const items = getAllergenUpkeep([carrot, peanut, fish, sesame, egg], '2026-12-13');
    expect(items.map(i => i.food.id)).toEqual(['egg', 'peanut']);
    expect(items[0]).toMatchObject({ lastEaten: '2026-12-01', daysSince: 12, due: true });
    expect(items[1]).toMatchObject({ daysSince: 3, due: false });
    expect(ALLERGEN_UPKEEP_DAYS).toBe(7);
  });
});

describe('vitamin D and iron by age (MoH 2021)', () => {
  it('follows the age windows', () => {
    expect(getSupplementPlan('2026-10-13')).toEqual({ vitaminD: true, iron: false }); // 2 months
    expect(getSupplementPlan('2026-06-13')).toEqual({ vitaminD: true, iron: true }); // 6 months
    expect(getSupplementPlan('2025-09-13')).toEqual({ vitaminD: false, iron: true }); // 15 months
    expect(getSupplementPlan('2024-06-01')).toBeNull(); // 2.5 years
    expect(getSupplementPlan(undefined)).toBeNull();
  });

  it('can be hidden per profile', () => {
    const profile = { id: 'p', name: 'x', foods: [], birthDate: '2026-06-13' } as Profile;
    expect(shouldShowSupplements(profile)).toBe(true);
    expect(shouldShowSupplements({ ...profile, supplementsHidden: true })).toBe(false);
  });
});

describe('recent foods for quick logging', () => {
  it('orders by the latest attempt and skips untried foods', () => {
    const list = getRecentFoods([
      food('a', [attempt('אהב/ה', '2026-12-01')]),
      food('b'),
      food('c', [attempt('אהב/ה', '2026-11-01'), attempt('אהב/ה', '2026-12-12')]),
    ]);
    expect(list.map(f => f.id)).toEqual(['c', 'a']);
  });
});

describe('sanitizing the new profile fields', () => {
  const raw = {
    name: 'נועה',
    gestationalWeeks: 33,
    allergyRisk: { eczema: true, foodAllergy: 'yes', familyHistory: false },
    supplementLog: {
      '2026-12-12': { vitaminD: true, iron: 'x' },
      '2026-12-13': { iron: true },
      'not-a-date': { vitaminD: true },
      '2026-12-11': { vitaminD: false },
    },
    supplementsHidden: true,
    foods: [
      {
        id: 'f1',
        attempts: [
          {
            id: 'x1',
            date: '2026-12-12',
            time: '08:30',
            amount: 'טעימה',
            reaction: 'תגובה אלרגית',
            reactionDetails: { symptoms: ['הקאה', 5], severity: 'severe', onsetMinutes: 20 },
          },
          { id: 'x2', date: '2026-12-11', time: '25:00', amount: 'טעימה', reaction: 'אהב/ה', reactionDetails: { severity: 'awful' } },
        ],
      },
    ],
  };

  it('keeps valid values and drops the rest', () => {
    const profile = sanitizeImportedProfile(raw, initialFoods);
    expect(profile).not.toBeNull();
    expect(profile!.gestationalWeeks).toBe(33);
    expect(profile!.allergyRisk).toEqual({ eczema: true });
    expect(profile!.supplementLog).toEqual({ '2026-12-12': { vitaminD: true }, '2026-12-13': { iron: true } });
    expect(profile!.supplementsHidden).toBe(true);

    const attempts = profile!.foods.find(f => f.id === 'f1')!.attempts;
    expect(attempts[0]).toMatchObject({
      time: '08:30',
      reactionDetails: { symptoms: ['הקאה'], severity: 'severe', onsetMinutes: 20 },
    });
    expect(attempts[1].time).toBeUndefined();
    expect(attempts[1].reactionDetails).toBeUndefined();
  });

  it('rejects impossible gestational ages', () => {
    expect(sanitizeImportedProfile({ ...raw, gestationalWeeks: 50 }, initialFoods)!.gestationalWeeks).toBeUndefined();
    expect(sanitizeImportedProfile({ ...raw, gestationalWeeks: 33.5 }, initialFoods)!.gestationalWeeks).toBeUndefined();
  });
});

describe('reaction details in reports', () => {
  it('describes severity and onset without repeating symptoms', () => {
    const details = { symptoms: ['הקאה'], severity: 'moderate' as const, onsetMinutes: 20 };
    expect(formatReactionDetails(details)).toBe('חומרה: בינונית · הופעה: 15–30 דקות · הקאה');
    expect(attemptNoteText({ notes: 'הקאה', reactionDetails: details })).toBe(
      'חומרה: בינונית · הופעה: 15–30 דקות · הקאה'
    );
    expect(attemptNoteText({ notes: 'אכל יפה' })).toBe('אכל יפה');
    expect(attemptNoteText({})).toBe('');
  });

  it('offers onset values the sanitizer accepts', () => {
    for (const o of REACTION_ONSETS) expect(o.minutes).toBeLessThanOrEqual(72 * 60);
  });
});

describe('built-in allergen tags', () => {
  it('tags every built-in allergen with its group', () => {
    const untagged = initialFoods.filter(f => f.isAllergen && !f.allergenGroup).map(f => f.id);
    expect(untagged).toEqual([]);
  });

  it('lists each tree nut separately', () => {
    const groups = new Set(initialFoods.map(f => f.allergenGroup).filter(Boolean));
    for (const g of ['almond', 'walnut', 'cashew', 'pistachio', 'hazelnut']) expect(groups.has(g as never)).toBe(true);
  });
});

describe('quick-log route', () => {
  it('round-trips through the URL hash', () => {
    const state = { tab: 'foods' as const, foodId: null, overlay: 'quick-log' as const };
    expect(navToHash(state)).toBe('#/foods/quick-log');
    expect(hashToNav('#/foods/quick-log')).toEqual(state);
  });
});
