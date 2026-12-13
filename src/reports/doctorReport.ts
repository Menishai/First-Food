/**
 * The doctor report, as HTML + CSS that the PDF renderer turns into pages.
 *
 * Basic (free): baby details, suspected reactions, allergen status, progress
 *   summary, the latest growth measurements and the last 14 days of tastes.
 * Detailed (Premium): everything in basic plus charts (new foods per week,
 *   allergen exposures over 8 weeks, WHO growth charts), vitamin D / iron adherence, every food
 *   tried with first and last dates, and the full taste log.
 *
 * Pure functions (no DOM), so the content is unit-tested.
 */
import type { AllergenGroup, FoodItem, Profile, Status } from '../types';
import { STAGES_CONFIG } from '../data/stages';
import { REPORT_DISCLAIMER_TEXT } from '../data/legal';
import { countEatenExposures, escapeHtml } from '../utils/security';
import { attemptNoteText } from '../utils/exportUtils';
import { daysBetween, getBabyAge, getFeedingBirthDate, getLocalDateString, usesCorrectedAge } from '../utils/babyUtils';
import { getSupplementPlan } from '../utils/insights';
import {
  ageAtMeasurement,
  assessMeasurement,
  byDateDesc,
  chartPoints,
  formatGrowthValue,
  formatPercentile,
  GROWTH_KINDS,
  GROWTH_LABELS,
  growthChartSvg,
  growthSex,
  measurementValue,
} from '../growth/growth';

export interface DoctorReportInput {
  profile: Pick<
    Profile,
    'name' | 'birthDate' | 'gestationalWeeks' | 'allergyRisk' | 'supplementLog' | 'growth' | 'sex' | 'chartSex'
  >;
  foods: FoodItem[];
  detailed: boolean;
  /** Defaults to today; fixed in tests. */
  today?: string;
}

export interface DoctorReport {
  title: string;
  fileName: string;
  css: string;
  body: string;
}

interface AllergenGroupMapping {
  id: AllergenGroup;
  name: string;
  searchTerms: string[];
  excludeTerms?: string[];
}

/** Allergen rows in the report. Built-in foods carry a tag; custom foods are matched by name. */
export const CLINICAL_ALLERGEN_GROUPS: AllergenGroupMapping[] = [
  { id: 'peanut', name: 'בוטנים (במבה / חמאת בוטנים)', searchTerms: ['בוטנים', 'במבה', 'peanut'] },
  { id: 'egg', name: 'ביצה', searchTerms: ['ביצה', 'ביצים', 'egg'] },
  { id: 'sesame', name: 'שומשום / טחינה', searchTerms: ['שומשום', 'טחינה', 'sesame', 'tahini'] },
  {
    id: 'milk',
    name: 'חלב פרה ומוצרי חלב',
    searchTerms: ['חלב', 'גבינה', 'יוגורט', 'קוטג', 'שמנת', 'לבנה', 'milk', 'dairy', 'yogurt', 'cheese'],
  },
  {
    id: 'fish',
    name: 'דגים ומוצרי דג',
    searchTerms: ['דג', 'סלמון', 'טונה', 'בקלה', 'אמנון', 'דניס', 'לברק', 'fish', 'salmon', 'tuna'],
  },
  {
    id: 'gluten',
    name: 'חיטה וגלוטן',
    searchTerms: ['חיטה', 'גלוטן', 'פסטה', 'גריסי', 'לחם', 'כוסמין', 'שעורה', 'קוסקוס', 'סולת', 'wheat', 'gluten', 'pasta', 'barley'],
  },
  { id: 'soy', name: 'סויה / טופו', searchTerms: ['סויה', 'טופו', 'אדממה', 'soy', 'tofu'] },
  // Each tree nut is a separate allergen, so each gets its own row.
  { id: 'almond', name: 'שקדים', searchTerms: ['שקד', 'almond'] },
  { id: 'walnut', name: 'אגוזי מלך', searchTerms: ['אגוזי מלך', 'אגוז מלך', 'walnut', 'פקאן', 'pecan'] },
  { id: 'cashew', name: 'קשיו', searchTerms: ['קשיו', 'cashew'] },
  { id: 'pistachio', name: 'פיסטוק', searchTerms: ['פיסטוק', 'pistachio'] },
  { id: 'hazelnut', name: 'אגוזי לוז', searchTerms: ['לוז', 'hazelnut'] },
];

