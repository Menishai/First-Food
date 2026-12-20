import { useCallback } from 'react';
import { useFoodContext } from '../context';
import { useToast } from '../components/ToastProvider';
import type { FoodItem, Reaction } from '../types';
import { getLocalDateString } from '../utils/babyUtils';
import { reactionLabel } from '../utils/gender';
import { getDefaultPreparationForFood, getQuickLogBlockReason } from '../utils/insights';
import { tapFeedback } from '../native/shell';

/**
 * Logs today's taste in one tap, with an undo toast. Returns false (and logs
 * nothing) when a food has a prior suspected allergic reaction (must go through
 * the doctor-approval gate) or is an allergen whose first-exposure warning has
 * not been read, so the caller opens the food sheet instead.
 */
export const useQuickLog = () => {
  const { activeProfile, addAttempt, deleteAttempt } = useFoodContext();
  const { showToast } = useToast();

  return useCallback(
    (food: FoodItem, reaction: Reaction): boolean => {
      const blockReason = getQuickLogBlockReason(food);
      if (blockReason === 'reaction') {
        showToast(
          `תועדה תגובה אלרגית ל${food.name} — פתחנו את כרטיס המאכל לאישור רפואי לפני חשיפה נוספת.`,
          { type: 'warning' }
        );
        return false;
      }
      if (blockReason === 'allergen-ack') {
        showToast(`${food.name} הוא אלרגן — פתחנו את הפרטים והאזהרות לפני החשיפה הראשונה.`, { type: 'warning' });
        return false;
      }
      const createdId = addAttempt(food.id, {
        date: getLocalDateString(),
        amount: 'טעימה',
        reaction,
        preparation: getDefaultPreparationForFood(food),
        notes: '',
      });
      tapFeedback();
      showToast(`נרשמה טעימה של ${food.name} (${reactionLabel(reaction, activeProfile?.sex)})`, {
        type: 'success',
        actionLabel: 'ביטול',
        onAction: () => {
          deleteAttempt(food.id, createdId);
          showToast(`הטעימה של ${food.name} בוטלה`, { type: 'info' });
        },
      });
      return true;
    },
    [activeProfile?.sex, addAttempt, deleteAttempt, showToast]
  );
};
