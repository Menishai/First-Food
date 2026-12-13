import { describe, expect, it } from 'vitest';
import { decideHistoryAction, hashToNav, navToHash, stackAfterPop } from '../utils/navigation';

describe('hash <-> screen', () => {
  it('round-trips tabs, foods and sheets', () => {
    for (const state of [
      { tab: 'home', foodId: null, overlay: null },
      { tab: 'foods', foodId: 'f13', overlay: null },
      { tab: 'home', foodId: null, overlay: 'safety' },
      { tab: 'calendar', foodId: null, overlay: 'list-done' },
    ] as const) {
      expect(hashToNav(navToHash(state))).toEqual(state);
    }
  });

  it('falls back to Home for unknown hashes', () => {
    expect(hashToNav('#/nowhere/else')).toEqual({ tab: 'home', foodId: null, overlay: null });
    expect(hashToNav('')).toEqual({ tab: 'home', foodId: null, overlay: null });
  });
});

describe('decideHistoryAction', () => {
  it('pushes when a sheet opens and goes back when it closes', () => {
    expect(decideHistoryAction(['#/foods'], '#/foods/food/f1')).toEqual({ type: 'push' });
    expect(decideHistoryAction(['#/foods', '#/foods/food/f1'], '#/foods')).toEqual({ type: 'back', steps: 1 });
  });

  it('goes back several steps when a sheet opened from a list closes both', () => {
    const stack = ['#/home', '#/home/list-done', '#/home/food/f1'];
    expect(decideHistoryAction(stack, '#/home')).toEqual({ type: 'back', steps: 2 });
  });

  it('replaces between non-Home tabs so Back does not cycle through tabs', () => {
    expect(decideHistoryAction(['#/home', '#/foods'], '#/calendar')).toEqual({ type: 'replace' });
    expect(decideHistoryAction(['#/home'], '#/foods')).toEqual({ type: 'push' });
  });

  it('does nothing when the screen has not changed', () => {
    expect(decideHistoryAction(['#/home'], '#/home')).toEqual({ type: 'none' });
  });
});

describe('stackAfterPop', () => {
  it('trims on Back and appends on Forward', () => {
    expect(stackAfterPop(['#/home', '#/foods', '#/foods/food/f1'], '#/foods')).toEqual(['#/home', '#/foods']);
    expect(stackAfterPop(['#/home'], '#/foods')).toEqual(['#/home', '#/foods']);
  });
});