export const foodsInAllergenGroup = (foods: FoodItem[], mapping: AllergenGroupMapping): FoodItem[] =>
  foods.filter(f => {
    if (f.allergenGroup) return f.allergenGroup === mapping.id;
    const lower = f.name.toLowerCase();
    const matches = mapping.searchTerms.some(term => lower.includes(term.toLowerCase()));
    const excluded = mapping.excludeTerms?.some(term => lower.includes(term.toLowerCase())) ?? false;
    return matches && !excluded;
  });

const RECENT_DAYS = 14;
const CHART_WEEKS = 12;
const EXPOSURE_DAYS = 56;

const formatDate = (iso: string): string => {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
};
const formatShortDate = (iso: string): string => {
  const [, m, d] = iso.split('-');
  return m && d ? `${d}/${m}` : iso;
};
const shiftDate = (iso: string, days: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  return getLocalDateString(new Date(y, m - 1, d + days));
};

const STATUS_BADGE: Record<Status, { cls: string; text: string }> = {
  הושלם: { cls: 'badge-success', text: '3 טעימות ללא תגובה' },
  'רגישות/תגובה': { cls: 'badge-danger', text: 'חשד לתגובה' },
  בתהליך: { cls: 'badge-warning', text: 'בתהליך חשיפה' },
  נעול: { cls: 'badge-muted', text: 'טרם נחשף' },
};

const reactionBadge = (reaction: string) =>
  reaction === 'אהב/ה'
    ? 'badge-success'
    : reaction === 'תגובה אלרגית'
      ? 'badge-danger'
      : reaction === 'סירב/ה'
        ? 'badge-warning'
        : 'badge-muted';

export const REPORT_CSS = `
.tm-report { font-family: system-ui, -apple-system, 'Segoe UI', Arial, sans-serif; padding: 36px; color: #1e293b; line-height: 1.55; background: #fff; direction: rtl; text-align: right; width: 794px; box-sizing: border-box; }
.tm-report * { box-sizing: border-box; }
.tm-report .header { text-align: center; margin-bottom: 22px; border-bottom: 3px solid #475B4C; padding-bottom: 14px; }
.tm-report .header h1 { color: #475B4C; margin: 0; font-size: 22px; }
.tm-report .header p { color: #64748b; font-size: 12px; margin: 4px 0 0; font-weight: 600; }
.tm-report .edition { display: inline-block; margin-top: 6px; font-size: 10px; font-weight: 700; color: #475B4C; border: 1px solid #475B4C; border-radius: 99px; padding: 1px 10px; }
.tm-report .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 24px; margin-bottom: 20px; background: #f8fafc; padding: 14px 16px; border-radius: 10px; border: 1px solid #e2e8f0; }
.tm-report .meta-item { font-size: 12px; font-weight: 700; }
.tm-report .meta-label { color: #64748b; font-weight: 500; margin-left: 4px; }
.tm-report .section-title { color: #475B4C; border-bottom: 2px solid #e2e8f0; padding-bottom: 5px; margin: 24px 0 10px; font-size: 14px; font-weight: 800; }
.tm-report .alert-sensitive { background: #fef2f2; border: 2px solid #ef4444; border-radius: 8px; padding: 12px 14px; margin-bottom: 18px; }
.tm-report .alert-sensitive h3 { color: #b91c1c; margin: 0 0 6px; font-size: 14px; }
.tm-report .alert-safe { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 12px; margin-bottom: 18px; color: #15803d; font-size: 12px; font-weight: 600; }
.tm-report .note { font-size: 11px; color: #64748b; font-weight: 600; margin: 6px 0 0; }
.tm-report .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 8px; }
.tm-report .summary-card { background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px; border-radius: 8px; text-align: center; }
.tm-report .summary-card .val { font-size: 19px; font-weight: 800; color: #475B4C; }
.tm-report .summary-card .lbl { font-size: 10px; color: #64748b; font-weight: 700; margin-top: 2px; }
.tm-report table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10.5px; }
.tm-report th, .tm-report td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: right; word-break: break-word; vertical-align: top; }
.tm-report th { background: #f1f5f9; color: #334155; font-weight: 700; }
.tm-report tr:nth-child(even) td { background: #f8fafc; }
.tm-report .center { text-align: center; }
.tm-report .badge { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 9.5px; font-weight: 700; white-space: nowrap; }
.tm-report .badge-success { color: #15803d; background: #dcfce7; border: 1px solid #bbf7d0; }
.tm-report .badge-danger { color: #b91c1c; background: #fecaca; border: 1px solid #fca5a5; }
.tm-report .badge-warning { color: #c2410c; background: #ffedd5; border: 1px solid #fed7aa; }
.tm-report .badge-muted { color: #64748b; background: #f1f5f9; border: 1px solid #e2e8f0; }
.tm-report .chart { margin-top: 6px; }
.tm-report .chart svg { display: block; width: 100%; height: auto; }
.tm-report .legend { font-size: 10px; color: #475569; font-weight: 600; margin-top: 4px; }
.tm-report .legend span { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin: 0 8px 0 3px; vertical-align: middle; }
.tm-report .footer { margin-top: 26px; text-align: center; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 10px; }
`;

