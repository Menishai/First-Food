import { describe, expect, it } from 'vitest';
import { allergenExposureGrid, buildDoctorReport, weeklyNewFoods } from '../reports/doctorReport';
import { choosePageBreaks } from '../reports/pdf';
import { isPremiumGuideFood, PREMIUM_GUIDE_FOOD_IDS } from '../premium/config';
import { dataUrlToBlob, safeFileName } from '../native/files';
import { initialFoods } from '../data';
import { foodDetailsDatabase } from '../data/foodDetails';
import type { Attempt, FoodItem } from '../types';

const TODAY = '2026-12-13';
const att = (id: string, date: string, reaction: Attempt['reaction'] = 'אהב/ה', extra: Partial<Attempt> = {}): Attempt => ({
  id,
  date,
  amount: 'טעימה',
  reaction,
  ...extra,
});
const withAttempts = (map: Record<string, Attempt[]>): FoodItem[] =>
  initialFoods.map(f => {
    const attempts = map[f.id] ?? [];
    const eaten = attempts.filter(a => a.reaction !== 'סירב/ה' && a.reaction !== 'תגובה אלרגית').length;
    const status = attempts.some(a => a.reaction === 'תגובה אלרגית')
      ? 'רגישות/תגובה'
      : eaten >= 3
        ? 'הושלם'
        : attempts.length
          ? 'בתהליך'
          : 'נעול';
    return { ...f, attempts, status } as FoodItem;
  });

const profile = { name: 'נועה', birthDate: '2026-06-01', supplementLog: { '2026-12-12': { vitaminD: true } } };

describe('doctor report', () => {
  const foods = withAttempts({
    f1: [att('a1', '2026-12-12'), att('a2', '2026-10-01')],
    f26: [att('e1', '2026-12-10'), att('e2', '2026-12-11', 'תגובה אלרגית', { notes: 'פריחה סביב הפה' })],
    f25: [att('p1', '2026-12-01', 'סירב/ה')],
  });

  it('basic: reactions, allergens, summary and the last 14 days only', () => {
    const { body, fileName } = buildDoctorReport({ profile, foods, detailed: false, today: TODAY });
    expect(body).toContain('דו"ח בסיסי');
    expect(body).toContain('חשד לתגובה (1)');
    expect(body).toContain('פריחה סביב הפה');
    expect(body).toContain('12/12/2026');
    expect(body).not.toContain('01/10/2026'); // older than 14 days
    expect(body).not.toContain('<svg');
    expect(body).toContain('בדו"ח המפורט');
    expect(fileName.endsWith('.pdf')).toBe(true);
  });

  it('detailed: adds charts, supplements, every food and the full log', () => {
    const { body } = buildDoctorReport({ profile, foods, detailed: true, today: TODAY });
    expect(body).toContain('דו"ח מפורט');
    expect(body.match(/<svg/g)?.length).toBe(2);
    expect(body).toContain('01/10/2026');
    expect(body).toContain('ויטמין D: סומן ב-1 מתוך 30');
    expect(body).toContain('כל המזונות שנוסו (3)');
  });

  it('escapes names typed by parents', () => {
    const custom: FoodItem = {
      id: 'custom-x',
      name: '<img src=x onerror=alert(1)>',
      icon: '🍲',
      category: 'ירקות',
      isAllergen: false,
      status: 'בתהליך',
      attempts: [att('c1', '2026-12-12')],
    };
    const { body } = buildDoctorReport({ profile: { name: '<b>x</b>' }, foods: [custom], detailed: true, today: TODAY });
    expect(body).not.toContain('<img src=x');
    expect(body).not.toContain('<b>x</b>');
    expect(body).toContain('&lt;img');
  });

  it('counts new foods per week, newest first', () => {
    const counts = weeklyNewFoods(foods, TODAY);
    expect(counts).toHaveLength(12);
    expect(counts[0]).toBe(1); // egg, first tasted 10 Dec
    expect(counts[1]).toBe(1); // peanut butter, 1 Dec
    expect(counts[10]).toBe(1); // sweet potato, first tasted 1 Oct
    expect(counts.reduce((a, b) => a + b, 0)).toBe(3);
  });

  it('marks allergen days, with a reaction outranking an eaten taste', () => {
    const grid = allergenExposureGrid(foods, TODAY);
    const egg = grid.find(r => r.name === 'ביצה')!;
    expect(egg.marks[2]).toBe('reaction'); // 11 Dec
    expect(egg.marks[3]).toBe('eaten'); // 10 Dec
    const peanut = grid.find(r => r.name.startsWith('בוטנים'))!;
    expect(peanut.marks[12]).toBe('refused');
    expect(grid.some(r => r.name === 'שקדים')).toBe(false);
  });
});

describe('PDF page breaks', () => {
  it('breaks at the last row boundary that fits', () => {
    expect(choosePageBreaks(2500, [300, 900, 1050, 1300, 2000, 2400], 1063)).toEqual([1050, 2000]);
  });

  it('cuts at the page limit when nothing fits', () => {
    expect(choosePageBreaks(2000, [100], 1000)).toEqual([1000]);
  });

  it('does not break a short report', () => {
    expect(choosePageBreaks(800, [200, 400], 1063)).toEqual([]);
  });
});

describe('Premium food guides', () => {
  it('lock only a few advanced, non-allergen foods', () => {
    const byId = new Map(initialFoods.map(f => [f.id, f]));
    expect(isPremiumGuideFood(byId.get('f16')!)).toBe(true); // mango (stage 2 Premium)
    expect(isPremiumGuideFood(byId.get('f6')!)).toBe(false); // broccoli (opened to free)
    expect(isPremiumGuideFood(byId.get('f38')!)).toBe(false); // strawberry (cutting safety, opened to free)
    expect(isPremiumGuideFood(byId.get('f1')!)).toBe(false); // sweet potato, first stage
    expect(isPremiumGuideFood(byId.get('f26')!)).toBe(false); // egg, allergen
    expect(isPremiumGuideFood(byId.get('f19')!)).toBe(false); // chicken, iron
    for (const id of PREMIUM_GUIDE_FOOD_IDS) {
      const food = byId.get(id)!;
      expect(food, id).toBeDefined();
      expect(food.isAllergen).toBe(false);
      expect(food.recommendedPhase).not.toBe(1);
      // Every Premium-locked guide must still expose its quick serving/choking safety guidance for free.
      expect(food.servingSuggestion?.trim().length, `free servingSuggestion for ${id}`).toBeGreaterThan(10);
      const details = foodDetailsDatabase[id];
      expect(details?.safety.overview.trim().length, `free safety overview for ${id}`).toBeGreaterThan(10);
      expect(details?.safety.tips.length, `free safety tips for ${id}`).toBeGreaterThan(0);
    }
  });
});

describe('files', () => {
  it('decodes data URLs without fetch', async () => {
    const blob = dataUrlToBlob('data:text/plain;base64,' + btoa('hello'));
    expect(blob.type).toBe('text/plain');
    expect(await blob.text()).toBe('hello');
  });

  it('keeps Hebrew file names and drops unsafe characters', () => {
    expect(safeFileName('דוח לרופא: נועה/12.pdf')).toBe('דוח לרופא_ נועה_12.pdf');
  });
});
