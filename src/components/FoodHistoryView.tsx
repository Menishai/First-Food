import React, { useState, useRef } from 'react';
import { Calendar, TrendingUp, AlertCircle, Edit3, Trash2, Image as ImageIcon } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Amount, Attempt, FoodItem, Preparation, Reaction } from '../types';
import { formatLocalDateHe, getLocalDateString } from '../utils/babyUtils';
import { compressImage } from '../utils/security';
import { useToast } from './ToastProvider';
import { REACTION_SYMPTOMS, formatReactionDetails } from '../data/symptoms';
import { useFoodContext } from '../context';
import { usePremium } from '../premium/PremiumProvider';
import { FREE_PHOTO_LIMIT, countStoredPhotos } from '../premium/config';
import { reactionLabel } from '../utils/gender';

const AMOUNTS: Amount[] = ['טעימה', 'חצי מנה', 'מנה שלמה'];
const REACTIONS: Reaction[] = ['אהב/ה', 'ניטרלי', 'סירב/ה', 'תגובה אלרגית'];
const PREPARATIONS: Preparation[] = ['טחון', 'מעוך', 'מאודה', 'מבושל', 'חי', 'אחר'];
const SYMPTOMS = REACTION_SYMPTOMS;
const AMOUNT_ICONS: Record<string, string> = {
  'טעימה': '🥄',
  'חצי מנה': '🥣',
  'מנה שלמה': '🍲',
};

const toggleSymptomInText = (currentText: string, symptom: string): string => {
  const parts = currentText
    .split(',')
    .map(p => p.trim())
    .filter(Boolean);
  const exists = parts.includes(symptom);
  const updated = exists ? parts.filter(p => p !== symptom) : [...parts, symptom];
  return updated.join(', ');
};

const renderNotes = (text: string) => {
  const parts = text.split(/\*(.*?)\*/);
  return parts.map((part, index) => {
    if (index % 2 === 1) {
      return (
        <strong key={index} className="font-bold text-brand-olive not-italic">
          {part}
        </strong>
      );
    }
    return <span key={index}>{part}</span>;
  });
};

interface FoodHistoryViewProps {
  food: FoodItem;
  onEditAttempt: (attemptId: string, updated: Partial<Attempt>) => void;
  onDeleteAttempt: (attemptId: string) => void;
  onOpenLightbox: (src: string) => void;
}

