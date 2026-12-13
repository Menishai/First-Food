import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Crown, Pencil, Ruler, Trash2, X } from 'lucide-react';
import type { GrowthMeasurement } from '../types';
import { useFoodContext } from '../context';
import { useToast } from './ToastProvider';
import { usePremium } from '../premium/PremiumProvider';
import { FREE_GROWTH_LIMIT } from '../premium/config';
import { formatLocalDateHe, getLocalDateString } from '../utils/babyUtils';
import {
  assessMeasurement,
  chartPoints,
  formatGrowthValue,
  formatPercentile,
  GROWTH_KINDS,
  GROWTH_LABELS,
  growthChartSvg,
  growthSex,
  growthSignals,
  latestByKind,
  measurementValue,
  parseGrowthInput,
  type GrowthKind,
} from '../growth/growth';

interface GrowthSheetProps {
  onClose: () => void;
}

type Draft = { date: string; weight: string; length: string; head: string; notes: string };

const emptyDraft = (): Draft => ({ date: getLocalDateString(), weight: '', length: '', head: '', notes: '' });

const toDraft = (m: GrowthMeasurement): Draft => ({
  date: m.date,
  weight: m.weightKg !== undefined ? String(m.weightKg) : '',
  length: m.lengthCm !== undefined ? String(m.lengthCm) : '',
  head: m.headCm !== undefined ? String(m.headCm) : '',
  notes: m.notes ?? '',
});

const FIELD_HINTS: Record<GrowthKind, string> = {
  weight: 'ק"ג, למשל 7.25 (אפשר גם בגרמים: 7250)',
  length: 'ס"מ, למשל 68.5',
  head: 'ס"מ, למשל 43',
};

