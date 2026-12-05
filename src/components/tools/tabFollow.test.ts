import { describe, expect, it } from 'vitest';
import { TAB_BAR_MARGIN, tabBarBounds, tabBarScrollTarget } from './tabFollow';

const START_X = 80;
const SPACING = 60;

/** Партия из трёх тактов по четыре шестнадцатые. */
const notes = [
  { beatStart: 0 },
  { beatStart: 0.25 },
  { beatStart: 0.5 },
  { beatStart: 0.75 },
  { beatStart: 4 },
  { beatStart: 4.25 },
  { beatStart: 4.5 },
  { beatStart: 4.75 },
  { beatStart: 8 },
  { beatStart: 8.25 },
  { beatStart: 8.5 },
  { beatStart: 8.75 },
];

describe('tabBarBounds', () => {
  it('splits the part into bars', () => {
    const bars = tabBarBounds(notes, 4, SPACING, START_X);
    expect(bars).toHaveLength(3);
    expect(bars[0]).toMatchObject({ index: 0, startIndex: 0, startX: START_X });
    expect(bars[1]).toMatchObject({ index: 1, startIndex: 4, startX: START_X + 4 * SPACING });
  });

  it('ends a bar where the next one starts', () => {
    const bars = tabBarBounds(notes, 4, SPACING, START_X);
    expect(bars[0].endX).toBe(bars[1].startX);
  });

  it('ends the last bar at the end of the part', () => {
    const bars = tabBarBounds(notes, 4, SPACING, START_X);
    expect(bars[bars.length - 1].endX).toBe(START_X + notes.length * SPACING);
  });

  it('skips a bar without notes', () => {
    const withGap = [{ beatStart: 0 }, { beatStart: 8 }];
    const bars = tabBarBounds(withGap, 4, SPACING, START_X);
    expect(bars).toHaveLength(2);
    expect(bars[0].index).toBe(0);
    expect(bars[1].index).toBe(2);
  });

  it('has no bars for an empty part', () => {
    expect(tabBarBounds([], 4, SPACING, START_X)).toEqual([]);
  });

  it('has no bars for a broken time signature', () => {
    expect(tabBarBounds(notes, 0, SPACING, START_X)).toEqual([]);
  });
});

describe('tabBarScrollTarget', () => {
  it('puts the bar at the left edge of the window', () => {
    const bars = tabBarBounds(notes, 4, SPACING, START_X);
    const target = tabBarScrollTarget(bars[1], 600, 5000);
    expect(target).toBe(bars[1].startX - TAB_BAR_MARGIN);
  });

  it('never scrolls before the start of the tab', () => {
    const bars = tabBarBounds(notes, 4, SPACING, START_X);
    expect(tabBarScrollTarget(bars[0], 600, 5000)).toBe(0);
  });

  it('never scrolls past the end of the tab', () => {
    const bars = tabBarBounds(notes, 4, SPACING, START_X);
    const maxScroll = 120;
    expect(tabBarScrollTarget(bars[1], 600, maxScroll)).toBe(maxScroll);
  });

  it('keeps the tab at the start when the window has no width yet', () => {
    const bars = tabBarBounds(notes, 4, SPACING, START_X);
    expect(tabBarScrollTarget(bars[1], 0, 5000)).toBe(0);
  });

  it('moves the window a whole bar at a time', () => {
    const bars = tabBarBounds(notes, 4, SPACING, START_X);
    const second = tabBarScrollTarget(bars[1], 600, 5000);
    const third = tabBarScrollTarget(bars[2], 600, 5000);
    expect(third - second).toBe(4 * SPACING);
  });
});
