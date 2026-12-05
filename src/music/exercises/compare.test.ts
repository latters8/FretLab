import { describe, expect, it } from 'vitest';
import {
  comparePerformance,
  midiFromNoteName,
  noteNameFromMidi,
  type PlayedNote,
  type ReferenceNote,
} from './compare';

const reference: ReferenceNote[] = [
  { time: 0, duration: 0.5, pitch: 60 },
  { time: 0.5, duration: 0.5, pitch: 62 },
  { time: 1, duration: 0.5, pitch: 64 },
  { time: 1.5, duration: 0.5, pitch: 65 },
];

describe('comparePerformance', () => {
  it('gives full marks for an exact take', () => {
    const played: PlayedNote[] = reference.map((note) => ({ ...note }));
    const result = comparePerformance(reference, played);
    expect(result.matched).toBe(4);
    expect(result.accuracy).toBe(1);
    expect(result.coverage).toBe(1);
    expect(result.timingErrorMs).toBeCloseTo(0, 5);
    expect(result.divergences).toHaveLength(0);
  });

  it('finds the offset of a late recording', () => {
    const played: PlayedNote[] = reference.map((note) => ({ ...note, time: note.time + 0.12 }));
    const result = comparePerformance(reference, played);
    expect(result.matched).toBe(4);
    expect(result.offsetMs).toBe(120);
    expect(result.timingErrorMs).toBeCloseTo(0, 5);
  });

  it('reports a wrong pitch as a divergence', () => {
    const played: PlayedNote[] = reference.map((note, index) =>
      index === 1 ? { ...note, pitch: 63 } : { ...note },
    );
    const result = comparePerformance(reference, played);
    expect(result.matched).toBe(3);
    expect(result.accuracy).toBeCloseTo(0.75, 5);
    expect(result.divergences).toHaveLength(1);
    expect(result.divergences[0].kind).toBe('wrong-pitch');
    expect(result.divergences[0].expectedPitch).toBe(62);
    expect(result.divergences[0].playedPitch).toBe(63);
  });

  it('reports a skipped note as missed', () => {
    const played: PlayedNote[] = reference.filter((note) => note.pitch !== 62);
    const result = comparePerformance(reference, played);
    expect(result.matched).toBe(3);
    expect(result.coverage).toBeCloseTo(0.75, 5);
    const missed = result.divergences.filter((item) => item.kind === 'missed');
    expect(missed).toHaveLength(1);
    expect(missed[0].playedPitch).toBeNull();
  });

  it('does not let a missed note steal its neighbour', () => {
    // Плотная шестнадцатая сетка: пропущенная нота стоит вплотную к следующей,
    // и наивное сопоставление отдало бы соседнюю ноту «в долг».
    const fast: ReferenceNote[] = [
      { time: 0, duration: 0.25, pitch: 60 },
      { time: 0.25, duration: 0.25, pitch: 62 },
      { time: 0.5, duration: 0.25, pitch: 64 },
      { time: 0.75, duration: 0.25, pitch: 65 },
    ];
    const played: PlayedNote[] = fast
      .filter((_, index) => index !== 1)
      .map((note) => ({ ...note }));
    const result = comparePerformance(fast, played);
    expect(result.matched).toBe(3);
    expect(result.divergences).toHaveLength(1);
    expect(result.divergences[0].kind).toBe('missed');
    expect(result.divergences[0].time).toBeCloseTo(0.25, 5);
  });

  it('counts notes that are not in the reference', () => {
    const played: PlayedNote[] = [
      ...reference.map((note) => ({ ...note })),
      { time: 2, duration: 0.5, pitch: 67 },
    ];
    const result = comparePerformance(reference, played);
    expect(result.extras).toBe(1);
  });

  it('spots an octave too low', () => {
    const played: PlayedNote[] = reference.map((note) => ({ ...note, pitch: note.pitch - 12 }));
    const result = comparePerformance(reference, played);
    expect(result.matched).toBe(0);
    expect(result.octaveHint).toBe(-12);
  });

  it('survives an empty recording', () => {
    const result = comparePerformance(reference, []);
    expect(result.matched).toBe(0);
    expect(result.coverage).toBe(0);
    expect(result.divergences).toHaveLength(4);
    expect(result.timingErrorMs).toBeNull();
    // Пустая запись не даёт сдвига — край диапазона поиска показывать нечего.
    expect(result.offsetMs).toBe(0);
  });

  it('survives an empty reference', () => {
    const result = comparePerformance([], []);
    expect(result.referenceCount).toBe(0);
    expect(result.accuracy).toBe(0);
  });
});

describe('note helpers', () => {
  it('converts a note name to MIDI', () => {
    expect(midiFromNoteName('E', 2)).toBe(40);
    expect(midiFromNoteName('A', 4)).toBe(69);
  });

  it('converts MIDI to a note name', () => {
    expect(noteNameFromMidi(40)).toBe('E2');
    expect(noteNameFromMidi(69)).toBe('A4');
  });
});