export const GrowthSheet: React.FC<GrowthSheetProps> = ({ onClose }) => {
  const { activeProfile, addGrowth, editGrowth, deleteGrowth, updateActiveProfile } = useFoodContext();
  const { showToast, confirmDialog } = useToast();
  const premium = usePremium();

  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Partial<Record<GrowthKind | 'date' | 'empty', string>>>({});
  const [chartKind, setChartKind] = useState<GrowthKind>('weight');

  const profile = activeProfile;
  const sex = growthSex(profile);
  const list = profile.growth ?? [];
  const latest = useMemo(() => latestByKind(profile), [profile]);
  const signals = useMemo(() => growthSignals(profile), [profile]);
  const points = useMemo(() => chartPoints(profile, chartKind), [profile, chartKind]);
  const chartSvg = useMemo(
    () => (sex && points.length ? growthChartSvg(chartKind, sex, points, { width: 340, height: 230 }) : ''),
    [sex, points, chartKind]
  );
  const anyCorrected = points.some(p => p.corrected);
  const today = getLocalDateString();

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    const values: Partial<Record<GrowthKind, number>> = {};
    for (const kind of GROWTH_KINDS) {
      const parsed = parseGrowthInput(kind, draft[kind]);
      if (parsed === null) next[kind] = `${GROWTH_LABELS[kind].name} לא נראה תקין. ${FIELD_HINTS[kind]}`;
      else if (parsed !== undefined) values[kind] = parsed;
    }
    if (!draft.date || draft.date > today) next.date = 'בחרו תאריך עד היום.';
    else if (profile.birthDate && draft.date < profile.birthDate) next.date = 'התאריך לפני תאריך הלידה.';
    if (!next.weight && !next.length && !next.head && Object.keys(values).length === 0) next.empty = 'מלאו לפחות מדידה אחת.';
    setErrors(next);
    if (Object.keys(next).length) return;
    // Free plan: up to FREE_GROWTH_LIMIT measurements. Editing is always allowed.
    if (!editingId && list.length >= FREE_GROWTH_LIMIT && !premium.requirePremium('growthEntries')) return;

    const measurement = {
      date: draft.date,
      ...(values.weight !== undefined ? { weightKg: values.weight } : {}),
      ...(values.length !== undefined ? { lengthCm: values.length } : {}),
      ...(values.head !== undefined ? { headCm: values.head } : {}),
      ...(draft.notes.trim() ? { notes: draft.notes.trim().slice(0, 300) } : {}),
    };
    if (editingId) {
      editGrowth(editingId, measurement);
      showToast('המדידה עודכנה.', { type: 'success' });
    } else {
      addGrowth(measurement);
      showToast('המדידה נשמרה.', { type: 'success' });
    }
    setDraft(emptyDraft());
    setEditingId(null);
  };

  const startEdit = (m: GrowthMeasurement) => {
    setEditingId(m.id);
    setDraft(toDraft(m));
    setErrors({});
    document.getElementById('growth-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const remove = async (m: GrowthMeasurement) => {
    const ok = await confirmDialog({
      title: 'מחיקת מדידה',
      message: `למחוק את המדידה מ-${formatLocalDateHe(m.date)}?`,
      confirmLabel: 'מחיקה',
      cancelLabel: 'ביטול',
    });
    if (!ok) return;
    deleteGrowth(m.id);
    if (editingId === m.id) {
      setEditingId(null);
      setDraft(emptyDraft());
    }
  };

  const inputClass =
    'w-full bg-white border border-brand-sand rounded-lg p-2.5 text-sm font-semibold text-brand-olive focus:ring-2 focus:ring-brand-sage/15 outline-none';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[160] flex items-end sm:items-center justify-center bg-brand-olive/30 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="growth-title"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      dir="rtl"
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-xl shadow-xl flex flex-col max-h-[92dvh] overflow-hidden border border-brand-sand/50 pb-[env(safe-area-inset-bottom)] touch-pan-y"
      >
        <div className="px-5 py-3.5 flex justify-between items-center border-b border-brand-sand/40">
          <div className="flex items-center gap-3">
            <div className="bg-brand-cream text-brand-sage p-2 rounded-lg border border-brand-sand/30 shadow-soft">
              <Ruler size={18} strokeWidth={2.5} />
            </div>
            <div className="flex flex-col">
              <h2 id="growth-title" className="text-base font-serif font-bold text-brand-olive leading-none">
                גדילה
              </h2>
              <p className="text-xs font-bold text-brand-olive/70 mt-0.5">משקל, אורך והיקף ראש לפי עקומות WHO</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגירת חלון"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-brand-cream text-brand-olive/70 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4 overflow-y-auto no-scrollbar text-right">
          {!profile.birthDate && (
            <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
              כדי לחשב אחוזונים צריך תאריך לידה. אפשר להוסיף אותו בלשונית הפרופיל. המדידות נשמרות גם בלעדיו.
            </p>
          )}

          {!sex && (
            <div className="flex flex-col gap-2 bg-brand-cream/60 border border-brand-sand rounded-lg p-3">
              <p className="text-xs font-bold text-brand-olive">
                לעקומות של בנים ובנות יש ערכים שונים. באיזו עקומה להשתמש?
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['boy', 'girl'] as const).map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => updateActiveProfile({ chartSex: s })}
                    className="py-2 rounded-lg border border-brand-sand bg-white text-sm font-bold text-brand-olive"
                  >
                    {s === 'boy' ? 'עקומת בנים' : 'עקומת בנות'}
                  </button>
                ))}
              </div>
              <p className="text-xs font-semibold text-brand-olive/60">זה משמש רק לעקומות; ניסוח הפנייה באפליקציה לא משתנה.</p>
            </div>
          )}

          {signals.map(s => (
            <div
              key={s.kind}
              role="status"
              className="flex gap-2 items-start text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed"
            >
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{s.text}</span>
            </div>
          ))}

          {/* Latest values */}
          {Object.keys(latest).length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {GROWTH_KINDS.map(kind => {
                const item = latest[kind];
                return (
                  <div key={kind} className="bg-brand-cream/50 border border-brand-sand/60 rounded-lg p-2.5 flex flex-col gap-0.5">
                    <span className="text-xs font-bold text-brand-olive/70">{GROWTH_LABELS[kind].name}</span>
                    {item ? (
                      <>
                        <span className="font-serif font-bold text-brand-olive text-sm">{formatGrowthValue(kind, item.value)}</span>
                        <span className="text-xs font-bold text-brand-sage">
                          {item.point ? `אחוזון ${formatPercentile(item.point.percentile)}` : '—'}
                        </span>
                        <span className="text-[11px] font-semibold text-brand-olive/55">{formatLocalDateHe(item.measurement.date)}</span>
                      </>
                    ) : (
                      <span className="text-xs font-semibold text-brand-olive/50">אין עדיין</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Chart */}
          {list.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-3 gap-1 bg-brand-cream/60 p-1 rounded-lg" role="tablist" aria-label="סוג הגרף">
                {GROWTH_KINDS.map(kind => (
                  <button
                    key={kind}
                    type="button"
                    role="tab"
                    aria-selected={chartKind === kind}
                    onClick={() => setChartKind(kind)}
                    className={`py-1.5 rounded-md text-xs font-bold ${
                      chartKind === kind ? 'bg-white text-brand-sage shadow-soft' : 'text-brand-olive/70'
                    }`}
                  >
                    {GROWTH_LABELS[kind].name}
                  </button>
                ))}
              </div>
              {premium.isPremium ? (
                chartSvg ? (
                  <figure className="flex flex-col gap-1">
                    <div
                      className="w-full border border-brand-sand/50 rounded-lg overflow-hidden"
                      aria-label={`גרף ${GROWTH_LABELS[chartKind].name} לפי גיל בחודשים`}
                      // The SVG is built from numbers and fixed labels only.
                      dangerouslySetInnerHTML={{ __html: chartSvg }}
                    />
                    <figcaption className="text-[11px] font-semibold text-brand-olive/60 leading-relaxed">
                      גיל בחודשים{anyCorrected ? ' (מתוקן לפגות)' : ''} · {GROWTH_LABELS[chartKind].unit}. הקו הירוק: אחוזון 50 · האזור
                      הצבוע: 15–85 · מקווקו: 3 ו-97 · כתום: המדידות.
                    </figcaption>
                  </figure>
                ) : (
                  <p className="text-xs font-semibold text-brand-olive/60">
                    אין עדיין {GROWTH_LABELS[chartKind].name} עם תאריך לידה ועקומה מתאימה (עד גיל שנתיים).
                  </p>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => premium.openPaywall('growth')}
                  className="flex items-center gap-3 bg-brand-cream/60 border border-dashed border-brand-sage/40 rounded-lg p-3 text-right"
                >
                  <Crown size={18} className="text-brand-sage shrink-0" />
                  <span className="flex flex-col">
                    <span className="text-sm font-bold text-brand-olive">גרף גדילה עם עקומות האחוזונים — ב-Premium</span>
                    <span className="text-xs font-semibold text-brand-olive/70">המדידות והאחוזון האחרון נשארים בחינם.</span>
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Add / edit */}
          <form id="growth-form" onSubmit={save} className="flex flex-col gap-2.5 border border-brand-sand/60 rounded-lg p-3" noValidate>
            <h3 className="font-serif font-bold text-sm text-brand-olive">
              {editingId ? 'עריכת מדידה' : 'הוספת מדידה'}
              {!editingId && !premium.isPremium && (
                <span className="font-sans text-xs font-semibold text-brand-olive/55">
                  {' '}
                  · {Math.min(list.length, FREE_GROWTH_LIMIT)} מתוך {FREE_GROWTH_LIMIT} בגרסה החינמית
                </span>
              )}
            </h3>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-brand-olive/70">תאריך המדידה</span>
              <input
                type="date"
                value={draft.date}
                max={today}
                min={profile.birthDate}
                onChange={e => setDraft(d => ({ ...d, date: e.target.value }))}
                className={inputClass}
              />
              {errors.date && <span className="text-xs font-bold text-red-700">{errors.date}</span>}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {GROWTH_KINDS.map(kind => (
                <label key={kind} className="flex flex-col gap-1">
                  <span className="text-xs font-bold text-brand-olive/70">
                    {GROWTH_LABELS[kind].name} ({GROWTH_LABELS[kind].unit})
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={draft[kind]}
                    onChange={e => setDraft(d => ({ ...d, [kind]: e.target.value }))}
                    aria-invalid={Boolean(errors[kind])}
                    className={`${inputClass} text-center`}
                  />
                </label>
              ))}
            </div>
            {GROWTH_KINDS.map(kind =>
              errors[kind] ? (
                <span key={kind} className="text-xs font-bold text-red-700">
                  {errors[kind]}
                </span>
              ) : null
            )}
            {errors.empty && <span className="text-xs font-bold text-red-700">{errors.empty}</span>}
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold text-brand-olive/70">הערה (לא חובה)</span>
              <input
                type="text"
                maxLength={300}
                value={draft.notes}
                onChange={e => setDraft(d => ({ ...d, notes: e.target.value }))}
                placeholder="למשל: נמדד בטיפת חלב"
                className={inputClass}
              />
            </label>
            <div className="flex gap-2">
              <button type="submit" className="flex-1 bg-brand-sage text-white py-2.5 rounded-lg text-sm font-bold shadow-soft">
                {editingId ? 'שמירת שינויים' : 'שמירת מדידה'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setDraft(emptyDraft());
                    setErrors({});
                  }}
                  className="flex-1 bg-white text-brand-olive/80 py-2.5 rounded-lg text-sm font-bold border border-brand-sand"
                >
                  ביטול
                </button>
              )}
            </div>
          </form>

          {/* History */}
          {list.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-serif font-bold text-sm text-brand-olive">כל המדידות</h3>
              <ul className="flex flex-col gap-1.5">
                {list.map(m => (
                  <li key={m.id} className="flex items-center justify-between gap-2 border border-brand-sand/50 rounded-lg p-2.5">
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-xs font-bold text-brand-olive">{formatLocalDateHe(m.date)}</span>
                      <span className="text-xs font-semibold text-brand-olive/75">
                        {GROWTH_KINDS.filter(k => measurementValue(m, k) !== undefined)
                          .map(k => {
                            const point = assessMeasurement(profile, m, k);
                            const value = formatGrowthValue(k, measurementValue(m, k) as number);
                            return point ? `${GROWTH_LABELS[k].short} ${value} (${formatPercentile(point.percentile)})` : `${GROWTH_LABELS[k].short} ${value}`;
                          })
                          .join(' · ')}
                      </span>
                      {m.notes && <span className="text-[11px] font-semibold text-brand-olive/55 truncate">{m.notes}</span>}
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(m)}
                        aria-label={`עריכת המדידה מ-${formatLocalDateHe(m.date)}`}
                        className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-brand-cream text-brand-sage"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(m)}
                        aria-label={`מחיקת המדידה מ-${formatLocalDateHe(m.date)}`}
                        className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-red-50 text-red-700"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-[11px] font-semibold text-brand-olive/60 leading-relaxed">
            האחוזון מראה איפה המדידה נמצאת ביחס לתינוקות באותו גיל ומין (עקומות ארגון הבריאות העולמי, עד גיל שנתיים). גדילה
            יציבה לאורך עקומה חשובה יותר ממספר בודד. את המשמעות של המדידות מפרשים האחות בטיפת חלב או רופא/ת הילדים.
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
};
