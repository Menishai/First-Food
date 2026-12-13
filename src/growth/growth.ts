/**
 * Growth tracking: WHO percentiles for weight, length and head circumference
 * (birth to 24 months), gentle "worth asking" signals, and the chart drawing
 * shared by the app and the doctor's report.
 *
 * The app reports where a measurement sits on the WHO curves. It never says a
 * baby is under- or overweight; that is for the nurse or the doctor.
 */
import type { GrowthMeasurement, Profile } from '../types';
import { daysBetween, parseLocalDate, getLocalDateString, PRETERM_BEFORE_WEEKS } from '../utils/babyUtils';
import { WHO_LMS, WHO_MAX_MONTHS, type GrowthKind, type GrowthSex, type Lms } from './whoStandards';

export type { GrowthKind, GrowthSex } from './whoStandards';

export const DAYS_PER_MONTH = 30.4375;

export const GROWTH_KINDS: readonly GrowthKind[] = ['weight', 'length', 'head'];

export const GROWTH_LABELS: Record<GrowthKind, { name: string; unit: string; short: string }> = {
  weight: { name: 'משקל', unit: 'ק"ג', short: 'משקל' },
  length: { name: 'אורך', unit: 'ס"מ', short: 'אורך' },
  head: { name: 'היקף ראש', unit: 'ס"מ', short: 'ראש' },
};

/** Plausible values; anything outside is a typo. */
export const GROWTH_RANGES: Record<GrowthKind, readonly [number, number]> = {
  weight: [0.3, 40],
  length: [20, 130],
  head: [15, 60],
};

const FIELD: Record<GrowthKind, 'weightKg' | 'lengthCm' | 'headCm'> = {
  weight: 'weightKg',
  length: 'lengthCm',
  head: 'headCm',
};

export const measurementValue = (m: GrowthMeasurement, kind: GrowthKind): number | undefined => m[FIELD[kind]];

// ---------------------------------------------------------------------------
// Input

/**
 * Reads a typed value. Commas count as decimal points. Weight may be typed in
 * grams (e.g. 7250) and is converted to kilograms. Returns undefined when empty,
 * null when invalid.
 */
export const parseGrowthInput = (kind: GrowthKind, text: string): number | undefined | null => {
  const clean = text.trim().replace(',', '.');
  if (!clean) return undefined;
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  let value = Number(clean);
  if (kind === 'weight' && value >= 300) value = value / 1000;
  const [min, max] = GROWTH_RANGES[kind];
  if (!Number.isFinite(value) || value < min || value > max) return null;
  return Math.round(value * (kind === 'weight' ? 1000 : 10)) / (kind === 'weight' ? 1000 : 10);
};

export const formatGrowthValue = (kind: GrowthKind, value: number): string =>
  kind === 'weight' ? `${value.toFixed(value < 10 ? 2 : 1).replace(/\.?0+$/, '')} ${GROWTH_LABELS.weight.unit}` : `${value.toFixed(1).replace(/\.0$/, '')} ${GROWTH_LABELS[kind].unit}`;

// ---------------------------------------------------------------------------
// Sanitising (imports, backups, cloud documents)

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_MEASUREMENTS = 400;

const inRange = (kind: GrowthKind, v: unknown): number | undefined => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  const [min, max] = GROWTH_RANGES[kind];
  return v >= min && v <= max ? Math.round(v * 1000) / 1000 : undefined;
};

export const sanitizeGrowthList = (raw: unknown): GrowthMeasurement[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: GrowthMeasurement[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 80) : '';
    const date = typeof obj.date === 'string' && ISO_DATE.test(obj.date) ? obj.date : '';
    if (!id || !date || seen.has(id)) continue;
    const weightKg = inRange('weight', obj.weightKg);
    const lengthCm = inRange('length', obj.lengthCm);
    const headCm = inRange('head', obj.headCm);
    if (weightKg === undefined && lengthCm === undefined && headCm === undefined) continue;
    const notes = typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim().slice(0, 300) : undefined;
    const updatedAt =
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 1_577_836_800_000 && obj.updatedAt < 4_102_444_800_000
        ? Math.round(obj.updatedAt)
        : undefined;
    seen.add(id);
    out.push({
      id,
      date,
      ...(weightKg !== undefined ? { weightKg } : {}),
      ...(lengthCm !== undefined ? { lengthCm } : {}),
      ...(headCm !== undefined ? { headCm } : {}),
      ...(notes ? { notes } : {}),
      ...(updatedAt ? { updatedAt } : {}),
    });
  }
  out.sort(byDateDesc);
  return out.length ? out.slice(0, MAX_MEASUREMENTS) : undefined;
};

export const byDateDesc = (a: GrowthMeasurement, b: GrowthMeasurement): number =>
  a.date === b.date ? (a.id < b.id ? 1 : a.id > b.id ? -1 : 0) : a.date < b.date ? 1 : -1;

