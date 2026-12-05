/**
 * Сквозная проверка практики на настоящем соло.
 *
 * Берём фрагмент из библиотеки, строим из него эталон так же, как это делает
 * экран практики, и сравниваем с синтетической записью: сдвиг по времени,
 * одна фальшивая нота и одна пропущенная.
 */

import { describe, expect, it } from 'vitest';
import libraryJson from '../../data/legendaryLibrary.json';
import { comparePerformance, type PlayedNote, type ReferenceNote } from '../exercises/compare.ts';
import { mergeTiedNotes } from './analysis.ts';
import { unpackSolo, type PackedSolo } from './library.ts';

const library = libraryJson as unknown as { solos: PackedSolo[] };
const solo = unpackSolo(library.solos[0]);

const BEATS_PER_BAR = solo.timeSignature[0];
const BAR_LENGTH = BEATS_PER_BAR * (4 / solo.timeSignature[1]);
const BAR_TO_SEC = 60 / solo.tempo;

const raw = solo.notes.filter((note) => note.start >= 0 && note.start < BAR_LENGTH * 4);
const fragment = mergeTiedNotes(raw);

const reference: ReferenceNote[] = fragment.map((note) => ({
  time: note.start * BAR_TO_SEC,
  duration: Math.max(0.05, note.duration * BAR_TO_SEC),
  pitch: note.pitch,
}));

describe('practice on a real solo', () => {
  it('keeps the fragment playable', () => {
    expect(reference.length).toBeGreaterThan(10);
    expect(reference.every((note) => note.time >= 0)).toBe(true);
  });

  it('joins the tied notes of the real fragment', () => {
    // В исходных файлах связанные ноты разбиты на две — после склейки их
    // должно стать меньше, но ноты фразы при этом услышаны все.
    expect(fragment.length).toBeLessThan(raw.length);
    const played = fragment.reduce((sum, note) => sum + note.duration, 0);
    const rawPlayed = raw.reduce((sum, note) => sum + note.duration, 0);
    expect(played).toBeCloseTo(rawPlayed, 5);
  });

  it('scores a take with one wrong note and one missed note', () => {
    const offset = 0.08;
    const played: PlayedNote[] = reference
      .filter((_, index) => index !== 4)
      .map((note, index) => ({
        time: note.time + offset,
        duration: note.duration,
        pitch: index === 2 ? note.pitch + 1 : note.pitch,
      }));

    const result = comparePerformance(reference, played);
    expect(result.referenceCount).toBe(reference.length);
    expect(result.offsetMs).toBeCloseTo(80, 0);
    expect(result.matched).toBe(reference.length - 2);
    expect(result.divergences.filter((item) => item.kind === 'wrong-pitch')).toHaveLength(1);
    expect(result.divergences.filter((item) => item.kind === 'missed')).toHaveLength(1);
    expect(result.accuracy).toBeGreaterThan(0.8);
  });

  it('gives full marks for an exact take of the real fragment', () => {
    const played: PlayedNote[] = reference.map((note) => ({ ...note }));
    const result = comparePerformance(reference, played);
    expect(result.matched).toBe(reference.length);
    expect(result.accuracy).toBe(1);
    expect(result.divergences).toHaveLength(0);
  });
});
