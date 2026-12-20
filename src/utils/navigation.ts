/**
 * Hash-based navigation so the phone's Back button closes sheets instead of
 * leaving the app, and so a URL (or a notification) can open a screen.
 *
 * URL shapes:  #/home  ·  #/foods  ·  #/calendar  ·  #/settings
 *              #/<tab>/food/<foodId>  ·  #/<tab>/safety  ·  #/<tab>/new-food
 *              #/<tab>/list-done  ·  #/<tab>/list-active  ·  #/<tab>/quick-log
 */

export type NavTab = 'home' | 'foods' | 'calendar' | 'settings';
export type NavOverlay =
  | 'safety'
  | 'new-food'
  | 'list-done'
  | 'list-active'
  | 'list-sensitive'
  | 'quick-log'
  | 'meal-log'
  | 'notifications'
  | null;

export interface NavState {
  tab: NavTab;
  foodId: string | null;
  overlay: NavOverlay;
}

const TABS: readonly NavTab[] = ['home', 'foods', 'calendar', 'settings'];
const OVERLAYS: readonly Exclude<NavOverlay, null>[] = [
  'safety',
  'new-food',
  'list-done',
  'list-active',
  'list-sensitive',
  'quick-log',
  'meal-log',
  'notifications',
];

export const HOME_HASH = '#/home';

export const navToHash = (state: NavState): string => {
  const base = `#/${state.tab}`;
  if (state.foodId) return `${base}/food/${encodeURIComponent(state.foodId)}`;
  if (state.overlay) return `${base}/${state.overlay}`;
  return base;
};

export const hashToNav = (hash: string): NavState => {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const tab = (TABS as readonly string[]).includes(parts[0]) ? (parts[0] as NavTab) : 'home';
  if (parts[1] === 'food' && parts[2]) {
    let foodId: string | null = null;
    try {
      foodId = decodeURIComponent(parts[2]).slice(0, 120);
    } catch {
      foodId = null;
    }
    return { tab, foodId, overlay: null };
  }
  const overlay = (OVERLAYS as readonly string[]).includes(parts[1]) ? (parts[1] as NavOverlay) : null;
  return { tab, foodId: null, overlay };
};

const isTabOnly = (hash: string): boolean => {
  const s = hashToNav(hash);
  return !s.foodId && !s.overlay;
};

export type HistoryAction =
  | { type: 'none' }
  | { type: 'back'; steps: number }
  | { type: 'replace' }
  | { type: 'push' };

/**
 * Decides how a state change should touch browser history, given the hashes
 * this session has put on the history stack (last item = current entry).
 * - Returning to a screen already on the stack (closing a sheet, going back to Home) → go back to it
 * - Moving between tabs other than Home → replace, so Back does not cycle through tabs
 * - Anything else (opening a sheet, leaving Home) → push
 */
export const decideHistoryAction = (stack: readonly string[], nextHash: string): HistoryAction => {
  const current = stack.at(-1);
  if (current === nextHash) return { type: 'none' };
  const earlier = stack.slice(0, -1).lastIndexOf(nextHash);
  if (earlier >= 0) return { type: 'back', steps: stack.length - 1 - earlier };
  if (current && current !== HOME_HASH && isTabOnly(current) && isTabOnly(nextHash)) return { type: 'replace' };
  return { type: 'push' };
};

/** Updates the session stack after a popstate (Back or Forward) to `hash`. */
export const stackAfterPop = (stack: readonly string[], hash: string): string[] => {
  const idx = stack.lastIndexOf(hash);
  return idx >= 0 ? stack.slice(0, idx + 1) : [...stack, hash];
};