// ---------------------------------------------------------------------------
// Age

/** WHO chart to use: the baby's sex, or the one the parent picked for charts. */
export const growthSex = (profile: Pick<Profile, 'sex' | 'chartSex'>): GrowthSex | null =>
  profile.sex ?? profile.chartSex ?? null;

export interface GrowthAge {
  months: number;
  /** Age is corrected for prematurity. */
  corrected: boolean;
}

/**
 * Age at a measurement, in months. Babies born before 37 weeks use corrected
 * age (counted from the due date) until 24 months of real age, as clinics do.
 * Returns null without a birth date, or before the (corrected) birth date.
 */
export const ageAtMeasurement = (
  profile: Pick<Profile, 'birthDate' | 'gestationalWeeks'>,
  date: string
): GrowthAge | null => {
  if (!profile.birthDate || !parseLocalDate(profile.birthDate) || !parseLocalDate(date)) return null;
  const realDays = daysBetween(profile.birthDate, date);
  if (realDays < 0) return null;
  const gw = profile.gestationalWeeks;
  const corrected = Boolean(gw && gw < PRETERM_BEFORE_WEEKS && realDays / DAYS_PER_MONTH < 24);
  const days = corrected ? realDays - (40 - (gw as number)) * 7 : realDays;
  if (days < 0) return null;
  return { months: days / DAYS_PER_MONTH, corrected };
};

// ---------------------------------------------------------------------------
// WHO maths

export const lmsAt = (kind: GrowthKind, sex: GrowthSex, months: number): Lms | null => {
  if (!(months >= 0) || months > WHO_MAX_MONTHS) return null;
  const table = WHO_LMS[kind][sex];
  const i = Math.min(Math.floor(months), WHO_MAX_MONTHS - 1);
  const t = months - i;
  const [l0, m0, s0] = table[i];
  const [l1, m1, s1] = table[i + 1];
  return [l0 + (l1 - l0) * t, m0 + (m1 - m0) * t, s0 + (s1 - s0) * t];
};

export const valueAtZ = ([L, M, S]: Lms, z: number): number =>
  Math.abs(L) < 1e-9 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L);

/** WHO z-score, with WHO's adjustment beyond ±3 SD for weight (skewed distribution). */
export const zScore = (kind: GrowthKind, lms: Lms, value: number): number => {
  const [L, M, S] = lms;
  let z = Math.abs(L) < 1e-9 ? Math.log(value / M) / S : (Math.pow(value / M, L) - 1) / (L * S);
  if (kind === 'weight' && z > 3) {
    const sd3 = valueAtZ(lms, 3);
    z = 3 + (value - sd3) / (sd3 - valueAtZ(lms, 2));
  } else if (kind === 'weight' && z < -3) {
    const sd3 = valueAtZ(lms, -3);
    z = -3 + (value - sd3) / (valueAtZ(lms, -2) - sd3);
  }
  return z;
};

/** Standard normal CDF (Abramowitz & Stegun 7.1.26; error < 1e-7). */
export const normalCdf = (z: number): number => {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
};

/** The five lines drawn on clinic charts. */
export const PERCENTILE_LINES = [3, 15, 50, 85, 97] as const;
const LINE_Z: Record<(typeof PERCENTILE_LINES)[number], number> = { 3: -1.8808, 15: -1.0364, 50: 0, 85: 1.0364, 97: 1.8808 };

export interface GrowthPoint {
  kind: GrowthKind;
  value: number;
  months: number;
  corrected: boolean;
  z: number;
  percentile: number;
}

export const assessMeasurement = (
  profile: Pick<Profile, 'birthDate' | 'gestationalWeeks' | 'sex' | 'chartSex'>,
  m: GrowthMeasurement,
  kind: GrowthKind
): GrowthPoint | null => {
  const value = measurementValue(m, kind);
  const sex = growthSex(profile);
  const age = ageAtMeasurement(profile, m.date);
  if (value === undefined || !sex || !age) return null;
  const lms = lmsAt(kind, sex, age.months);
  if (!lms) return null;
  const z = zScore(kind, lms, value);
  return { kind, value, months: age.months, corrected: age.corrected, z, percentile: normalCdf(z) * 100 };
};

export const formatPercentile = (p: number): string => {
  if (p < 0.1) return 'מתחת ל-0.1';
  if (p > 99.9) return 'מעל 99.9';
  if (p < 1 || p > 99) return p.toFixed(1);
  return String(Math.round(p));
};

// ---------------------------------------------------------------------------
// Gentle signals. Wording is deliberately neutral; the clinic interprets.

export type GrowthSignal = { kind: GrowthKind; type: 'outside' | 'crossing'; text: string };

