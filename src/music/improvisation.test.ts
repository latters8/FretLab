import { describe, expect, it } from 'vitest';
import { generateMelodyEvents } from './generators';
import { getStyleRule } from './styleRules';
import { createHarmonyContext, isUsablePitch, pitchClass } from './melodyTheory';
import type { FretLabArrangement, FretLabGenre } from '../types/song';

const SCALE = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];

function arrangement(seed: number, genre: FretLabGenre = 'Rock', bars = 4): FretLabArrangement {
  const chordNotes = [
    ['E', 'G', 'B'],
    ['C', 'E', 'G'],
    ['D', 'F#', 'A'],
    ['E', 'G', 'B'],
  ];
  return {
    title: 'Test',
    genre,
    key: 'E',
    mode: 'minor',
    bpm: 120,
    timeSignature: { beats: 4, noteValue: 4 },
    bars,
    seed,
    sections: [{ name: 'Verse', startBar: 0, bars }],
    chords: Array.from({ length: bars }, (_, bar) => ({
      track: 'chords' as const,
      chord: bar % 4 === 0 ? 'Em' : bar % 4 === 1 ? 'C' : bar % 4 === 2 ? 'D' : 'Em',
      notes: chordNotes[bar % 4],
      beatStart: bar * 4,
      durationBeats: 4,
      velocity: 0.8,
    })),
    melody: [],
    bass: [],
    drums: [],
  };
}

const GENRES: FretLabGenre[] = [
  'Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Blues', 'Blues Rock',
  'Funk', 'Classical', 'Jazz', 'Country', 'Punk Rock', 'Neo Soul',
];

describe('рандомная импровизация', () => {
  it('держит правила стиля: гармония, опора на сильной доле, плотность', () => {
    GENRES.forEach(genre => {
      const style = getStyleRule(genre);
      const value = arrangement(11, genre, 8);
      const melody = generateMelodyEvents(value, SCALE, 'random');
      const sounding = melody.filter(note => !note.isRest);

      expect(sounding.length).toBeGreaterThan(8);

      sounding.forEach(note => {
        // 1. Нота уместна в гармонии своего такта.
        const chord = value.chords.find(item =>
          item.beatStart <= note.beatStart && item.beatStart + item.durationBeats > note.beatStart);
        const context = createHarmonyContext(SCALE, chord?.notes ?? [], style.allowBlueNotes);
        expect(isUsablePitch(pitchClass(note.pitch), context)).toBe(true);

        // 2. На сильной доле — опора: аккордовая точка.
        if (Math.abs(note.beatStart % 4) < 0.001) {
          expect((chord?.notes ?? []).map(item => pitchClass(item)))
            .toContain(pitchClass(note.pitch));
        }
      });

      // 3. Плотность не выходит за рамки правила стиля.
      const limit = style.melodyDensityPerBar.max;
      for (let bar = 0; bar < value.bars; bar++) {
        const count = sounding.filter(note =>
          note.beatStart >= bar * 4 && note.beatStart < (bar + 1) * 4,
        ).length;
        expect(count).toBeLessThanOrEqual(limit);
        expect(count).toBeGreaterThan(0);
      }
    });
  });

  it('играется в комфортной позиции: без открытых струн и верхних ладов', () => {
    GENRES.forEach(genre => {
      const value = arrangement(23, genre, 8);
      const melody = generateMelodyEvents(value, SCALE, 'random');

      melody.filter(note => !note.isRest).forEach(note => {
        expect(note.string).toBeGreaterThanOrEqual(0);
        expect(note.string).toBeLessThanOrEqual(5);
        expect(note.fret).toBeGreaterThan(0);
        expect(note.fret).toBeLessThanOrEqual(18);
      });
    });
  });

  it('даёт больше разнообразия, чем стилистические ходы', () => {
    const signatures = (rhythm: 'style' | 'random') => {
      const result = new Set<string>();
      for (let seed = 1; seed <= 16; seed++) {
        const melody = generateMelodyEvents(arrangement(seed), SCALE, rhythm);
        const firstBar = melody.filter(note => note.beatStart < 4 && !note.isRest);
        result.add(firstBar.map(note => `${note.pitch}:${note.durationBeats}`).join(' '));
      }
      return result;
    };

    const style = signatures('style');
    const random = signatures('random');

    // Рандомный режим не должен повторяться: каждый сид — своя музыка.
    expect(random.size).toBeGreaterThanOrEqual(12);
    expect(random.size).toBeGreaterThan(style.size);
  });

  it('остаётся в том же регистре, что и стилевые ходы', () => {
    const fretsOf = (rhythm: 'style' | 'random') => {
      const frets: number[] = [];
      for (let seed = 1; seed <= 10; seed++) {
        generateMelodyEvents(arrangement(seed), SCALE, rhythm)
          .filter(note => !note.isRest)
          .forEach(note => frets.push(note.fret ?? 0));
      }
      return frets;
    };

    const random = fretsOf('random');
    const average = random.reduce((sum, fret) => sum + fret, 0) / random.length;

    // Импровизация не должна уводить руку на верхние лады.
    expect(average).toBeLessThan(11);
    expect(random.filter(fret => fret > 12).length / random.length).toBeLessThan(0.25);
  });

  it('строит фразу из нот, а не из повторов одной длительности', () => {
    const durations = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) {
      generateMelodyEvents(arrangement(seed), SCALE, 'random')
        .filter(note => !note.isRest)
        .forEach(note => durations.add(note.duration ?? ''));
    }
    expect(durations.size).toBeGreaterThanOrEqual(3);
  });
});
