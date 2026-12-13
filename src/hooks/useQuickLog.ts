import { useCallback } from 'react';
import { useFoodContext } from '../context';
import { useToast } from '../components/ToastProvider';
import type { FoodItem, Reaction } from '../types';
import { getLocalDateString } from '../utils/babyUtils';
import { reactionLabel } from '../utils/gender';
import { getDefaultPreparationForFood } from '../utils/insights';
import { tapFeedback } from '../native/shell';

/**
 * Logs today's taste in one tap, with an undo toast. Returns false (and logs
 * nothing) for an allergen whose first-exposure warning has not been read, so
 * the caller can open the food sheet instead.
 */
export const useQuickLog = () => {
  const { activeProfile, addAttempt, deleteAttempt } = useFoodContext();
  const { showToast } = useToast();

  return useCallback(
    (food: FoodItem, reaction: Reaction): boolean => {
      if (food.isAllergen && !food.allergenWarningAcknowledged) {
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
