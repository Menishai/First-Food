import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, AlertCircle, Edit3, Trash2 } from 'lucide-react';
import { Attempt, FoodItem } from '../types';
import { formatLocalDateHe } from '../utils/babyUtils';
import { extractAttemptSymptomsAndNotes, formatReactionDetails } from '../data/symptoms';
import { countEatenExposures, REQUIRED_EXPOSURES } from '../utils/security';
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
  focusAttemptId?: string | null;
  autoEditReaction?: boolean;
  onEditAttempt: (attemptId: string, updated: Partial<Attempt>) => Promise<boolean> | boolean | void;
  onDeleteAttempt: (attemptId: string) => void;
  onOpenLightbox: (src: string) => void;
}

export const FoodHistoryView: React.FC<FoodHistoryViewProps> = ({
  food,
  focusAttemptId,
  autoEditReaction = false,
  onEditAttempt,
  onDeleteAttempt,
  onOpenLightbox,
}) => {
  const babySex = useFoodContext().activeProfile?.sex;
  const [editingAttemptId, setEditingAttemptId] = useState<string | null>(() =>
    autoEditReaction && focusAttemptId && food.attempts.some(a => a.id === focusAttemptId)
      ? focusAttemptId
      : null
  );
  const [reactionEditId, setReactionEditId] = useState<string | null>(() =>
    autoEditReaction && focusAttemptId && food.attempts.some(a => a.id === focusAttemptId)
      ? focusAttemptId
      : null
  );

  useEffect(() => {
    if (!focusAttemptId) return;
    if (autoEditReaction && food.attempts.some(a => a.id === focusAttemptId)) {
      setEditingAttemptId(focusAttemptId);
      setReactionEditId(focusAttemptId);
    }
    const el = document.getElementById(`attempt-card-${focusAttemptId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focusAttemptId, autoEditReaction, food.attempts]);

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
      setReactionEditId(null);
    }
  };

  if (food.attempts.length === 0) return null;

  const eatenExposures = countEatenExposures(food.attempts);
  const chronological = [...food.attempts].reverse();
  const hasAllergy = food.status === 'רגישות/תגובה';

  return (
    <div className="flex flex-col gap-5">
      {/* Exposure Progress & Reactions Strip (replaces misleading preference+allergy LineChart & drops recharts from modal) */}
      <div className="bg-white border border-brand-sand/50 rounded-xl p-4 shadow-soft flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="bg-brand-cream p-1.5 rounded border border-brand-sand/50 text-brand-sage shadow-soft">
              <CheckCircle2 size={14} strokeWidth={2.5} />
            </div>
            <div>
              <h3 className="text-sm font-serif font-bold text-brand-olive leading-tight">מעקב חשיפות ותגובות</h3>
              <p className="text-xs font-semibold text-brand-olive/70">
                {hasAllergy
                  ? 'תועד חשד לתגובה אלרגית — נדרש ייעוץ רופא'
                  : eatenExposures >= REQUIRED_EXPOSURES
                    ? `הוכנס לתפריט (${eatenExposures} טעימות שנאכלו)`
                    : `${eatenExposures} מתוך ${REQUIRED_EXPOSURES} טעימות שנאכלו`}
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border shrink-0 ${
              hasAllergy
                ? 'bg-red-50 text-red-800 border-red-200'
                : eatenExposures >= REQUIRED_EXPOSURES
                  ? 'bg-brand-on-primary-container text-brand-sage border-brand-sage/20'
                  : 'bg-brand-cream text-brand-sage border-brand-sand'
            }`}
          >
            {hasAllergy ? '⚠️ רגישות' : `${Math.min(eatenExposures, REQUIRED_EXPOSURES)}/${REQUIRED_EXPOSURES}`}
          </span>
        </div>

        {/* 3-slot Exposure Progress Bar */}
        <div className="grid grid-cols-3 gap-1.5" aria-label={`התקדמות חשיפות: ${Math.min(eatenExposures, REQUIRED_EXPOSURES)} מתוך ${REQUIRED_EXPOSURES}`}>
          {Array.from({ length: REQUIRED_EXPOSURES }).map((_, i) => (
            <div
              key={i}
              className={`h-2 rounded-full transition-all ${
                hasAllergy
                  ? 'bg-red-200'
                  : i < eatenExposures
                    ? 'bg-brand-sage'
                    : 'bg-brand-sand'
              }`}
            />
          ))}
        </div>

        {/* Chronological Reaction Pills (separates preference reactions from medical alerts) */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {chronological.map((a, idx) => {
            const isAllergic = a.reaction === 'תגובה אלרגית';
            const emoji =
              a.reaction === 'אהב/ה'
                ? '😍'
                : a.reaction === 'ניטרלי'
                  ? '😐'
                  : a.reaction === 'סירב/ה'
                    ? '🙅'
                    : '⚠️';
            const cls =
              a.reaction === 'אהב/ה'
                ? 'bg-brand-on-primary-container/70 text-brand-sage border-brand-sage/25'
                : isAllergic
                  ? 'bg-red-100 text-red-800 border-red-300 ring-1 ring-red-200'
                  : a.reaction === 'סירב/ה'
                    ? 'bg-amber-50 text-amber-900 border-amber-200'
                    : 'bg-brand-sand/60 text-brand-olive border-brand-sand';
            return (
              <span
                key={a.id}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-bold ${cls}`}
              >
                <span className="text-brand-olive/70">#{idx + 1}</span>
                <span>{emoji}</span>
                <span>{reactionLabel(a.reaction, babySex)}</span>
                <span className="text-[11px] font-semibold opacity-80">{AMOUNT_ICONS[a.amount]}</span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Attempts Timeline */}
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
            const isHighlighted = focusAttemptId === attempt.id;

            return (
              <div
                key={attempt.id}
                id={`attempt-card-${attempt.id}`}
                className="flex items-start gap-3 relative z-10"
              >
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

                <div
                  className={`flex-1 bg-white p-3.5 rounded-xl border shadow-soft transition-all ${
                    isHighlighted ? 'border-brand-sage ring-2 ring-brand-sage/20' : 'border-brand-sand/50'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2 mb-1.5">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-brand-olive">טעימה של {food.name}</p>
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
                        className={`text-xs px-2 py-1 rounded font-bold flex items-center gap-1 shadow-soft border ${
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
                        {attempt.reaction === 'תגובה אלרגית' && <AlertCircle size={11} strokeWidth={2.5} />}
                        <span>{reactionLabel(attempt.reaction, babySex)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReactionEditId(null);
                          setEditingAttemptId(editingAttemptId === attempt.id ? null : attempt.id);
                        }}
                        title="עריכת טעימה"
                        aria-label="עריכת טעימה"
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-brand-olive/75 hover:text-brand-sage hover:bg-brand-cream transition-colors"
                      >
                        <Edit3 size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAttempt(attempt.id)}
                        title="מחיקת טעימה"
                        aria-label="מחיקת טעימה"
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-brand-olive/75 hover:text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  {editingAttemptId === attempt.id ? (
                    <AttemptForm
                      key={`${attempt.id}-${reactionEditId === attempt.id ? 'react' : 'edit'}`}
                      mode="edit"
                      food={food}
                      babySex={babySex}
                      initialAttempt={attempt}
                      initialReactionOverride={reactionEditId === attempt.id ? 'תגובה אלרגית' : undefined}
                      onSubmit={(values) => handleSaveEdit(attempt.id, values)}
                      onCancel={() => {
                        setEditingAttemptId(null);
                        setReactionEditId(null);
                      }}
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
                        <div className="text-sm text-brand-olive/80 mt-2 bg-brand-cream/30 p-2.5 rounded-lg italic font-medium leading-relaxed border border-brand-sand/30">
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
