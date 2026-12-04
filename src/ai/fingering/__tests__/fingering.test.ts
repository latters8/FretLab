import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FINGERING_OPTIONS,
  STANDARD_TUNING,
  getPossiblePositions,
  getPossiblePositionsByPitchClass,
  snapToPlayable,
  solveFingering,
  type FingeringNote,
} from '../index';

const C4 = 60;
const E2 = 40;
const E4 = 64;

function note(pitch: number, start = 0): FingeringNote {
  return { pitch, start, duration: 1, velocity: 0.8 };
}

function soundedMidi(item: FingeringNote): number {
  return STANDARD_TUNING[item.string as number] + (item.fret as number);
}

describe('getPossiblePositions', () => {
  it('returns every physical position of a note', () => {
    const positions = getPossiblePositions(C4, DEFAULT_FINGERING_OPTIONS);

    expect(positions.length).toBeGreaterThan(0);
    positions.forEach(position => {
      expect(position.midi).toBe(C4);
      expect(position.string).toBeGreaterThanOrEqual(0);
      expect(position.string).toBeLessThanOrEqual(5);
      expect(position.fret).toBeGreaterThanOrEqual(0);
      expect(position.fret).toBeLessThanOrEqual(24);
    });
  });

  it('honours the open-string switch', () => {
    const withOpen = getPossiblePositions(E4, { ...DEFAULT_FINGERING_OPTIONS, allowOpenStrings: true });
    const withoutOpen = getPossiblePositions(E4, { ...DEFAULT_FINGERING_OPTIONS, allowOpenStrings: false });

    expect(withOpen.some(position => position.fret === 0)).toBe(true);
    expect(withoutOpen.some(position => position.fret === 0)).toBe(false);
  });

  it('returns an empty list for a note outside the instrument', () => {
    expect(getPossiblePositions(20, DEFAULT_FINGERING_OPTIONS)).toEqual([]);
  });

  it('finds every octave of a pitch class', () => {
    const positions = getPossiblePositionsByPitchClass(0, DEFAULT_FINGERING_OPTIONS);
    const octaves = new Set(positions.map(position => position.midi));

    expect(octaves.size).toBeGreaterThan(1);
    positions.forEach(position => expect(position.midi % 12).toBe(0));
  });
});

describe('snapToPlayable', () => {
  it('keeps a playable note untouched', () => {
    expect(snapToPlayable(C4, DEFAULT_FINGERING_OPTIONS)).toBe(C4);
  });

  it('snaps an unplayable note to the closest playable height', () => {
    const snapped = snapToPlayable(36, DEFAULT_FINGERING_OPTIONS);

    expect(snapped).not.toBeNull();
    expect(Math.abs((snapped as number) - 36)).toBeLessThanOrEqual(12);
    expect(getPossiblePositions(snapped as number, DEFAULT_FINGERING_OPTIONS).length).toBeGreaterThan(0);
  });

  it('returns null when nothing is playable', () => {
    expect(snapToPlayable(20, DEFAULT_FINGERING_OPTIONS)).toBeNull();
  });
});