const linesBetween = (z1: number, z2: number): number => {
  const [lo, hi] = z1 < z2 ? [z1, z2] : [z2, z1];
  return PERCENTILE_LINES.filter(p => LINE_Z[p] > lo && LINE_Z[p] < hi).length;
};

/**
 * Signals for the latest measurement of each kind:
 * - outside the 3rd–97th percentile;
 * - since the previous measurement (at least 2 weeks earlier), weight or length
 *   dropped across two or more percentile lines, or head size moved across two
 *   or more lines in either direction.
 */
export const growthSignals = (
  profile: Pick<Profile, 'birthDate' | 'gestationalWeeks' | 'sex' | 'chartSex' | 'growth'>
): GrowthSignal[] => {
  const list = [...(profile.growth ?? [])].sort(byDateDesc);
  const signals: GrowthSignal[] = [];
  for (const kind of GROWTH_KINDS) {
    const withValue = list.filter(m => measurementValue(m, kind) !== undefined);
    const latest = withValue[0] ? assessMeasurement(profile, withValue[0], kind) : null;
    if (!latest) continue;
    const label = GROWTH_LABELS[kind].name;
    if (latest.percentile < 3 || latest.percentile > 97) {
      signals.push({
        kind,
        type: 'outside',
        text: `ה${label} האחרון מחוץ לטווח האחוזונים 3–97. כדאי להראות את המדידה לאחות בטיפת חלב או לרופא/ת הילדים.`,
      });
      continue;
    }
    const previous = withValue.find(m => daysBetween(m.date, withValue[0].date) >= 14);
    const prev = previous ? assessMeasurement(profile, previous, kind) : null;
    if (!prev) continue;
    const crossed = linesBetween(prev.z, latest.z);
    const dropped = latest.z < prev.z;
    if (crossed >= 2 && (kind === 'head' || dropped)) {
      signals.push({
        kind,
        type: 'crossing',
        text: `ה${label} עבר ${crossed} קווי אחוזון מאז המדידה הקודמת. כדאי להתייעץ עם האחות בטיפת חלב או עם רופא/ת הילדים.`,
      });
    }
  }
  return signals;
};

// ---------------------------------------------------------------------------
// Chart (plain SVG, used by the app and the PDF report)

export interface ChartOptions {
  width?: number;
  height?: number;
  /** Month range shown; defaults to a window around the measurements. */
  fromMonths?: number;
  toMonths?: number;
}

export const chartWindow = (points: { months: number }[]): [number, number] => {
  if (!points.length) return [0, 12];
  const last = Math.max(...points.map(p => p.months));
  const to = Math.min(WHO_MAX_MONTHS, Math.max(6, Math.ceil(last + 2)));
  const first = Math.min(...points.map(p => p.months));
  const from = to - first > 12 ? 0 : Math.max(0, Math.floor(first - 1));
  return [from, to];
};

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Growth chart as an SVG string: percentile band 15–85, lines 3/50/97, and the
 * baby's measurements. Contains numbers and fixed labels only (no user text).
 */
