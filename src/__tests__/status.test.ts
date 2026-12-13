import { describe, expect, it } from 'vitest';
import { calculateFoodStatusSafe, countEatenExposures, mergeProfileFoods } from '../utils/security';
import { attempt, food } from './helpers';

describe('calculateFoodStatusSafe', () => {
  it('is untried with no attempts', () => {
    expect(calculateFoodStatusSafe([])).toBe('נעול');
  });

  it('never marks a food done from refusals alone', () => {
    const refusals = [1, 2, 3, 4, 5].map(() => attempt('סירב/ה'));
    expect(countEatenExposures(refusals)).toBe(0);
    expect(calculateFoodStatusSafe(refusals)).toBe('בתהליך');
  });

  it('needs three eaten exposures', () => {
    expect(calculateFoodStatusSafe([attempt('אהב/ה'), attempt('ניטרלי'), attempt('סירב/ה')])).toBe('בתהליך');
    expect(calculateFoodStatusSafe([attempt('אהב/ה'), attempt('ניטרלי'), attempt('אהב/ה')])).toBe('הושלם');
  });

  it('flags any logged reaction, even after successful exposures', () => {
    const attempts = [attempt('אהב/ה'), attempt('אהב/ה'), attempt('אהב/ה'), attempt('תגובה אלרגית')];
    expect(calculateFoodStatusSafe(attempts)).toBe('רגישות/תגובה');
  });
});

describe('mergeProfileFoods (partner sync)', () => {
  it('keeps every local attempt and adds the partner’s new ones', () => {
    const shared = attempt('אהב/ה', '2026-12-01', 'shared');
    const local = [food('f1', [shared, attempt('אהב/ה', '2026-12-03', 'mine')])];
    const incoming = [food('f1', [shared, attempt('ניטרלי', '2026-12-02', 'theirs')])];

    const [merged] = mergeProfileFoods(local, incoming);
    expect(merged.attempts.map(a => a.id)).toEqual(['shared', 'theirs', 'mine']);
    expect(merged.status).toBe('הושלם');
  });

  it('adds custom foods that exist only on the other device', () => {
    const merged = mergeProfileFoods([food('f1')], [food('f1'), food('custom-x', [attempt('אהב/ה')])]);
    expect(merged.map(f => f.id)).toEqual(['f1', 'custom-x']);
    expect(merged[1].status).toBe('בתהליך');
  });

  it('keeps an allergen acknowledgement from either side', () => {
    const merged = mergeProfileFoods(
      [food('f26', [], { isAllergen: true })],
      [food('f26', [], { isAllergen: true, allergenWarningAcknowledged: true })]
    );
    expect(merged[0].allergenWarningAcknowledged).toBe(true);
  });

  it('never deletes local data when the incoming code is empty', () => {
    const local = [food('f1', [attempt('אהב/ה')])];
    expect(mergeProfileFoods(local, [])).toEqual(local);
  });
});
