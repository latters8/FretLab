import { describe, expect, it } from 'vitest';
import { analyzeFragment, detectScales, matchFigure, mergeTiedNotes, rhythmLabel } from './analysis';
import type { ArticulationKind, LegendaryNote } from './types';

function note(
  pitch: number,
  start: number,
  duration = 0.5,
  techniques: ArticulationKind[] = [],
): LegendaryNote {
  return { pitch, start, duration, gate: duration, techniques };
}

describe('analyzeFragment', () => {
  it('returns an empty analysis for an empty fragment', () => {
    const analysis = analyzeFragment([]);
    expect(analysis.noteCount).toBe(0);
    expect(analysis.scales).toEqual([]);
    expect(analysis.figure).toBeNull();
  });

  it('counts notes, bars and pitch range', () => {
    const notes = [note(48, 0), note(50, 1), note(52, 2), note(53, 3)];
    const analysis = analyzeFragment(notes, { beatsPerBar: 4 });
    expect(analysis.noteCount).toBe(4);
    expect(analysis.pitchLow).toBe(48);
    expect(analysis.pitchHigh).toBe(53);
    expect(analysis.barCount).toBe(1);
    expect(analysis.durationBeats).toBeCloseTo(3.5, 5);
  });

  it('finds the position of the hand', () => {
    const notes = [note(45, 0), note(48, 0.5), note(50, 1), note(52, 1.5)];
    const analysis = analyzeFragment(notes);
    expect(analysis.fretLow).not.toBeNull();
    expect(analysis.fretHigh).not.toBeNull();
    expect(analysis.position).not.toBeNull();
    expect(analysis.strings.length).toBeGreaterThan(0);
  });

  it('collects the techniques of the fragment', () => {
    const notes = [note(60, 0, 0.5, ['bend', 'vibrato']), note(62, 0.5, 0.5, ['slide'])];
    const analysis = analyzeFragment(notes);
    expect(analysis.techniques).toContain('bend');
    expect(analysis.techniques).toContain('vibrato');
    expect(analysis.techniques).toContain('slide');
  });

  it('reports the most frequent duration', () => {
    const notes = [
      note(60, 0, 0.25),
      note(62, 0.25, 0.25),
      note(64, 0.5, 0.25),
      note(65, 0.75, 1),
    ];
    const analysis = analyzeFragment(notes);
    expect(analysis.rhythms[0].beats).toBe(0.25);
    expect(analysis.rhythms[0].count).toBe(3);
  });

  it('recognises a well known figure from the library', () => {
    const notes = [note(60, 0, 0.25), note(62, 0.25, 0.25), note(60, 0.5, 0.25)];
    const figure = matchFigure(notes, 0.8);
    expect(figure).not.toBeNull();
    expect(figure?.id).toBe('solo-step-return-up');
    expect(figure?.similarity).toBeCloseTo(1, 5);
    expect(figure?.occurrences).toBe(1);
  });

  it('counts how often a figure repeats in the fragment', () => {
    const notes = [
      note(60, 0, 0.25),
      note(62, 0.25, 0.25),
      note(64, 0.5, 0.25),
      note(65, 0.75, 0.25),
      note(60, 1, 0.25),
      note(62, 1.25, 0.25),
      note(64, 1.5, 0.25),
      note(65, 1.75, 0.25),
    ];
    const figure = matchFigure(notes, 0.8);
    expect(figure?.occurrences).toBeGreaterThanOrEqual(2);
    expect(figure?.similarity).toBeGreaterThan(0.8);
  });

  it('does not call two notes a figure', () => {
    const notes = [note(60, 0, 0.25), note(62, 0.25, 0.25)];
    expect(matchFigure(notes, 0.8)).toBeNull();
  });

  it('tells sixteenths from eighths', () => {
    const notes = [note(60, 0, 0.5), note(62, 0.5, 0.5), note(60, 1, 0.5)];
    const figure = matchFigure(notes, 0.8);
    expect(figure?.id).not.toBe('solo-step-return-up');
  });

  it('does not report a figure for a fragment shorter than the threshold', () => {
    const notes = [note(60, 0, 0.25), note(62, 0.25, 0.25), note(60, 0.5, 0.25)];
    expect(matchFigure(notes, 1.1)).toBeNull();
  });
});

describe('mergeTiedNotes', () => {
  it('joins a tied continuation into one note', () => {
    const merged = mergeTiedNotes([
      note(60, 0, 1),
      note(60, 1, 1, ['legato']),
      note(62, 2, 0.25),
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0].duration).toBe(2);
    expect(merged[0].techniques).toContain('legato');
    expect(merged[1].pitch).toBe(62);
  });

  it('keeps a repeated note that is struck again', () => {
    const merged = mergeTiedNotes([note(60, 0, 1), note(60, 1, 1)]);
    expect(merged).toHaveLength(2);
  });

  it('keeps a tied note that changes pitch apart', () => {
    const merged = mergeTiedNotes([note(60, 0, 1), note(62, 1, 1, ['legato'])]);
    expect(merged).toHaveLength(2);
  });
});

describe('detectScales', () => {
  it('finds the major scale', () => {
    const fits = detectScales([48, 50, 52, 53, 55, 57, 59]);
    expect(fits.map((fit) => fit.id)).toContain('major');
  });

  it('finds the minor pentatonic and prefers it as the simpler scale', () => {
    const fits = detectScales([45, 48, 50, 52, 55]);
    expect(fits[0].id).toBe('pentatonic');
    expect(fits[0].root).toBe(9);
    expect(fits[0].coverage).toBe(1);
  });

  it('reports partial coverage honestly', () => {
    const fits = detectScales([48, 50, 52, 53, 55, 57, 59, 61]);
    const major = fits.find((fit) => fit.id === 'major');
    expect(major?.coverage).toBeLessThan(1);
  });

  it('has no answer for an empty set', () => {
    expect(detectScales([])).toEqual([]);
  });
});

describe('rhythmLabel', () => {
  it('labels sixteenths and quarters', () => {
    expect(rhythmLabel(0.25)).toBe('1/16');
    expect(rhythmLabel(0.5)).toBe('1/8');
    expect(rhythmLabel(1)).toBe('1/4');
    expect(rhythmLabel(4)).toBe('1');
  });
});