describe('solveFingering', () => {
  it('assigns a playable position to every note of the C major scale', () => {
    const scale = [60, 62, 64, 65, 67, 69, 71, 72].map((pitch, index) => note(pitch, index));
    const solved = solveFingering(scale, DEFAULT_FINGERING_OPTIONS);

    expect(solved).toHaveLength(scale.length);
    solved.forEach((item, index) => {
      expect(item.string).toBeGreaterThanOrEqual(0);
      expect(item.string).toBeLessThanOrEqual(5);
      expect(item.fret).toBeGreaterThanOrEqual(0);
      expect(item.fret).toBeLessThanOrEqual(24);
      expect(item.pitch).toBe(scale[index].pitch);
      // аппликатура действительно звучит заявленной нотой
      expect(soundedMidi(item)).toBe(item.pitch);
    });

    // соседние ноты не требуют растяжки шире maxFretSpan.
    // Открытая струна исключается: на ней кисть не удерживается,
    // поэтому она не создаёт растяжки между позициями.
    const maxSpan = DEFAULT_FINGERING_OPTIONS.maxFretSpan as number;
    for (let index = 1; index < solved.length; index++) {
      const previousFret = solved[index - 1].fret as number;
      const fret = solved[index].fret as number;
      if (previousFret === 0 || fret === 0) continue;
      expect(Math.abs(fret - previousFret)).toBeLessThanOrEqual(maxSpan);
    }
  });

  it('keeps the scale inside a reachable hand stretch', () => {
    const scale = [60, 62, 64, 65, 67, 69, 71, 72].map((pitch, index) => note(pitch, index));
    const solved = solveFingering(scale, { ...DEFAULT_FINGERING_OPTIONS, allowOpenStrings: false });

    const maxSpan = DEFAULT_FINGERING_OPTIONS.maxFretSpan as number;
    for (let index = 1; index < solved.length; index++) {
      const span = Math.abs((solved[index].fret as number) - (solved[index - 1].fret as number));
      expect(span).toBeLessThanOrEqual(maxSpan);
    }
  });

  it('marks the left-hand position for every note', () => {
    const scale = [60, 62, 64, 65, 67, 69, 71, 72].map((pitch, index) => note(pitch, index));
    const solved = solveFingering(scale, DEFAULT_FINGERING_OPTIONS);

    solved.forEach(item => {
      expect(item.position).toBeGreaterThanOrEqual(0);
      expect(item.position).toBeLessThanOrEqual(24);
    });
  });

  it('prefers open strings when the phrase sits in the open position', () => {
    // A2 — D3 — G3 — C4: арпеджио в открытой позиции, три ноты есть на открытых струнах.
    const arpeggio = [45, 50, 55, 60].map((pitch, index) => note(pitch, index));

    const withOpen = solveFingering(arpeggio, { ...DEFAULT_FINGERING_OPTIONS, allowOpenStrings: true });
    const withoutOpen = solveFingering(arpeggio, { ...DEFAULT_FINGERING_OPTIONS, allowOpenStrings: false });

    expect(withOpen).toHaveLength(arpeggio.length);
    expect(withOpen.filter(item => item.fret === 0).length).toBeGreaterThanOrEqual(3);
    expect(withoutOpen.some(item => item.fret === 0)).toBe(false);
  });

  it('keeps a C major arpeggio playable', () => {
    const arpeggio = [C4, E4, 67, 72].map((pitch, index) => note(pitch, index));
    const solved = solveFingering(arpeggio, DEFAULT_FINGERING_OPTIONS);

    expect(solved).toHaveLength(arpeggio.length);
    solved.forEach((item, index) => {
      expect(soundedMidi(item)).toBe(arpeggio[index].pitch);
    });

    // ни одной паре соседних нот не нужна растяжка шире maxFretSpan
    const maxSpan = DEFAULT_FINGERING_OPTIONS.maxFretSpan as number;
    for (let index = 1; index < solved.length; index++) {
      const previousFret = solved[index - 1].fret as number;
      const fret = solved[index].fret as number;
      if (previousFret === 0 || fret === 0) continue;
      expect(Math.abs(fret - previousFret)).toBeLessThanOrEqual(maxSpan);
    }
  });

  it('routes an impossible stretch through another string', () => {
    const solved = solveFingering([note(E2), note(E4)], DEFAULT_FINGERING_OPTIONS);

    expect(solved).toHaveLength(2);
    expect(solved[0].string).not.toBe(solved[1].string);
    // растяжка на 24 лада невозможна — лад остаётся в пределах грифа
    expect(Math.max(...solved.map(item => item.fret as number))).toBeLessThanOrEqual(12);
  });

  it('drops a note outside the guitar range', () => {
    expect(solveFingering([note(20)], DEFAULT_FINGERING_OPTIONS)).toEqual([]);
  });

  it('does not crash on a fully unplayable sequence', () => {
    const unplayable = [10, 15, 20, 25].map((pitch, index) => note(pitch, index));

    expect(() => solveFingering(unplayable, DEFAULT_FINGERING_OPTIONS)).not.toThrow();
    expect(solveFingering(unplayable, DEFAULT_FINGERING_OPTIONS)).toEqual([]);
  });

  it('does not mutate the input', () => {
    const input = [note(C4), note(E4)];
    const snapshot = JSON.parse(JSON.stringify(input));

    solveFingering(input, DEFAULT_FINGERING_OPTIONS);

    expect(input).toEqual(snapshot);
  });

  it('is deterministic', () => {
    const input = [60, 64, 67, 71, 72, 69, 65, 62].map((pitch, index) => note(pitch, index));

    expect(solveFingering(input, DEFAULT_FINGERING_OPTIONS)).toEqual(solveFingering(input, DEFAULT_FINGERING_OPTIONS));
  });

  it('solves 1000 notes in less than 200 ms', () => {
    const notes = Array.from({ length: 1000 }, (_, index) => note(60 + (index % 12), index));

    const started = performance.now();
    const solved = solveFingering(notes, DEFAULT_FINGERING_OPTIONS);
    const elapsed = performance.now() - started;

    expect(solved).toHaveLength(1000);
    expect(elapsed).toBeLessThan(200);
  });
});
