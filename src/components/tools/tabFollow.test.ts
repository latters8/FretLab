import { describe, expect, it } from 'vitest';
import { TAB_FOLLOW_RATIO, tabScrollTarget } from './tabFollow';

describe('tabScrollTarget', () => {
  it('keeps the active note at the same spot of the window', () => {
    const clientWidth = 600;
    const target = tabScrollTarget(900, clientWidth, 5000);
    expect(target).toBeCloseTo(900 - clientWidth * TAB_FOLLOW_RATIO, 5);
  });

  it('moves the window together with the note', () => {
    const clientWidth = 600;
    const first = tabScrollTarget(900, clientWidth, 5000);
    const second = tabScrollTarget(960, clientWidth, 5000);
    expect(second - first).toBeCloseTo(60, 5);
  });

  it('never scrolls before the start of the tab', () => {
    expect(tabScrollTarget(10, 600, 5000)).toBe(0);
  });

  it('never scrolls past the end of the tab', () => {
    expect(tabScrollTarget(9000, 600, 2006)).toBe(2006);
  });

  it('keeps the tab at the start when the window has no width yet', () => {
    expect(tabScrollTarget(500, 0, 2006)).toBe(0);
  });
});
