import { FoodItem } from '../types';
import { DEVELOPMENTAL_MILESTONES, DevelopmentalMilestone } from '../data/stages';
import { BabySex, gendered } from './gender';

/** Returns YYYY-MM-DD in the user's LOCAL timezone (avoids UTC midnight date-shift bug). */
export const getLocalDateString = (date: Date = new Date()): string => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

/** Parses YYYY-MM-DD strictly in local time to prevent UTC day shift. */
export const parseLocalDate = (dateStr?: string): Date | null => {
  if (!dateStr) return null;
  const parts = dateStr.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(n => Number.isNaN(n))) return null;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  if (Number.isNaN(d.getTime())) return null;
  return d;
};

export const formatLocalDateHe = (dateStr: string): string => {
  const d = parseLocalDate(dateStr);
  if (!d) return dateStr;
  return d.toLocaleDateString('he-IL');
};

/** Returns exact baby age in decimal months, or null if birthDate is missing/invalid/future. */
export const getBabyAgeInMonths = (birthDateStr?: string): number | null => {
  const birthDate = parseLocalDate(birthDateStr);
  if (!birthDate) return null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = today.getTime() - birthDate.getTime();
  if (diffMs < 0) return null; // Reject future dates

  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  return diffDays / 30.4375;
};

export const getBabyAge = (birthDateStr?: string, sex?: BabySex): string | null => {
  const birthDate = parseLocalDate(birthDateStr);
  if (!birthDate) return null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (birthDate.getTime() > today.getTime()) return null;

  let years = today.getFullYear() - birthDate.getFullYear();
  let months = today.getMonth() - birthDate.getMonth();
  let days = today.getDate() - birthDate.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonth = new Date(today.getFullYear(), today.getMonth(), 0);
    days += prevMonth.getDate();
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalMonths = years * 12 + months;
  if (totalMonths < 0) return null;

  const prefix = gendered(sex, { m: 'בן', f: 'בת', n: 'בן/בת' });

  if (totalMonths === 0) {
    if (days === 0) return gendered(sex, { m: 'נולד היום!', f: 'נולדה היום!', n: 'נולד/ה היום!' });
    if (days === 1) return `${prefix} יום אחד`;
    return `${prefix} ${days} ימים`;
  }

  if (totalMonths === 1) {
    return days > 0 ? `${prefix} חודש ו-${days} ימים` : `${prefix} חודש`;
  }

  let ageStr = `${prefix} ${totalMonths} חודשים`;
  if (days === 1) {
    ageStr += ' ויום';
  } else if (days > 1) {
    ageStr += ` ו-${days} ימים`;
  }
  return ageStr;
};

export const getCurrentMilestone = (birthDateStr?: string): DevelopmentalMilestone | null => {
  const ageInMonths = getBabyAgeInMonths(birthDateStr);
  if (ageInMonths === null) return null;

  return (
    DEVELOPMENTAL_MILESTONES.find(m => ageInMonths >= m.minAge && ageInMonths < m.maxAge) ||
    DEVELOPMENTAL_MILESTONES[DEVELOPMENTAL_MILESTONES.length - 1]
  );
};

export const getRecommendedPhaseInfo = (birthDateStr?: string): { phase: number; text: string } => {
  const milestone = getCurrentMilestone(birthDateStr);
  if (!milestone) {
    return { phase: 1, text: 'הזינו תאריך לידה בפרופיל לקבלת המלצה מותאמת לגיל התינוק' };
  }
  return {
    phase: milestone.recommendedStage,
    text: `${milestone.label} (${milestone.title}): ${milestone.desc}`,
  };
};

export const getLast7DaysStats = (foods: FoodItem[]): { name: string; 'מספר טעימות': number }[] => {
  const result = [];
  const allAttemptsList = foods.flatMap(food =>
    food.attempts.map(attempt => ({ ...attempt, foodName: food.name }))
  );

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateString = getLocalDateString(d);
    const count = allAttemptsList.filter(a => a.date === dateString).length;
    result.push({
      name: d.toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric' }),
      'מספר טעימות': count,
    });
  }
  return result;
};

/** Babies born before this week count as premature for feeding milestones. */
export const PRETERM_BEFORE_WEEKS = 37;
const FULL_TERM_WEEKS = 40;

/**
 * The birth date that feeding stages should use. For babies born before 37
 * weeks it is shifted forward to the due date (corrected age) until the
 * chronological age reaches 24 months; otherwise it is the real birth date.
 */
export const getFeedingBirthDate = (birthDate?: string, gestationalWeeks?: number): string | undefined => {
  if (!birthDate || !gestationalWeeks || gestationalWeeks >= PRETERM_BEFORE_WEEKS) return birthDate;
  const chronologicalMonths = getBabyAgeInMonths(birthDate);
  if (chronologicalMonths !== null && chronologicalMonths >= 24) return birthDate;
  const d = parseLocalDate(birthDate);
  if (!d) return birthDate;
  d.setDate(d.getDate() + (FULL_TERM_WEEKS - gestationalWeeks) * 7);
  return getLocalDateString(d);
};

/** True when the feeding birth date differs from the real one (born early, under 24 months). */
export const usesCorrectedAge = (birthDate?: string, gestationalWeeks?: number): boolean =>
  getFeedingBirthDate(birthDate, gestationalWeeks) !== birthDate;

/** Whole days between two local dates (b - a). */
export const daysBetween = (a: string, b: string): number => {
  const da = parseLocalDate(a);
  const db = parseLocalDate(b);
  if (!da || !db) return 0;
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
};

/** Current local time as HH:MM. */
export const getLocalTimeString = (date: Date = new Date()): string =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
