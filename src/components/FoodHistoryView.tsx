import React, { useState } from 'react';
import { Calendar, TrendingUp, AlertCircle, Edit3, Trash2 } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Attempt, FoodItem } from '../types';
import { formatLocalDateHe } from '../utils/babyUtils';
import { extractAttemptSymptomsAndNotes, formatReactionDetails } from '../data/symptoms';
import { useFoodContext } from '../context';
import { reactionLabel } from '../utils/gender';
import { AttemptForm, AttemptFormValues } from './AttemptForm';

const AMOUNT_ICONS: Record<string, string> = {
  'טעימה': '🥄',
  'חצי מנה': '🥣',
  'מנה שלמה': '🍲',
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
  onEditAttempt: (attemptId: string, updated: Partial<Attempt>) => Promise<boolean> | boolean | void;
  onDeleteAttempt: (attemptId: string) => void;
  onOpenLightbox: (src: string) => void;
}

export const FoodHistoryView: React.FC<FoodHistoryViewProps> = ({
  food,
  onEditAttempt,
  onDeleteAttempt,
  onOpenLightbox,
}) => {
  const babySex = useFoodContext().activeProfile?.sex;
  const [editingAttemptId, setEditingAttemptId] = useState<string | null>(null);

  const handleSaveEdit = async (attemptId: string, values: AttemptFormValues) => {
    const saved = await onEditAttempt(attemptId, {
      date: values.date,
      time: values.time,
      amount: values.amount,
      reaction: values.reaction,
      preparation: values.preparation,
      notes: values.notes,
      photo: values.photo,
      reactionDetails: values.reactionDetails,
    });
    if (saved !== false) {
      setEditingAttemptId(null);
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
                reaction: reactionLabel(a.reaction, babySex),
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
          {food.attempts.map((attempt, index) => {
            const { symptoms, notes: freeNotes } = extractAttemptSymptomsAndNotes(attempt);
            const reactionMetaLine =
              attempt.reaction === 'תגובה אלרגית'
                ? formatReactionDetails(attempt.reactionDetails, { includeSymptoms: false })
                : '';

            return (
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
                        onClick={() => setEditingAttemptId(editingAttemptId === attempt.id ? null : attempt.id)}
                        title="עריכת טעימה"
                        aria-label="עריכת טעימה"
                        className="p-2 rounded text-brand-olive/70 hover:text-brand-sage hover:bg-brand-cream transition-colors"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAttempt(attempt.id)}
                        title="מחיקת טעימה"
                        aria-label="מחיקת טעימה"
                        className="p-2 rounded text-brand-olive/70 hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {editingAttemptId === attempt.id ? (
                    <AttemptForm
                      key={attempt.id}
                      mode="edit"
                      food={food}
                      babySex={babySex}
                      initialAttempt={attempt}
                      onSubmit={(values) => handleSaveEdit(attempt.id, values)}
                      onCancel={() => setEditingAttemptId(null)}
                    />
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
                      {attempt.reaction === 'תגובה אלרגית' && (reactionMetaLine || symptoms.length > 0) && (
                        <div className="mt-2 flex flex-col gap-1.5">
                          {reactionMetaLine && (
                            <p className="text-xs font-bold text-red-800">{reactionMetaLine}</p>
                          )}
                          {symptoms.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {symptoms.map(s => (
                                <span
                                  key={s}
                                  className="text-xs font-bold px-2 py-0.5 rounded bg-red-50 text-red-800 border border-red-200"
                                >
                                  {s}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                      {freeNotes && (
                        <div className="text-xs text-brand-olive/80 mt-2 bg-brand-cream/30 p-2.5 rounded-lg italic font-medium leading-relaxed border border-brand-sand/30">
                          {renderNotes(freeNotes)}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
