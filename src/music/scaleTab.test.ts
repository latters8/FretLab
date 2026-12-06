import { describe, expect, it } from 'vitest';
import { STANDARD_TUNING } from '../config/fingering';
import {
  buildScaleTab,
  noteToPitchClass,
  scalePlayback,
  scalePosition,
  scaleTabRange,
  type ScaleTabNote,
} from './scaleTab';

const A_MINOR_PENTATONIC = ['A', 'C', 'D', 'E', 'G'];
const A_MINOR_BLUES = ['A', 'C', 'D', 'Eb', 'E', 'G'];
const E_MINOR = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];
const E_MAJOR = ['E', 'F#', 'G#', 'A', 'B', 'C#', 'D#'];

/** Высота звука в стандартном строе для пары «струна + лад». */
function pitchOf(note: ScaleTabNote): number {
  return STANDARD_TUNING[note.string] + note.fret;
}

function pitchClassOf(note: ScaleTabNote): number {
  return ((pitchOf(note) % 12) + 12) % 12;
}

/** Ноты позиции в виде «струна-лад», в порядке как в табулатуре. */
function shape(notes: ScaleTabNote[]): string[] {
  return notes.map((note) => `${note.string}-${note.fret}`);
}

describe('noteToPitchClass', () => {
  it('reads plain note names', () => {
    expect(noteToPitchClass('C')).toBe(0);
    expect(noteToPitchClass('F#')).toBe(6);
    expect(noteToPitchClass('A')).toBe(9);
  });

  it('reads enharmonic spellings and octave marks', () => {
    expect(noteToPitchClass('Bb')).toBe(10);
    expect(noteToPitchClass('Eb')).toBe(3);
    expect(noteToPitchClass('E2')).toBe(4);
  });

  it('rejects nonsense', () => {
    expect(noteToPitchClass('')).toBeNull();
    expect(noteToPitchClass('H')).toBeNull();
    expect(noteToPitchClass(undefined)).toBeNull();
  });
});

describe('scalePosition', () => {
  it('puts the tonic near the middle of the neck', () => {
    expect(scalePosition('A')).toBe(5);
    expect(scalePosition('C')).toBe(8);
    expect(scalePosition('G')).toBe(3);
    expect(scalePosition('E')).toBe(0);
  });

  it('never leaves the board', () => {
    for (const root of ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']) {
      const position = scalePosition(root);
      expect(position).toBeGreaterThanOrEqual(0);
      expect(position).toBeLessThanOrEqual(12);
    }
  });
});

describe('buildScaleTab', () => {
  it('builds the classic A minor pentatonic box', () => {
    expect(shape(buildScaleTab({ scaleNotes: A_MINOR_PENTATONIC }))).toEqual([
      '5-5', '5-8',
      '4-5', '4-7',
      '3-5', '3-7',
      '2-5', '2-7',
      '1-5', '1-8',
      '0-5', '0-8',
    ]);
  });

  it('builds the open E natural minor box', () => {
    expect(shape(buildScaleTab({ scaleNotes: E_MINOR }))).toEqual([
      '5-0', '5-2', '5-3',
      '4-0', '4-2', '4-3',
      '3-0', '3-2', '3-4',
      '2-0', '2-2', '2-4',
      '1-1', '1-3',
      '0-0', '0-2', '0-3',
    ]);
  });

  it('builds the A minor blues box with the blue note', () => {
    expect(shape(buildScaleTab({ scaleNotes: A_MINOR_BLUES }))).toEqual([
      '5-5', '5-8',
      '4-5', '4-6', '4-7',
      '3-5', '3-7',
      '2-5', '2-7', '2-8',
      '1-5', '1-8',
      '0-5', '0-8',
    ]);
  });

  it('builds the E major box', () => {
    expect(shape(buildScaleTab({ scaleNotes: E_MAJOR }))).toEqual([
      '5-0', '5-2', '5-4',
      '4-0', '4-2', '4-4',
      '3-1', '3-2', '3-4',
      '2-1', '2-2', '2-4',
      '1-2', '1-4',
      '0-0', '0-2', '0-4',
    ]);
  });

  it('keeps only notes of the scale', () => {
    const scale = new Set(A_MINOR_PENTATONIC.map((name) => noteToPitchClass(name)));

    for (const note of buildScaleTab({ scaleNotes: A_MINOR_PENTATONIC })) {
      expect(scale.has(pitchClassOf(note))).toBe(true);
    }
  });

  it('keeps the whole shape inside one position', () => {
    const notes = buildScaleTab({ scaleNotes: E_MINOR });
    const range = scaleTabRange(notes);

    expect(range).not.toBeNull();
    expect(range!.from).toBeGreaterThanOrEqual(scalePosition('E'));
    expect(range!.to).toBeLessThanOrEqual(scalePosition('E') + 5);
  });

  it('covers every string of the neck', () => {
    for (const scale of [A_MINOR_PENTATONIC, A_MINOR_BLUES, E_MINOR, E_MAJOR]) {
      const strings = new Set(buildScaleTab({ scaleNotes: scale }).map((note) => note.string));
      expect([...strings].sort(), scale.join('-')).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });

  it('respects the requested position', () => {
    const notes = buildScaleTab({ scaleNotes: A_MINOR_PENTATONIC, position: 10 });

    expect(notes.length).toBeGreaterThan(0);
    expect(Math.min(...notes.map((note) => note.fret))).toBeGreaterThanOrEqual(10);
  });

  it('stays inside the fret limit', () => {
    const notes = buildScaleTab({ scaleNotes: A_MINOR_PENTATONIC, position: 20, maxFret: 24 });

    for (const note of notes) {
      expect(note.fret).toBeLessThanOrEqual(24);
    }
  });

  it('returns nothing for an empty or broken scale', () => {
    expect(buildScaleTab({ scaleNotes: [] })).toEqual([]);
    expect(buildScaleTab({ scaleNotes: ['H', 'X'] })).toEqual([]);
  });
});

describe('scaleTabRange', () => {
  it('reports the frets of the position', () => {
    const notes = buildScaleTab({ scaleNotes: A_MINOR_PENTATONIC });

    expect(scaleTabRange(notes)).toEqual({ from: 5, to: 8 });
  });

  it('has no range for an empty position', () => {
    expect(scaleTabRange([])).toBeNull();
  });
});

describe('scalePlayback', () => {
  it('plays the position up and back down', () => {
    const notes = buildScaleTab({ scaleNotes: A_MINOR_PENTATONIC });
    const steps = scalePlayback(notes);

    expect(steps.length).toBe(notes.length * 2 - 1);
    expect(steps.slice(0, notes.length).map((step) => step.index)).toEqual(
      notes.map((_, index) => index),
    );
    expect(steps.slice(notes.length).map((step) => step.index)).toEqual(
      notes.slice(0, -1).map((_, index) => notes.length - 2 - index),
    );
  });

  it('keeps the same notes on the way back', () => {
    const notes = buildScaleTab({ scaleNotes: A_MINOR_PENTATONIC });
    const steps = scalePlayback(notes);
    const up = steps.slice(0, notes.length).map((step) => `${step.note.string}-${step.note.fret}`);
    const down = steps.slice(notes.length).map((step) => `${step.note.string}-${step.note.fret}`);

    expect(down).toEqual(up.slice(0, -1).reverse());
  });
});