export const growthChartSvg = (
  kind: GrowthKind,
  sex: GrowthSex,
  points: { months: number; value: number }[],
  options: ChartOptions = {}
): string => {
  const width = options.width ?? 340;
  const height = options.height ?? 220;
  const [from, to] =
    options.fromMonths !== undefined && options.toMonths !== undefined
      ? [options.fromMonths, options.toMonths]
      : chartWindow(points);
  const pad = { l: 34, r: 26, t: 10, b: 26 };
  const plotW = width - pad.l - pad.r;
  const plotH = height - pad.t - pad.b;

  const steps = 48;
  const curve = (z: number) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const m = from + ((to - from) * i) / steps;
      const lms = lmsAt(kind, sex, m) as Lms;
      return { m, v: valueAtZ(lms, z) };
    });
  const lines = Object.fromEntries(PERCENTILE_LINES.map(p => [p, curve(LINE_Z[p])])) as Record<number, { m: number; v: number }[]>;

  const inWindow = points.filter(p => p.months >= from && p.months <= to);
  const values = [...lines[3].map(p => p.v), ...lines[97].map(p => p.v), ...inWindow.map(p => p.value)];
  const span = Math.max(...values) - Math.min(...values) || 1;
  const yMin = Math.min(...values) - span * 0.04;
  const yMax = Math.max(...values) + span * 0.04;

  const x = (m: number) => pad.l + ((m - from) / (to - from || 1)) * plotW;
  const y = (v: number) => pad.t + (1 - (v - yMin) / (yMax - yMin)) * plotH;
  const path = (pts: { m: number; v: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${r1(x(p.m))},${r1(y(p.v))}`).join('');

  const band = `${path(lines[15])}${[...lines[85]].reverse().map(p => `L${r1(x(p.m))},${r1(y(p.v))}`).join('')}Z`;

  const xStep = to - from > 12 ? 3 : to - from > 6 ? 2 : 1;
  const xTicks: number[] = [];
  for (let m = Math.ceil(from / xStep) * xStep; m <= to; m += xStep) xTicks.push(m);
  const yStepRaw = (yMax - yMin) / 5;
  const yStep = [0.5, 1, 2, 5, 10].find(s => s >= yStepRaw) ?? 10;
  const yTicks: number[] = [];
  for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) yTicks.push(Math.round(v * 10) / 10);

  const grid = [
    ...xTicks.map(m => `<line x1="${r1(x(m))}" y1="${pad.t}" x2="${r1(x(m))}" y2="${pad.t + plotH}" stroke="#efe9df" stroke-width="1"/>`),
    ...yTicks.map(v => `<line x1="${pad.l}" y1="${r1(y(v))}" x2="${pad.l + plotW}" y2="${r1(y(v))}" stroke="#efe9df" stroke-width="1"/>`),
  ].join('');
  const xLabels = xTicks
    .map(m => `<text x="${r1(x(m))}" y="${height - 9}" font-size="10" text-anchor="middle" fill="#6b7280">${m}</text>`)
    .join('');
  const yLabels = yTicks
    .map(v => `<text x="${pad.l - 4}" y="${r1(y(v) + 3)}" font-size="10" text-anchor="end" fill="#6b7280">${v}</text>`)
    .join('');
  const lineLabels = PERCENTILE_LINES.map(p => {
    const last = lines[p][lines[p].length - 1];
    return `<text x="${r1(x(last.m) + 3)}" y="${r1(y(last.v) + 3)}" font-size="9" fill="#8a9a8d">${p}</text>`;
  }).join('');

  const sorted = [...inWindow].sort((a, b) => a.months - b.months);
  const babyLine =
    sorted.length > 1
      ? `<path d="${path(sorted.map(p => ({ m: p.months, v: p.value })))}" fill="none" stroke="#c2410c" stroke-width="2"/>`
      : '';
  const dots = sorted
    .map(p => `<circle cx="${r1(x(p.months))}" cy="${r1(y(p.value))}" r="3.5" fill="#c2410c" stroke="#fff" stroke-width="1.5"/>`)
    .join('');

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img" direction="ltr">` +
    `<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="#fff"/>` +
    grid +
    `<path d="${band}" fill="#475B4C" fill-opacity="0.12"/>` +
    `<path d="${path(lines[3])}" fill="none" stroke="#8a9a8d" stroke-width="1" stroke-dasharray="4 3"/>` +
    `<path d="${path(lines[97])}" fill="none" stroke="#8a9a8d" stroke-width="1" stroke-dasharray="4 3"/>` +
    `<path d="${path(lines[15])}" fill="none" stroke="#8a9a8d" stroke-width="0.8"/>` +
    `<path d="${path(lines[85])}" fill="none" stroke="#8a9a8d" stroke-width="0.8"/>` +
    `<path d="${path(lines[50])}" fill="none" stroke="#475B4C" stroke-width="1.6"/>` +
    lineLabels +
    babyLine +
    dots +
    `<rect x="${pad.l}" y="${pad.t}" width="${plotW}" height="${plotH}" fill="none" stroke="#d6cfc2"/>` +
    xLabels +
    yLabels +
    `</svg>`
  );
};

/** Points for one kind, oldest first, ready for the chart. */
export const chartPoints = (
  profile: Pick<Profile, 'birthDate' | 'gestationalWeeks' | 'sex' | 'chartSex' | 'growth'>,
  kind: GrowthKind
): GrowthPoint[] =>
  [...(profile.growth ?? [])]
    .sort(byDateDesc)
    .reverse()
    .map(m => assessMeasurement(profile, m, kind))
    .filter((p): p is GrowthPoint => p !== null);

/** Latest assessed value of each kind (for summaries). */
export const latestByKind = (
  profile: Pick<Profile, 'birthDate' | 'gestationalWeeks' | 'sex' | 'chartSex' | 'growth'>
): Partial<Record<GrowthKind, { measurement: GrowthMeasurement; point: GrowthPoint | null; value: number }>> => {
  const list = [...(profile.growth ?? [])].sort(byDateDesc);
  const out: Partial<Record<GrowthKind, { measurement: GrowthMeasurement; point: GrowthPoint | null; value: number }>> = {};
  for (const kind of GROWTH_KINDS) {
    const m = list.find(x => measurementValue(x, kind) !== undefined);
    if (m) out[kind] = { measurement: m, point: assessMeasurement(profile, m, kind), value: measurementValue(m, kind) as number };
  }
  return out;
};

export const newGrowthId = (): string => `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const todayIso = (): string => getLocalDateString();
