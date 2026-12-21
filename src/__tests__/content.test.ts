import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { initialFoods } from '../data';
import { foodDetailsDatabase } from '../data/foodDetails';
import { REACTION_SYMPTOMS, SEVERE_REACTION_SYMPTOMS } from '../data/symptoms';
import { reactionLabel } from '../utils/gender';

describe('built-in content', () => {
  it('has details and a photo file for every food', () => {
    for (const f of initialFoods) {
      expect(foodDetailsDatabase[f.id], `details for ${f.id}`).toBeDefined();
      expect(f.image, `image path for ${f.id}`).toBeTruthy();
      expect(existsSync(resolve('public', f.image!.replace(/^\//, ''))), `image ${f.image}`).toBe(true);
    }
  });

  it('offers yogurt and white cheese from stage 1 (MoH 2021)', () => {
    const byId = Object.fromEntries(initialFoods.map(f => [f.id, f]));
    expect(byId.f35.recommendedPhase).toBe(1);
    expect(byId.f40.recommendedPhase).toBe(1);
  });

  it('never claims dairy must wait until 9 months', () => {
    const text = JSON.stringify(initialFoods) + JSON.stringify(foodDetailsDatabase);
    expect(text).not.toMatch(/מוצרי חלב[^.]{0,40}9 חודשים/);
  });

  it('keeps symptom names comma-free and severe signs in the list', () => {
    for (const s of REACTION_SYMPTOMS) expect(s).not.toContain(',');
    for (const s of SEVERE_REACTION_SYMPTOMS) expect(REACTION_SYMPTOMS as readonly string[]).toContain(s);
  });
});

describe('Hebrew gender', () => {
  it('renders reactions for boys, girls and neutral', () => {
    expect(reactionLabel('אהב/ה', 'boy')).toBe('אהב');
    expect(reactionLabel('אהב/ה', 'girl')).toBe('אהבה');
    expect(reactionLabel('סירב/ה', undefined)).toBe('סירב/ה');
  });
});
