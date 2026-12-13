import type { Attempt, FoodItem, Reaction } from '../types';

let counter = 0;

export const attempt = (reaction: Reaction, date = '2026-12-01', id = `a${++counter}`): Attempt => ({
  id,
  date,
  amount: 'טעימה',
  reaction,
});

export const food = (id: string, attempts: Attempt[] = [], extra: Partial<FoodItem> = {}): FoodItem => ({
  id,
  name: `food ${id}`,
  icon: '🍽️',
  category: 'ירקות',
  isAllergen: false,
  status: 'נעול',
  attempts,
  ...extra,
});
