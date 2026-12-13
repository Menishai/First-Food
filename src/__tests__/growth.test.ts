import { describe, expect, it } from 'vitest';
import {
  ageAtMeasurement,
  assessMeasurement,
  growthChartSvg,
  growthSignals,
  lmsAt,
  normalCdf,
  parseGrowthInput,
  sanitizeGrowthList,
  valueAtZ,
  zScore,
} from '../growth/growth';
import { WHO_LMS } from '../growth/whoStandards';
import { mergeCloudProfiles, toCloudProfile, fromCloudProfile } from '../cloud/model';
import { buildDoctorReport } from '../reports/doctorReport';
import { initialFoods } from '../data';
import type { GrowthMeasurement, Profile } from '../types';

const NOW = Date.UTC(2026, 11, 13, 10);

const baby = (extra: Partial<Profile> = {}): Profile => ({
  id: 'p1',
  name: 'נועה',
  sex: 'girl',
  birthDate: '2026-01-01',
  foods: initialFoods.map(f => ({ ...f, attempts: [] })),
  ...extra,
});

describe('WHO data', () => {
  it('has 25 monthly rows per table, and known medians', () => {
    for (const kind of ['weight', 'length', 'head'] as const)
      for (const sex of ['boy', 'girl'] as const) expect(WHO_LMS[kind][sex]).toHaveLength(25);
    expect(WHO_LMS.weight.boy[0]).toEqual([0.3487, 3.3464, 0.14602]);
    expect(WHO_LMS.length.girl[24]).toEqual([1, 86.4153, 0.03734]);
    expect(WHO_LMS.head.boy[12]).toEqual([1, 46.0661, 0.02789]);
  });

  it('interpolates between months', () => {
    const lms = lmsAt('length', 'boy', 0.5)!;
    expect(lms[1]).toBeCloseTo((49.8842 + 54.7244) / 2, 4);
    expect(lmsAt('weight', 'boy', 25)).toBeNull();
    expect(lmsAt('weight', 'boy', -0.1)).toBeNull();
  });
});

describe('z-scores and percentiles', () => {
  it('puts the median at the 50th percentile', () => {
    const lms = lmsAt('weight', 'boy', 0)!;
    expect(zScore('weight', lms, 3.3464)).toBeCloseTo(0, 6);
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
  });

  it('matches the WHO -2 SD value (boys, birth weight 2.5 kg)', () => {
    const lms = lmsAt('weight', 'boy', 0)!;
    expect(zScore('weight', lms, valueAtZ(lms, -2))).toBeCloseTo(-2, 6);
    // WHO's printed -2 SD (2.5 kg) is rounded; the exact value is 2.46 kg.
    expect(zScore('weight', lms, 2.5)).toBeCloseTo(-1.9, 1);
  });

  it('uses the WHO adjustment beyond 3 SD for weight', () => {
    const lms = lmsAt('weight', 'girl', 6)!;
    const sd3 = valueAtZ(lms, 3);
    const sd2 = valueAtZ(lms, 2);
    expect(zScore('weight', lms, sd3 + (sd3 - sd2))).toBeCloseTo(4, 6);
  });

  it('known percentiles', () => {
    expect(normalCdf(1.0364) * 100).toBeCloseTo(85, 1);
    expect(normalCdf(-1.8808) * 100).toBeCloseTo(3, 1);
  });
});

describe('ages', () => {
  it('uses corrected age for babies born before 37 weeks', () => {
    const p = { birthDate: '2026-01-01', gestationalWeeks: 32 };
    const age = ageAtMeasurement(p, '2026-05-01')!;
    expect(age.corrected).toBe(true);
    expect(age.months).toBeCloseTo((120 - 56) / 30.4375, 5);
    expect(ageAtMeasurement(p, '2026-01-20')).toBeNull(); // before the due date
    expect(ageAtMeasurement({ birthDate: '2026-01-01' }, '2025-12-01')).toBeNull();
  });
});

describe('input', () => {
  it('reads kilos, grams and commas', () => {
    expect(parseGrowthInput('weight', '7,25')).toBe(7.25);
    expect(parseGrowthInput('weight', '7250')).toBe(7.25);
    expect(parseGrowthInput('weight', '')).toBeUndefined();
    expect(parseGrowthInput('weight', 'abc')).toBeNull();
    expect(parseGrowthInput('length', '500')).toBeNull();
    expect(parseGrowthInput('head', '43.25')).toBe(43.3);
  });

  it('sanitises imported lists', () => {
    const list = sanitizeGrowthList([
      { id: 'a', date: '2026-03-01', weightKg: 5.1 },
      { id: 'a', date: '2026-03-02', weightKg: 5.2 }, // duplicate id
      { id: 'b', date: 'bad', weightKg: 5 },
      { id: 'c', date: '2026-04-01', weightKg: 500 }, // impossible
      { id: 'd', date: '2026-05-01', lengthCm: 63, notes: '<b>x</b>', extra: 1 },
    ]);
    expect(list?.map(m => m.id)).toEqual(['d', 'a']);
    expect(list?.[0]).toEqual({ id: 'd', date: '2026-05-01', lengthCm: 63, notes: '<b>x</b>' });
    expect(sanitizeGrowthList('nope')).toBeUndefined();
  });
});

