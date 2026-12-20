import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  format,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  isSameMonth,
  isSameDay,
  eachDayOfInterval,
} from 'date-fns';
import { he } from 'date-fns/locale';
import { ChevronRight, ChevronLeft } from 'lucide-react';
import { parseLocalDate } from '../utils/babyUtils';
import { reactionLabel, type BabySex } from '../utils/gender';

interface CalendarAttempt {
  id: string;
  foodId: string;
  foodName: string;
  foodIcon: string;
  date: string;
  amount: string;
  reaction: string;
}

interface CalendarViewProps {
  attempts: CalendarAttempt[];
  onDateSelect: (date: Date | null) => void;
  selectedDate: Date | null;
  sex?: BabySex;
}

export const CalendarView: React.FC<CalendarViewProps> = ({ attempts, onDateSelect, selectedDate, sex }) => {
  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const today = new Date();
  const isViewingCurrentMonth = isSameMonth(currentMonth, today);

  const nextMonth = () => setCurrentMonth(addMonths(currentMonth, 1));
  const prevMonth = () => setCurrentMonth(subMonths(currentMonth, 1));
  const goToToday = () => {
    setCurrentMonth(new Date());
    onDateSelect(new Date());
  };

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const days = eachDayOfInterval({
    start: startDate,
    end: endDate,
  });

  const getAttemptsForDay = (day: Date) => {
    return attempts.filter(a => {
      const d = parseLocalDate(a.date);
      return d ? isSameDay(d, day) : false;
    });
  };

  const monthAttempts = attempts.filter(a => {
    const d = parseLocalDate(a.date);
    return d ? isSameMonth(d, monthStart) : false;
  });
  const allergiesCount = monthAttempts.filter(a => a.reaction === 'תגובה אלרגית').length;

  const daysName = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

  return (
    <div className="flex flex-col border border-brand-sand/60 rounded-xl shadow-soft overflow-hidden bg-white">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5 bg-white border-b border-brand-sand/50">
        <button
          type="button"
          onClick={prevMonth}
          aria-label="חודש קודם"
          className="p-2 hover:bg-brand-cream rounded-lg transition-all text-brand-sage active:scale-90"
        >
          <ChevronRight size={19} />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="flex flex-col items-center">
            <span className="text-base font-serif font-bold text-brand-olive leading-none mb-0.5">
              {format(currentMonth, 'MMMM', { locale: he })}
            </span>
            <span className="text-xs font-bold text-brand-olive/70">
              {format(currentMonth, 'yyyy')}
            </span>
          </div>

          {!isViewingCurrentMonth && (
            <button
              type="button"
              onClick={goToToday}
              className="text-xs font-bold px-2.5 py-1 rounded-lg bg-brand-cream text-brand-sage border border-brand-sand hover:bg-brand-sand/40 transition-colors"
            >
              היום
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={nextMonth}
          aria-label="חודש הבא"
          className="p-2 hover:bg-brand-cream rounded-lg transition-all text-brand-sage active:scale-90"
        >
          <ChevronLeft size={19} />
        </button>
      </div>

      {/* Days of week */}
      <div className="grid grid-cols-7 border-b border-brand-sand/40 bg-brand-cream/40">
        {daysName.map((day, i) => (
          <div key={i} className="py-2 text-xs font-bold text-brand-olive/70 text-center">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 bg-white">
        {days.map((day, i) => {
          const dayAttempts = getAttemptsForDay(day);
          const isSelected = selectedDate && isSameDay(day, selectedDate);
          const isCurrentMonth = isSameMonth(day, monthStart);
          const isToday = isSameDay(day, today);

          const hasAllergy = dayAttempts.some(a => a.reaction === 'תגובה אלרגית');
          const hasLiked = dayAttempts.some(a => a.reaction === 'אהב/ה');
          const hasOther = dayAttempts.some(a => a.reaction === 'ניטרלי' || a.reaction === 'סירב/ה');

          return (
            <button
              key={i}
              type="button"
              onClick={() => onDateSelect(isSelected ? null : day)}
              className={`relative h-13 flex flex-col items-center justify-center transition-all border-[0.5px] border-brand-sand/30 ${
                !isCurrentMonth ? 'bg-brand-cream/30' : 'bg-white'
              } ${isSelected ? 'bg-brand-sage/10' : 'hover:bg-brand-cream/70'}`}
            >
              <span
                className={`text-xs font-bold leading-none ${
                  !isCurrentMonth
                    ? 'text-brand-olive/70'
                    : isToday
                      ? 'text-brand-sage underline decoration-2 underline-offset-4 font-extrabold'
                      : 'text-brand-olive'
                }`}
              >
                {format(day, 'd')}
              </span>

              <div className="flex gap-0.5 mt-1.5 min-h-[6px]">
                {hasLiked && <div className="w-1.5 h-1.5 rounded-full bg-brand-sage" />}
                {hasOther && <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                {hasAllergy && <div className="w-1.5 h-1.5 rounded-full bg-red-600" />}
              </div>

              {isSelected && (
                <motion.div
                  layoutId="calendar-select"
                  className="absolute inset-0 border-2 border-brand-sage z-10 pointer-events-none"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Footer summary + full 3-color legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-brand-cream/35 border-t border-brand-sand/50">
        <div className="flex items-center gap-4">
          <div className="flex flex-col">
            <span className="text-xs font-bold text-brand-olive/70">טעימות החודש</span>
            <span className="text-lg font-serif font-bold text-brand-olive leading-tight">{monthAttempts.length}</span>
          </div>
          <div className="w-px h-7 bg-brand-sand" />
          <div className="flex flex-col">
            <span className="text-xs font-bold text-brand-olive/70">תגובות אלרגיות</span>
            <span
              className={`text-lg font-serif font-bold leading-tight ${
                allergiesCount > 0 ? 'text-red-600' : 'text-brand-olive'
              }`}
            >
              {allergiesCount}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 bg-white px-3 py-1.5 rounded-lg border border-brand-sand/60 shadow-soft text-xs font-bold text-brand-olive/70">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-brand-sage" />
            {reactionLabel('אהב/ה', sex)}
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            ניטרלי/סירוב
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-600" />
            רגישות
          </span>
        </div>
      </div>
    </div>
  );
};
