import type { EatingSkillId, FeedingStyle, TextureMilestoneId } from '../types';

export interface MilestoneMeta<T extends string> {
  id: T;
  label: string;
  ageHint: string;
  desc: string;
  icon: string;
}

export const FEEDING_STYLE_OPTIONS: readonly {
  id: FeedingStyle;
  label: string;
  shortDesc: string;
  icon: string;
}[] = [
  { id: 'purees', label: 'מחיות וכפית', shortDesc: 'מעבר הדרגתי ממחיות למרקמים', icon: '🥣' },
  { id: 'mixed', label: 'משולב', shortDesc: 'מחיות בכפית וגם אוכל אצבעות', icon: '🥄' },
  { id: 'blw', label: 'אוכל אצבעות (BLW)', shortDesc: 'אכילה עצמאית מהתחלה', icon: '🖐️' },
];

export const TEXTURE_MILESTONES: readonly MilestoneMeta<TextureMilestoneId>[] = [
  {
    id: 'smooth_puree',
    label: 'מחית חלקה',
    ageHint: '6 ח׳',
    desc: 'מרקם חלק ואחיד ללא גושים',
    icon: '🥣',
  },
  {
    id: 'mashed_lumpy',
    label: 'מעוך וגושים רכים',
    ageHint: '7–8 ח׳',
    desc: 'מעוך במזלג, מרקם גס ורך לתרגול לעיסה',
    icon: '🍴',
  },
  {
    id: 'soft_strips_blw',
    label: 'רצועות רכות (BLW)',
    ageHint: '6–8 ח׳',
    desc: 'רצועות רכות בגודל שתי אצבעות לאחיזת כף יד',
    icon: '🥕',
  },
  {
    id: 'soft_cubes_pincer',
    label: 'קוביות רכות (ביס)',
    ageHint: '9–10 ח׳',
    desc: 'חתיכות קטנות ורכות מאוד בגודל גרגר חומוס',
    icon: '🫐',
  },
  {
    id: 'family_food',
    label: 'אוכל משפחתי מותאם',
    ageHint: '12+ ח׳',
    desc: 'ארוחות המשפחה (רך, חתוך בבטחה וללא תוספת מלח)',
    icon: '🍽️',
  },
];

export const EATING_SKILLS: readonly MilestoneMeta<EatingSkillId>[] = [
  {
    id: 'open_cup',
    label: 'שתייה מכוס פתוחה',
    ageHint: '6+ ח׳',
    desc: 'לגימות מים קטנות מכוס פתוחה בעזרת ההורה',
    icon: '🥤',
  },
  {
    id: 'straw_cup',
    label: 'שתייה מקשית',
    ageHint: '7–9 ח׳',
    desc: 'שאיבה עצמאית מקשית רכה',
    icon: '🧋',
  },
  {
    id: 'self_spoon',
    label: 'אחיזת כפית',
    ageHint: '7–10 ח׳',
    desc: 'הבאת כפית טעונה לפה באופן עצמאי',
    icon: '🥄',
  },
  {
    id: 'pincer_grasp',
    label: 'אחיזת פינצטה',
    ageHint: '8–10 ח׳',
    desc: 'איסוף פירורים וחתיכות קטנות באגודל ואצבע',
    icon: '🤏',
  },
  {
    id: 'independent_meal',
    label: 'אכילה עצמאית בארוחה',
    ageHint: '10–12 ח׳',
    desc: 'השתתפות פעילה ועצמאית בארוחות המשפחה',
    icon: '⭐',
  },
];

export const VALID_FEEDING_STYLES: readonly FeedingStyle[] = ['purees', 'blw', 'mixed'];
export const VALID_TEXTURE_IDS: readonly TextureMilestoneId[] = TEXTURE_MILESTONES.map(m => m.id);
export const VALID_SKILL_IDS: readonly EatingSkillId[] = EATING_SKILLS.map(s => s.id);