describe('signals', () => {
  const lmsW = (m: number) => lmsAt('weight', 'girl', m)!;
  const atZ = (months: number, z: number) => Math.round(valueAtZ(lmsW(months), z) * 1000) / 1000;
  const date = (months: number) => {
    const d = new Date(2026, 0, 1);
    d.setDate(d.getDate() + Math.round(months * 30.4375));
    return d.toISOString().slice(0, 10);
  };

  it('is quiet for steady growth', () => {
    const growth: GrowthMeasurement[] = [
      { id: '1', date: date(4), weightKg: atZ(4, 0.3) },
      { id: '2', date: date(6), weightKg: atZ(6, 0.2) },
    ];
    expect(growthSignals(baby({ growth }))).toEqual([]);
  });

  it('flags values outside 3–97', () => {
    const growth: GrowthMeasurement[] = [{ id: '1', date: date(6), weightKg: atZ(6, -2.3) }];
    const s = growthSignals(baby({ growth }));
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ kind: 'weight', type: 'outside' });
  });

  it('flags a weight drop across two lines, not a rise', () => {
    const drop: GrowthMeasurement[] = [
      { id: '1', date: date(4), weightKg: atZ(4, 0.3) },
      { id: '2', date: date(6), weightKg: atZ(6, -1.5) },
    ];
    expect(growthSignals(baby({ growth: drop }))[0]).toMatchObject({ type: 'crossing' });
    const rise: GrowthMeasurement[] = [
      { id: '1', date: date(4), weightKg: atZ(4, -1.5) },
      { id: '2', date: date(6), weightKg: atZ(6, 0.3) },
    ];
    expect(growthSignals(baby({ growth: rise }))).toEqual([]);
  });

  it('needs a sex for percentiles', () => {
    const p = baby({ sex: undefined, growth: [{ id: '1', date: '2026-06-01', weightKg: 7 }] });
    expect(assessMeasurement(p, p.growth![0], 'weight')).toBeNull();
    expect(assessMeasurement({ ...p, chartSex: 'girl' }, p.growth![0], 'weight')).not.toBeNull();
  });
});

describe('chart', () => {
  it('draws curves and one dot per measurement', () => {
    const svg = growthChartSvg('weight', 'boy', [
      { months: 2, value: 5.6 },
      { months: 4, value: 7 },
    ]);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.match(/<circle/g)).toHaveLength(2);
    expect(svg).not.toMatch(/NaN|undefined/);
  });
});

describe('sync and reports', () => {
  it('merges measurements by id and honours deletions', () => {
    const a = toCloudProfile(
      baby({ growth: [{ id: 'g1', date: '2026-03-01', weightKg: 5, updatedAt: NOW - 3000 }, { id: 'g2', date: '2026-04-01', weightKg: 6, updatedAt: NOW - 3000 }] })
    );
    const b = toCloudProfile(
      baby({
        growth: [{ id: 'g1', date: '2026-03-01', weightKg: 5.2, updatedAt: NOW - 1000 }, { id: 'g3', date: '2026-05-01', headCm: 41, updatedAt: NOW - 1000 }],
        deletedGrowth: { g2: NOW - 2000 },
      })
    );
    const merged = mergeCloudProfiles(a, b, NOW);
    expect(merged.growth?.map(m => [m.id, m.weightKg ?? m.headCm])).toEqual([
      ['g3', 41],
      ['g1', 5.2],
    ]);
    expect(mergeCloudProfiles(b, a, NOW)).toEqual(merged);
    expect(fromCloudProfile(merged).growth).toHaveLength(2);
  });

  it('puts growth in both reports, charts only in the detailed one', () => {
    const growth: GrowthMeasurement[] = Array.from({ length: 5 }, (_, i) => ({
      id: `g${i}`,
      date: `2026-0${i + 2}-01`,
      weightKg: 4 + i * 0.8,
      lengthCm: 54 + i * 3,
    }));
    const profile = baby({ growth });
    const basic = buildDoctorReport({ profile, foods: profile.foods, detailed: false, today: '2026-07-01' });
    expect(basic.body).toContain('גדילה');
    expect((basic.body.match(/<tr><td>/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(basic.body).not.toContain('<circle');
    const detailed = buildDoctorReport({ profile, foods: profile.foods, detailed: true, today: '2026-07-01' });
    expect(detailed.body).toContain('<circle');
    expect(buildDoctorReport({ profile: baby(), foods: baby().foods, detailed: true, today: '2026-07-01' }).body).not.toContain('📏');
  });
});

describe('free growth limit', () => {
  it('allows 5 measurements before Premium', async () => {
    const { FREE_GROWTH_LIMIT, PAYWALL_HEADLINES } = await import('../premium/config');
    expect(FREE_GROWTH_LIMIT).toBe(5);
    expect(PAYWALL_HEADLINES.growthEntries).toContain('5');
  });
});