// ---------------------------------------------------------------------------
// Charts (inline SVG)

/** New foods (first taste) per week, newest week on the left. */
export const weeklyNewFoods = (foods: FoodItem[], today: string, weeks = CHART_WEEKS): number[] => {
  const counts = new Array<number>(weeks).fill(0);
  for (const food of foods) {
    if (food.attempts.length === 0) continue;
    const first = food.attempts.reduce((min, a) => (a.date < min ? a.date : min), food.attempts[0].date);
    const weeksAgo = Math.floor(daysBetween(first, today) / 7);
    if (weeksAgo >= 0 && weeksAgo < weeks) counts[weeksAgo]++;
  }
  return counts;
};

const weeklyChartSvg = (counts: number[], today: string): string => {
  const width = 722;
  const height = 170;
  const top = 18;
  const bottom = 26;
  const plotH = height - top - bottom;
  const max = Math.max(1, ...counts);
  const slot = width / counts.length;
  const barW = slot * 0.56;
  const bars = counts
    .map((count, weeksAgo) => {
      // weeksAgo 0 (this week) on the left, oldest on the right.
      const x = weeksAgo * slot + (slot - barW) / 2;
      const h = (count / max) * plotH;
      const y = top + plotH - h;
      const label = weeksAgo === 0 ? 'השבוע' : weeksAgo % 2 === 0 ? formatShortDate(shiftDate(today, -7 * weeksAgo)) : '';
      return [
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(h, count ? 2 : 0).toFixed(1)}" rx="3" fill="${count ? '#475B4C' : '#e2e8f0'}"/>`,
        count ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" font-size="10" font-weight="700" text-anchor="middle" fill="#334155">${count}</text>` : '',
        label ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" font-size="9" text-anchor="middle" fill="#64748b">${escapeHtml(label)}</text>` : '',
      ].join('');
    })
    .join('');
  return `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="מזונות חדשים לפי שבוע"><line x1="0" y1="${top + plotH}" x2="${width}" y2="${top + plotH}" stroke="#cbd5e1"/>${bars}</svg>`;
};

type DayMark = 'eaten' | 'refused' | 'reaction';

/** Per allergen group with any taste in the last 8 weeks: what happened on each day. */
export const allergenExposureGrid = (
  foods: FoodItem[],
  today: string,
  days = EXPOSURE_DAYS
): { name: string; marks: (DayMark | null)[] }[] => {
  const rows: { name: string; marks: (DayMark | null)[] }[] = [];
  for (const mapping of CLINICAL_ALLERGEN_GROUPS) {
    const marks: (DayMark | null)[] = new Array(days).fill(null);
    let any = false;
    for (const food of foodsInAllergenGroup(foods, mapping)) {
      for (const a of food.attempts) {
        const ago = daysBetween(a.date, today);
        if (ago < 0 || ago >= days) continue;
        const mark: DayMark = a.reaction === 'תגובה אלרגית' ? 'reaction' : a.reaction === 'סירב/ה' ? 'refused' : 'eaten';
        const current = marks[ago];
        if (current === 'reaction') continue;
        if (mark === 'reaction' || current === null || (current === 'refused' && mark === 'eaten')) marks[ago] = mark;
        any = true;
      }
    }
    if (any) rows.push({ name: mapping.name, marks });
  }
  return rows;
};