export const FoodHistoryView: React.FC<FoodHistoryViewProps> = ({
  food,
  onEditAttempt,
  onDeleteAttempt,
  onOpenLightbox,
}) => {
  const { showToast } = useToast();
  const { activeProfile, profiles } = useFoodContext();
  const babySex = activeProfile?.sex;
  const premium = usePremium();
  const [editingAttemptId, setEditingAttemptId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editAmount, setEditAmount] = useState<Amount>('טעימה');
  const [editReaction, setEditReaction] = useState<Reaction>('אהב/ה');
  const [editPreparation, setEditPreparation] = useState<Preparation>('טחון');
  const [editNotes, setEditNotes] = useState('');
  const [editPhoto, setEditPhoto] = useState<string | undefined>(undefined);
  const editPhotoRef = useRef<HTMLInputElement>(null);

  const handleStartEdit = (attempt: Attempt) => {
    setEditingAttemptId(attempt.id);
    setEditDate(attempt.date);
    setEditAmount(attempt.amount);
    setEditReaction(attempt.reaction);
    setEditPreparation(attempt.preparation || 'טחון');
    setEditNotes(attempt.notes || '');
    setEditPhoto(attempt.photo);
  };

  const handleSaveEdit = (attemptId: string) => {
    const original = food.attempts.find(a => a.id === attemptId);
    const editingReaction = editReaction === 'תגובה אלרגית';
    onEditAttempt(attemptId, {
      // A logged time only makes sense for the day it was logged.
      ...(original && original.date !== editDate ? { time: undefined } : {}),
      // Severity/onset belong to an allergic-reaction entry only.
      ...(!editingReaction ? { reactionDetails: undefined } : {}),
      date: editDate,
      amount: editAmount,
      reaction: editReaction,
      preparation: editPreparation,
      notes: editNotes,
      photo: editPhoto,
    });
    setEditingAttemptId(null);
  };

  const handleEditPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImage(file, 320, 0.76);
      setEditPhoto(compressed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'שגיאה בטעינת התמונה';
      showToast(msg, { type: 'error' });
    }
  };

  if (food.attempts.length === 0) return null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2.5">
        <h3 className="text-sm font-serif font-bold flex items-center gap-1.5 text-brand-olive">
          <div className="bg-brand-cream p-1.5 rounded border border-brand-sand/50 text-brand-sage shadow-soft">
            <TrendingUp size={14} strokeWidth={2.5} />
          </div>
          מגמת התקדמות
        </h3>

        <div
          className="flex flex-wrap items-center gap-2.5 text-xs font-bold text-brand-olive/70 bg-white border border-brand-sand p-2 rounded-lg shadow-soft"
          dir="rtl"
        >
          <span className="text-brand-sage">מקרא:</span>
          <span>🥄 טעימה</span>
          <span>🥣 חצי מנה</span>
          <span>🍲 מנה שלמה</span>
        </div>

        <div className="h-44 w-full bg-white border border-brand-sand/40 rounded-lg p-3 shadow-soft" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={[...food.attempts].reverse().map((a, i) => ({
                name: `ט#${i + 1}`,
                date: formatLocalDateHe(a.date),
                reactionValue:
                  a.reaction === 'אהב/ה' ? 3 : a.reaction === 'ניטרלי' ? 2 : a.reaction === 'סירב/ה' ? 1 : 0,
                reaction: a.reaction,
                amount: a.amount,
              }))}
              margin={{ top: 10, right: 10, bottom: 0, left: -25 }}
            >
              <CartesianGrid strokeDasharray="6 6" vertical={false} stroke="#EFEEEB" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 500 }} />
              <YAxis
                domain={[0, 3]}
                ticks={[0, 1, 2, 3]}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => (val === 3 ? '😍' : val === 2 ? '😐' : val === 1 ? '🙅' : '⚠️')}
                tick={{ fontSize: 13 }}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: '8px',
                  border: '1px solid #EFEEEB',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                  textAlign: 'right',
                  fontSize: '11px',
                  fontWeight: 'bold',
                }}
                formatter={(_val: unknown, _name: unknown, props: { payload?: { reaction?: string; amount?: string } }) => [
                  `${props.payload?.reaction || ''} ${AMOUNT_ICONS[props.payload?.amount || ''] || ''}`,
                  'תגובה',
                ]}
                labelFormatter={(label, payload) => payload?.[0]?.payload?.date || label}
              />
              <Line
                type="monotone"
                dataKey="reactionValue"
                stroke="#475B4C"
                strokeWidth={2}
                dot={{ r: 3, strokeWidth: 1.5, fill: '#fff', stroke: '#475B4C' }}
                activeDot={{ r: 5, fill: '#475B4C', stroke: '#fff', strokeWidth: 1.5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-serif font-bold flex items-center gap-1.5 text-brand-olive">
          <div className="bg-brand-cream p-1.5 rounded border border-brand-sand/50 text-brand-sage shadow-soft">
            <Calendar size={14} strokeWidth={2.5} />
          </div>
          כל הטעימות ({food.attempts.length})
        </h3>
        <div className="flex flex-col gap-3 relative">
          <div className="absolute top-0 bottom-0 right-[15px] w-0.5 bg-brand-sand/60 -z-0" />
          {food.attempts.map((attempt, index) => (
            <div key={attempt.id} className="flex items-start gap-3 relative z-10">
              <div
                className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center shadow-soft border-2 border-white ${
                  attempt.reaction === 'אהב/ה'
                    ? 'bg-brand-sage text-white'
                    : attempt.reaction === 'תגובה אלרגית'
                      ? 'bg-red-600 text-white'
                      : 'bg-brand-sand text-brand-olive'
                }`}
              >
                <span className="text-xs font-bold">{food.attempts.length - index}</span>
              </div>

              <div className="flex-1 bg-white p-4 rounded-lg border border-brand-sand/40 shadow-soft">
                <div className="flex justify-between items-start gap-2 mb-1.5">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-brand-olive">טעימה של {food.name}</p>
                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                      <span className="text-xs font-bold text-brand-olive/70">
                        {formatLocalDateHe(attempt.date)}
                        {attempt.time ? ` · ${attempt.time}` : ''}
                      </span>
                      <span className="text-brand-sand text-xs">•</span>
                      <span className="text-xs font-bold text-brand-sage">
                        {AMOUNT_ICONS[attempt.amount]} {attempt.amount}
                      </span>
                      {attempt.preparation && (
                        <>
                          <span className="text-brand-sand text-xs">•</span>
                          <span className="text-xs font-semibold text-brand-olive/70">
                            {attempt.preparation}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <div
                      className={`text-xs px-2 py-0.5 rounded font-bold flex items-center gap-1 shadow-soft border ${
                        attempt.reaction === 'אהב/ה'
                          ? 'bg-brand-on-primary-container text-brand-sage border-brand-sage/20'
                          : attempt.reaction === 'תגובה אלרגית'
                            ? 'bg-red-100 text-red-800 border-red-200'
                            : attempt.reaction === 'סירב/ה'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-brand-sand/80 text-brand-olive border-brand-sand'
                      }`}
                    >
                      {attempt.reaction === 'אהב/ה' && <span className="text-xs">😍</span>}
                      {attempt.reaction === 'ניטרלי' && <span className="text-xs">😐</span>}
                      {attempt.reaction === 'סירב/ה' && <span className="text-xs">🙅</span>}
                      {attempt.reaction === 'תגובה אלרגית' && <AlertCircle size={10} strokeWidth={2.5} />}
                      <span>{reactionLabel(attempt.reaction, babySex)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleStartEdit(attempt)}
                      title="עריכת טעימה"
                      aria-label="עריכת טעימה"
                      className="p-1.5 rounded text-brand-olive/70 hover:text-brand-sage hover:bg-brand-cream transition-colors"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAttempt(attempt.id)}
                      title="מחיקת טעימה"
                      aria-label="מחיקת טעימה"
                      className="p-1.5 rounded text-brand-olive/70 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {editingAttemptId === attempt.id ? (
                  <div className="flex flex-col gap-2.5 mt-3 bg-brand-cream/30 p-3 rounded-lg border border-brand-sand/50 text-right">
                    <div className="text-xs font-bold text-brand-sage">עריכת פרטי טעימה</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-bold text-brand-olive/70">תאריך</label>
                        <input
                          type="date"
                          max={getLocalDateString()}
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="p-1.5 bg-white border border-brand-sand rounded text-xs text-brand-olive outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-bold text-brand-olive/70">כמות</label>
                        <select
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value as Amount)}
                          className="p-1.5 bg-white border border-brand-sand rounded text-xs text-brand-olive outline-none"
                        >
                          {AMOUNTS.map(a => (
                            <option key={a} value={a}>{AMOUNT_ICONS[a]} {a}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-bold text-brand-olive/70">תגובה</label>
                        <select
                          value={editReaction}
                          onChange={(e) => setEditReaction(e.target.value as Reaction)}
                          className="p-1.5 bg-white border border-brand-sand rounded text-xs text-brand-olive outline-none"
                        >
                          {REACTIONS.map(r => (
                            <option key={r} value={r}>{reactionLabel(r, babySex)}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-bold text-brand-olive/70">צורת הגשה</label>
                        <select
                          value={editPreparation}
                          onChange={(e) => setEditPreparation(e.target.value as Preparation)}
                          className="p-1.5 bg-white border border-brand-sand rounded text-xs text-brand-olive outline-none"
                        >
                          {PREPARATIONS.map(p => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {editReaction === 'תגובה אלרגית' && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {SYMPTOMS.map(s => {
                          const isSelected = editNotes.split(',').map(p => p.trim()).includes(s);
                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setEditNotes(toggleSymptomInText(editNotes, s))}
                              className={`py-0.5 px-2 text-xs font-bold rounded border ${
                                isSelected
                                  ? 'bg-red-700 text-white border-red-700'
                                  : 'bg-white text-red-800 border-red-200'
                              }`}
                            >
                              {s}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-col gap-1">
                      <label className="text-xs font-bold text-brand-olive/70">הערות</label>
                      <input
                        type="text"
                        maxLength={2000}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        className="p-1.5 bg-white border border-brand-sand rounded text-xs text-brand-olive outline-none"
                        placeholder="הערות..."
                      />
                    </div>

                    {/* Photo editing */}
                    <div className="flex items-center gap-2.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          // Adding a photo to an entry without one counts toward the free limit; replacing does not.
                          const original = food.attempts.find(a => a.id === editingAttemptId);
                          const adding = !editPhoto && !original?.photo;
                          if (adding && countStoredPhotos(profiles) >= FREE_PHOTO_LIMIT && !premium.requirePremium('photos')) return;
                          editPhotoRef.current?.click();
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-brand-sand rounded text-xs font-bold text-brand-sage hover:bg-brand-cream"
                      >
                        <ImageIcon size={12} />
                        {editPhoto ? 'החלפת תמונה' : 'הוספת תמונה'}
                      </button>
                      <input
                        type="file"
                        ref={editPhotoRef}
                        onChange={handleEditPhotoChange}
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                      />
                      {editPhoto && (
                        <div className="relative w-10 h-10 rounded overflow-hidden border border-brand-sand">
                          <img src={editPhoto} alt="תמונה" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setEditPhoto(undefined)}
                            aria-label="הסרת תמונה"
                            className="absolute -top-1 -left-1 w-4 h-4 bg-red-600 text-white rounded-full text-xs flex items-center justify-center font-bold"
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(attempt.id)}
                        className="flex-1 bg-brand-sage text-white py-1.5 rounded text-xs font-bold hover:bg-brand-sage/90 transition-colors shadow-soft"
                      >
                        שמירה
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingAttemptId(null)}
                        className="flex-1 bg-brand-cream border border-brand-sand text-brand-olive/70 py-1.5 rounded text-xs font-bold hover:bg-brand-cream/80 transition-colors"
                      >
                        ביטול
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {attempt.photo && (
                      <div className="mt-2 w-20 h-20 rounded-lg overflow-hidden border border-brand-sand shadow-soft cursor-pointer relative group active:scale-95 transition-all mb-2">
                        <img
                          src={attempt.photo}
                          alt="טעימה"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          onClick={() => onOpenLightbox(attempt.photo || '')}
                        />
                      </div>
                    )}
                    {attempt.reaction === 'תגובה אלרגית' && attempt.reactionDetails &&
                      formatReactionDetails(attempt.reactionDetails, { includeSymptoms: false }) && (
                        <p className="text-xs font-bold text-red-800 mt-2">
                          {formatReactionDetails(attempt.reactionDetails, { includeSymptoms: false })}
                        </p>
                      )}
                    {attempt.notes && (
                      <div className="text-xs text-brand-olive/80 mt-2 bg-brand-cream/30 p-2.5 rounded-lg italic font-medium leading-relaxed border border-brand-sand/30">
                        {renderNotes(attempt.notes)}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
