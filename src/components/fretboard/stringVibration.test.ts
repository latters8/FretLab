import { describe, expect, it } from 'vitest';
import {
  findStringPosition,
  midiToNote,
  parseNote,
  vibrationAmplitude,
  vibrationDuration,
} from './stringVibration';

/** Открытые струны сверху вниз: 1-я (e) → 6-я (E). */
const STANDARD = ['E', 'B', 'G', 'D', 'A', 'E'];

/** Те же струны, но с настоящей высотой каждой. */
const STANDARD_WITH_OCTAVES = ['E4', 'B3', 'G3', 'D3', 'A2', 'E2'];

describe('midiToNote', () => {
  it('turns a midi number into a note with an octave', () => {
    expect(midiToNote(40)).toBe('E2');
    expect(midiToNote(60)).toBe('C4');
    expect(midiToNote(76)).toBe('E5');
  });

  it('writes sharps', () => {
    expect(midiToNote(61)).toBe('C#4');
  });

  it('is the opposite of parseNote', () => {
    expect(midiToNote(parseNote('A2')?.midi ?? 0)).toBe('A2');
  });
});

describe('parseNote', () => {
  it('reads a note with an octave', () => {
    expect(parseNote('E2')).toEqual({ pitchClass: 'E', octave: 2, midi: 40 });
  });

  it('reads a sharp', () => {
    expect(parseNote('F#3')?.midi).toBe(54);
  });

  it('reads a flat as its sharp twin', () => {
    expect(parseNote('Bb4')?.midi).toBe(70);
  });

  it('rejects a name it cannot read', () => {
    expect(parseNote('H')).toBeNull();
    expect(parseNote('E')).toBeNull();
    expect(parseNote('')).toBeNull();
  });
});

describe('findStringPosition', () => {
  it('finds the open strings', () => {
    expect(findStringPosition('E2', STANDARD)).toEqual({ stringIndex: 5, fret: 0 });
    expect(findStringPosition('A2', STANDARD)).toEqual({ stringIndex: 4, fret: 0 });
    expect(findStringPosition('D3', STANDARD)).toEqual({ stringIndex: 3, fret: 0 });
    expect(findStringPosition('G3', STANDARD)).toEqual({ stringIndex: 2, fret: 0 });
    expect(findStringPosition('B3', STANDARD)).toEqual({ stringIndex: 1, fret: 0 });
    expect(findStringPosition('E4', STANDARD)).toEqual({ stringIndex: 0, fret: 0 });
  });

  it('finds the highest position of a fretted note', () => {
    // C4 — это первый лад второй струны (B3).
    expect(findStringPosition('C4', STANDARD)).toEqual({ stringIndex: 1, fret: 1 });
    // F4 — первый лад первой струны (E4).
    expect(findStringPosition('F4', STANDARD)).toEqual({ stringIndex: 0, fret: 1 });
    // G4 — третий лад первой струны.
    expect(findStringPosition('G4', STANDARD)).toEqual({ stringIndex: 0, fret: 3 });
  });

  it('has no position for a note off the neck', () => {
    expect(findStringPosition('A6', STANDARD)).toBeNull();
    expect(findStringPosition('C1', STANDARD)).toBeNull();
    expect(findStringPosition('не тон', STANDARD)).toBeNull();
  });

  it('follows the tuning', () => {
    // В Drop D шестая струна — D2: нота D2 играется на открытой.
    expect(findStringPosition('D2', ['E', 'B', 'G', 'D', 'A', 'D'])).toEqual({
      stringIndex: 5,
      fret: 0,
    });
  });

  it('follows the real height of the strings', () => {
    // Низкая струна — E2, а не E4: открытая E2 играется на шестой.
    expect(findStringPosition('E2', STANDARD_WITH_OCTAVES)).toEqual({
      stringIndex: 5,
      fret: 0,
    });
    // C4 — первый лад второй струны (B3).
    expect(findStringPosition('C4', STANDARD_WITH_OCTAVES)).toEqual({
      stringIndex: 1,
      fret: 1,
    });
    // В Drop D шестая струна — D2.
    expect(findStringPosition('D2', ['E4', 'B3', 'G3', 'D3', 'A2', 'D2'])).toEqual({
      stringIndex: 5,
      fret: 0,
    });
  });
});

describe('vibration parameters', () => {
  it('grows with the force of the hit', () => {
    expect(vibrationAmplitude(0)).toBeLessThan(vibrationAmplitude(0.5));
    expect(vibrationAmplitude(0.5)).toBeLessThan(vibrationAmplitude(1));
  });

  it('clamps the force', () => {
    expect(vibrationAmplitude(5)).toBe(vibrationAmplitude(1));
    expect(vibrationAmplitude(-1)).toBe(vibrationAmplitude(0));
  });

  it('keeps the vibration inside sensible limits', () => {
    expect(vibrationDuration(0)).toBeGreaterThan(0);
    expect(vibrationDuration(0.01)).toBeLessThan(vibrationDuration(1));
    // Долгая нота упирается в потолок.
    expect(vibrationDuration(100)).toBe(vibrationDuration(3));
  });
});