const MARK_COLOR: Record<DayMark, string> = { eaten: '#16a34a', refused: '#94a3b8', reaction: '#dc2626' };

const exposureGridSvg = (rows: { name: string; marks: (DayMark | null)[] }[], today: string): string => {
  const width = 722;
  const labelW = 170;
  const rowH = 18;
  const top = 16;
  const days = rows[0]?.marks.length ?? EXPOSURE_DAYS;
  const cell = (width - labelW - 8) / days;
  const height = top + rows.length * rowH + 6;
  const header = [0, 14, 28, 42]
    .map(ago => {
      const x = ago * cell + cell / 2;
      return `<text x="${x.toFixed(1)}" y="10" font-size="9" text-anchor="middle" fill="#64748b">${ago === 0 ? 'היום' : escapeHtml(formatShortDate(shiftDate(today, -ago)))}</text>`;
    })
    .join('');
  const body = rows
    .map((row, i) => {
      const y = top + i * rowH;
      const cells = row.marks
        .map((mark, ago) => {
          const x = ago * cell;
          return `<rect x="${(x + 0.5).toFixed(1)}" y="${y + 2}" width="${Math.max(cell - 1, 1).toFixed(1)}" height="${rowH - 5}" rx="1.5" fill="${mark ? MARK_COLOR[mark] : '#f1f5f9'}"/>`;
        })
        .join('');
      return `${cells}<text x="${width}" y="${y + rowH - 5}" font-size="10" font-weight="700" text-anchor="end" fill="#334155">${escapeHtml(row.name)}</text>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="חשיפות לאלרגנים">${header}${body}</svg>`;
};

// ---------------------------------------------------------------------------

export const buildDoctorReport = ({ profile, foods, detailed, today = getLocalDateString() }: DoctorReportInput): DoctorReport => {
  const name = profile.name || 'התינוק/ת';
  const completedFoods = foods.filter(f => f.status === 'הושלם');
  const sensitiveFoods = foods.filter(f => f.status === 'רגישות/תגובה');
  const triedFoods = foods.filter(f => f.attempts.length > 0);
  const allAttempts = foods
    .flatMap(f => f.attempts.map(a => ({ ...a, foodName: f.name, foodIcon: f.icon, category: f.category })))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? ''));

  const corrected = usesCorrectedAge(profile.birthDate, profile.gestationalWeeks);
  const age = getBabyAge(profile.birthDate);
  const correctedAge = corrected ? getBabyAge(getFeedingBirthDate(profile.birthDate, profile.gestationalWeeks)) : null;
  const risk = profile.allergyRisk ?? {};
  const riskText = [
    risk.eczema ? 'אקזמה' : '',
    risk.foodAllergy ? 'אלרגיה למזון שאובחנה' : '',
    risk.familyHistory ? 'אלרגיה במשפחה' : '',
  ].filter(Boolean);

  const meta = [
    ['שם', name],
    ['גיל', age ? `${age}${correctedAge ? ` (מתוקן: ${correctedAge})` : ''}` : 'לא צוין'],
    ['תאריך לידה', profile.birthDate ? formatDate(profile.birthDate) : 'לא צוין'],
    ['תאריך הדו"ח', formatDate(today)],
    ...(profile.gestationalWeeks ? [['שבוע לידה', String(profile.gestationalWeeks)]] : []),
    ...(riskText.length ? [['רקע אלרגי שדווח', riskText.join(', ')]] : []),
  ]
    .map(([label, value]) => `<div class="meta-item"><span class="meta-label">${escapeHtml(label)}:</span> ${escapeHtml(value)}</div>`)
    .join('');

  const sensitiveRows = sensitiveFoods
    .map(f => {
      const details = f.attempts
        .map(a => escapeHtml(`[${formatDate(a.date)}${a.time ? ` ${a.time}` : ''}] ${a.amount}, ${a.reaction}${attemptNoteText(a) ? ` (${attemptNoteText(a)})` : ''}`))
        .join('<br>');
      return `<tr><td><strong>${escapeHtml(f.icon)} ${escapeHtml(f.name)}</strong></td><td>${escapeHtml(f.category)}</td><td class="center">${f.attempts.length}</td><td style="color:#b91c1c;font-weight:600">${details}</td></tr>`;
    })
    .join('');

  const allergenRows = CLINICAL_ALLERGEN_GROUPS.map(mapping => {
    const matched = foodsInAllergenGroup(foods, mapping);
    let status: Status = 'נעול';
    let count = 0;
    let lastEaten: string | null = null;
    for (const f of matched) {
      count += f.attempts.length;
      if (f.status === 'רגישות/תגובה') status = 'רגישות/תגובה';
      else if (f.status === 'הושלם' && status !== 'רגישות/תגובה') status = 'הושלם';
      else if (f.status === 'בתהליך' && status === 'נעול') status = 'בתהליך';
      for (const a of f.attempts) {
        if (a.reaction === 'סירב/ה' || a.reaction === 'תגובה אלרגית') continue;
        if (!lastEaten || a.date > lastEaten) lastEaten = a.date;
      }
    }
    const badge = STATUS_BADGE[status];
    return `<tr><td><strong>${escapeHtml(mapping.name)}</strong></td><td><span class="badge ${badge.cls}">${escapeHtml(badge.text)}</span></td><td class="center">${count}</td><td class="center">${lastEaten ? escapeHtml(formatDate(lastEaten)) : '—'}</td></tr>`;
  }).join('');

  const stageCount = (stage: 1 | 2 | 3) => completedFoods.filter(f => (f.recommendedPhase ?? 1) === stage).length;
  const summary = `
    <div class="summary-grid">
      <div class="summary-card"><div class="val">${triedFoods.length}</div><div class="lbl">מזונות שנוסו</div></div>
      ${([1, 2, 3] as const)
        .map(
          s =>
            `<div class="summary-card"><div class="val">${stageCount(s)}</div><div class="lbl">${escapeHtml(STAGES_CONFIG[s].label)} — 3 טעימות ללא תגובה</div></div>`
        )
        .join('')}
    </div>`;

  const logTable = (rows: typeof allAttempts) =>
    rows.length === 0
      ? '<p class="note">אין טעימות מתועדות בתקופה זו.</p>'
      : `<table><thead><tr><th style="width:13%">תאריך</th><th style="width:17%">מאכל</th><th style="width:10%">כמות</th><th style="width:13%">הגשה</th><th style="width:13%">תגובה</th><th>הערות ותסמינים</th></tr></thead><tbody>${rows
          .map(
            a =>
              `<tr><td>${escapeHtml(formatDate(a.date))}${a.time ? ` ${escapeHtml(a.time)}` : ''}</td><td><strong>${escapeHtml(a.foodIcon)} ${escapeHtml(a.foodName)}</strong></td><td>${escapeHtml(a.amount)}</td><td>${escapeHtml(a.preparation || '—')}</td><td><span class="badge ${reactionBadge(a.reaction)}">${escapeHtml(a.reaction)}</span></td><td>${escapeHtml(attemptNoteText(a))}</td></tr>`
          )
          .join('')}</tbody></table>`;

  const recent = allAttempts.filter(a => {
    const ago = daysBetween(a.date, today);
    return ago >= 0 && ago < RECENT_DAYS;
  });

  let detailedSections = '';
  if (detailed) {
    const grid = allergenExposureGrid(foods, today);
    const plan = getSupplementPlan(profile.birthDate);
    let supplements = '';
    if (plan) {
      const log = profile.supplementLog ?? {};
      const days = Array.from({ length: 30 }, (_, i) => shiftDate(today, -i));
      const ticked = (key: 'vitaminD' | 'iron') => days.filter(d => log[d]?.[key]).length;
      const lines = [
        plan.vitaminD ? `ויטמין D: סומן ב-${ticked('vitaminD')} מתוך 30 הימים האחרונים` : '',
        plan.iron ? `ברזל: סומן ב-${ticked('iron')} מתוך 30 הימים האחרונים` : '',
      ].filter(Boolean);
      supplements = `<h2 class="section-title">💊 תוספים (לפי סימון ההורים)</h2><p class="note" style="font-size:12px;color:#334155">${lines.map(escapeHtml).join('<br>')}</p>`;
    }
    const foodRows = triedFoods
      .map(f => {
        const dates = f.attempts.map(a => a.date).sort();
        const badge = STATUS_BADGE[f.status];
        return { f, first: dates[0], last: dates[dates.length - 1], badge };
      })
      .sort((a, b) => a.first.localeCompare(b.first))
      .map(
        ({ f, first, last, badge }) =>
          `<tr><td><strong>${escapeHtml(f.icon)} ${escapeHtml(f.name)}</strong>${f.isAllergen ? ' <span class="badge badge-warning">אלרגן</span>' : ''}</td><td>${escapeHtml(f.category)}</td><td class="center">${escapeHtml(formatDate(first))}</td><td class="center">${escapeHtml(formatDate(last))}</td><td class="center">${countEatenExposures(f.attempts)} / ${f.attempts.length}</td><td><span class="badge ${badge.cls}">${escapeHtml(badge.text)}</span></td></tr>`
      )
      .join('');

    detailedSections = `
      <h2 class="section-title">📊 מזונות חדשים לפי שבוע (12 שבועות)</h2>
      <div class="chart">${weeklyChartSvg(weeklyNewFoods(foods, today), today)}</div>
      <h2 class="section-title">🛡️ חשיפות לאלרגנים — 8 השבועות האחרונים</h2>
      ${
        grid.length
          ? `<div class="chart">${exposureGridSvg(grid, today)}</div><div class="legend"><span style="background:${MARK_COLOR.eaten}"></span>נאכל<span style="background:${MARK_COLOR.refused}"></span>סירב/ה<span style="background:${MARK_COLOR.reaction}"></span>חשד לתגובה</div>`
          : '<p class="note">לא תועדו חשיפות לאלרגנים ב-8 השבועות האחרונים.</p>'
      }
      ${supplements}
      <h2 class="section-title">🥄 כל המזונות שנוסו (${triedFoods.length})</h2>
      ${
        triedFoods.length
          ? `<table><thead><tr><th style="width:24%">מאכל</th><th style="width:12%">קטגוריה</th><th style="width:13%" class="center">טעימה ראשונה</th><th style="width:13%" class="center">טעימה אחרונה</th><th style="width:14%" class="center">נאכל / סה"כ</th><th>סטטוס</th></tr></thead><tbody>${foodRows}</tbody></table>`
          : '<p class="note">עדיין לא נוסו מזונות.</p>'
      }
      <h2 class="section-title">🗓️ יומן טעימות מלא (${allAttempts.length})</h2>
      ${logTable(allAttempts)}`;
  }

  // Growth (WHO percentiles). Basic: the last 3 measurements; detailed: all of them and the charts.
  let growthSection = '';
  const growthList = [...(profile.growth ?? [])].sort(byDateDesc);
  if (growthList.length) {
    const shown = detailed ? growthList : growthList.slice(0, 3);
    const cell = (m: (typeof growthList)[number], kind: (typeof GROWTH_KINDS)[number]) => {
      const value = measurementValue(m, kind);
      if (value === undefined) return '<td class="center">—</td>';
      const point = assessMeasurement(profile, m, kind);
      return `<td class="center">${escapeHtml(formatGrowthValue(kind, value))}${point ? `<br><span style="color:#64748b">אחוזון ${escapeHtml(formatPercentile(point.percentile))}</span>` : ''}</td>`;
    };
    const rows = shown
      .map(m => {
        const age = ageAtMeasurement(profile, m.date);
        const ageText = age ? `${age.months.toFixed(1)} ח'${age.corrected ? ' (מתוקן)' : ''}` : '—';
        return `<tr><td>${escapeHtml(formatDate(m.date))}</td><td class="center">${escapeHtml(ageText)}</td>${GROWTH_KINDS.map(k => cell(m, k)).join('')}<td>${escapeHtml(m.notes ?? '')}</td></tr>`;
      })
      .join('');
    const sex = growthSex(profile);
    const charts =
      detailed && sex
        ? GROWTH_KINDS.map(kind => {
            const points = chartPoints(profile, kind);
            return points.length
              ? `<h3 style="font-size:12px;color:#334155;margin:12px 0 2px">${escapeHtml(GROWTH_LABELS[kind].name)} (${escapeHtml(GROWTH_LABELS[kind].unit)}) לפי גיל בחודשים</h3><div class="chart">${growthChartSvg(kind, sex, points, { width: 700, height: 240 })}</div>`
              : '';
          }).join('')
        : '';
    growthSection = `
      <h2 class="section-title">📏 גדילה — אחוזונים לפי עקומות WHO${detailed ? '' : ' (3 המדידות האחרונות)'}</h2>
      <table><thead><tr><th style="width:13%">תאריך</th><th style="width:12%" class="center">גיל</th><th style="width:17%" class="center">משקל</th><th style="width:17%" class="center">אורך</th><th style="width:17%" class="center">היקף ראש</th><th>הערה</th></tr></thead><tbody>${rows}</tbody></table>
      ${charts}
      ${charts ? '<div class="legend">קו ירוק: אחוזון 50 · אזור צבוע: 15–85 · מקווקו: 3 ו-97 · כתום: מדידות הילד/ה</div>' : ''}
      <p class="note">לפי דיווח ההורים. ${sex ? '' : 'לא נבחרה עקומת בנים/בנות, ולכן לא חושבו אחוזונים. '}לפגים: לפי גיל מתוקן עד גיל שנתיים.</p>`;
  }

  const body = `
    <div class="header">
      <h1>טעימלי — דו"ח טעימות לרופא</h1>
      <p>לרופא/ת הילדים, אחות טיפת חלב ואלרגולוג/ית</p>
      <span class="edition">${detailed ? 'דו"ח מפורט' : 'דו"ח בסיסי'}</span>
    </div>
    <div class="meta-grid">${meta}</div>
    ${
      sensitiveFoods.length
        ? `<div class="alert-sensitive"><h3>⚠️ חשד לתגובה (${sensitiveFoods.length})</h3><table><thead><tr><th style="width:20%">מאכל</th><th style="width:14%">קטגוריה</th><th style="width:10%" class="center">טעימות</th><th>פירוט: תאריך, כמות, תגובה, חומרה, מועד הופעה ותסמינים</th></tr></thead><tbody>${sensitiveRows}</tbody></table></div>`
        : '<div class="alert-safe">✔️ לא תועד חשד לתגובה אלרגית בטעימות שנרשמו עד כה.</div>'
    }
    <h2 class="section-title">🛡️ סטטוס חשיפה לאלרגנים העיקריים</h2>
    <table><thead><tr><th style="width:34%">אלרגן</th><th style="width:26%">סטטוס</th><th style="width:14%" class="center">טעימות</th><th class="center">נאכל לאחרונה</th></tr></thead><tbody>${allergenRows}</tbody></table>
    <h2 class="section-title">📈 סיכום התקדמות</h2>
    ${summary}
    ${growthSection}
    ${
      detailed
        ? detailedSections
        : `<h2 class="section-title">🗓️ טעימות ב-${RECENT_DAYS} הימים האחרונים</h2>${logTable(recent)}<p class="note">היומן המלא, גרפים ומעקב תוספים נמצאים בדו"ח המפורט.</p>`
    }
    <div class="footer"><p>${escapeHtml(REPORT_DISCLAIMER_TEXT)}</p><p>הופק באפליקציית טעימלי</p></div>`;

  const title = `טעימלי — דו"ח לרופא — ${name}`;
  const fileName = `${detailed ? 'דוח מפורט' : 'דוח לרופא'} ${name} ${formatDate(today).replace(/\//g, '-')}.pdf`;
  return { title, fileName, css: REPORT_CSS, body };
};
