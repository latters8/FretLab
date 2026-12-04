import { describe, expect, it } from 'vitest';
import { generateArrangement } from '../engines/ArrangementCoordinator';
import { createPhraseSeed, generateSmartLick } from '../services/AIEngine';
import { MAX_VARIATION } from './generators';
import { buildDiatonicChords } from './diatonic';
import { buildModeProgression } from './progression';
import { getStyleForMode } from './styleRules';
import { MODE_INTERVALS, type Mode } from './tonic';
import type { FretLabArrangement } from '../types/song';

const ALL_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const TS = { beats: 4, noteValue: 4 };

function scaleOf(keyNote: string, mode: string): string[] {
  const rootIndex = ALL_NOTES.indexOf(keyNote);
  if (rootIndex === -1) return [];
  const intervals = MODE_INTERVALS[mode as Mode] ?? MODE_INTERVALS.major;
  return intervals.map(interval => ALL_NOTES[(rootIndex + interval) % 12]);
}

function arrangement(
  seed: number,
  bars: number,
  chords: { name: string; notes: string[] }[],
  genre: FretLabArrangement['genre'],
): FretLabArrangement {
  return {
    title: 'Test',
    genre,
    key: 'C',
    mode: 'major',
    bpm: 120,
    timeSignature: TS,
    bars,
    seed,
    sections: [{ name: 'Verse', startBar: 0, bars }],
    chords: chords.map((chord, index) => ({
      track: 'chords' as const,
      chord: chord.name,
      notes: chord.notes,
      beatStart: index * TS.beats,
      durationBeats: TS.beats,
      velocity: 0.8,
    })),
    melody: [],
    bass: [],
    drums: [],
  };
}

/** Подпись ноты: высота, длительность и пауза. */
const noteSignature = (notes: { pitch?: string; duration?: string; isRest?: boolean }[]) =>
  notes.map(note => `${note.pitch ?? ''}:${note.duration ?? ''}:${note.isRest ? 'r' : 's'}`).join('|');

describe('Общий источник аккордов', () => {
  it('одинаковый номер вариации даёт одинаковую фразу на главной и в соло-генераторе', () => {
    const cases: { key: string; mode: string; seed: number }[] = [
      { key: 'C', mode: 'major', seed: 424242 },
      { key: 'E', mode: 'minor', seed: 777777 },
      { key: 'A', mode: 'dorian', seed: 31337 },
      { key: 'E', mode: 'blues', seed: 5150 },
      { key: 'G', mode: 'mixolydian', seed: 909090 },
    ];

    cases.forEach(({ key, mode, seed }) => {
      const scale = scaleOf(key, mode);
      const diatonic = buildDiatonicChords(scale);
      const { progression } = buildModeProgression({
        keyNote: key,
        mode,
        diatonicChords: diatonic,
        scaleNotes: scale,
        seed,
      });

      const main = generateSmartLick(scale, key, mode, 120, TS, seed, 4, progression);
      const solo = generateArrangement(
        arrangement(seed, 4, progression, getStyleForMode(mode)),
        'random',
        scale,
      ).melody;

      expect(noteSignature(main.notes), `${key} ${mode} №${seed}`).toBe(noteSignature(solo));
    });
  });

  it('прогрессия детерминирована номером вариации', () => {
    const scale = scaleOf('C', 'major');
    const diatonic = buildDiatonicChords(scale);
    const build = (seed: number) => buildModeProgression({
      keyNote: 'C',
      mode: 'major',
      diatonicChords: diatonic,
      scaleNotes: scale,
      seed,
    }).progression.map(chord => chord.name).join('-');

    expect(build(12345)).toBe(build(12345));
    expect(build(12345)).not.toBe(build(54321));
  });

  it('у блюза — его собственная гармония', () => {
    const scale = scaleOf('E', 'blues');
    const { progression } = buildModeProgression({
      keyNote: 'E',
      mode: 'blues',
      diatonicChords: buildDiatonicChords(scale),
      scaleNotes: scale,
      seed: 1,
    });

    expect(progression.length).toBe(4);
    expect(progression.map(chord => chord.name)).toContain('E7');
    progression.forEach(chord => expect(chord.notes.length).toBeGreaterThan(0));
  });

  it('номер вариации главной и соло-генератора живут в одном диапазоне', () => {
    for (let attempt = 0; attempt < 50; attempt++) {
      const seed = createPhraseSeed();
      expect(seed).toBeGreaterThanOrEqual(1);
      expect(seed).toBeLessThanOrEqual(MAX_VARIATION);
    }
    expect(MAX_VARIATION).toBe(999999);
  });
});
