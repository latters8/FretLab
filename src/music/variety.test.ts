import { describe, expect, it } from 'vitest';
import { generateMelodyEvents, getGenreNames } from './generators';
import { figuresForStyle, strongFiguresForStyle } from './phraseLibrary';
import { planPhrase } from './phrasePlanner';
import { getStyleRule } from './styleRules';
import { generateSmartLick } from '../services/AIEngine';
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

/** Длительность ноты в долях — по названию из нотации. */
const BEATS: Record<string, number> = {
  '16n': 0.25,
  '8n': 0.5,
  '8n.': 0.75,
  '4n': 1,
  '2n': 2,
  '1n': 4,
};

/** Простой детерминированный генератор случайных чисел — как в движке. */
function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000;
  };
}

describe('разнообразие мелодий', () => {
  it('база фигур достаточно широкая для каждого стиля', () => {
    // Если на стиль приходится пять-шесть ходов, фраза неизбежно
    // повторяет один и тот же рисунок.
    getGenreNames().forEach(genre => {
      expect(figuresForStyle(genre).length).toBeGreaterThanOrEqual(10);
      expect(strongFiguresForStyle(genre).length).toBeGreaterThanOrEqual(5);
    });
  });

  it('разные сиды дают разные мелодии, а не одну и ту же с новыми ладами', () => {
    const signatures = new Set<string>();
    const rhythms = new Set<string>();

    for (let seed = 1; seed <= 12; seed++) {
      const melody = generateMelodyEvents(arrangement(seed), SCALE, 'style');
      const firstBar = melody.filter(note => note.beatStart < 4 && !note.isRest);
      signatures.add(firstBar.map(note => `${note.pitch}:${note.durationBeats}`).join(' '));
      rhythms.add(firstBar.map(note => `${note.durationBeats}`).join(' '));
    }

    // Меняются и высоты, и длительности — иначе «новое» соло отличается
    // от предыдущего только раскладкой по ладам.
    expect(signatures.size).toBeGreaterThanOrEqual(9);
    expect(rhythms.size).toBeGreaterThanOrEqual(6);
  });

  it('внутри фразы одна фигура не повторяется дважды подряд', () => {
    const style = getStyleRule('Rock');
    const value = arrangement(7);

    for (let seed = 1; seed <= 8; seed++) {
      const planned = planPhrase({
        genre: 'Rock',
        style,
        scale: SCALE,
        chords: value.chords,
        beatsPerBar: 4,
        phraseStartBeat: 0,
        phraseEndBeat: 8,
        pauseBeats: 0,
        isAnswer: false,
        isFinal: false,
        previousMidi: null,
        homeFret: 7,
        maxNotesPerBar: style.melodyDensityPerBar.max,
        random: seededRandom(seed * 977 + 13),
      });

      // Каждая фигура даёт несколько нот подряд — собираем «группы»
      // фигур и проверяем, что соседние группы разные.
      const groups: string[] = [];
      planned.forEach(note => {
        if (!note.figureId) return;
        if (groups[groups.length - 1] !== note.figureId) groups.push(note.figureId);
      });

      expect(groups.length).toBeGreaterThan(1);
      for (let index = 1; index < groups.length; index++) {
        expect(groups[index]).not.toBe(groups[index - 1]);
      }
    }
  });

  it('фраза на главной странице — один такт и меняется от сида к сиду', () => {
    const first = generateSmartLick(SCALE, 'E', 'minor', 120, { beats: 4, noteValue: 4 }, 11);
    const second = generateSmartLick(SCALE, 'E', 'minor', 120, { beats: 4, noteValue: 4 }, 12);
    const same = generateSmartLick(SCALE, 'E', 'minor', 120, { beats: 4, noteValue: 4 }, 11);

    const sounding = first.notes.filter(note => !note.isRest);
    expect(sounding.length).toBeGreaterThan(0);

    // Один такт: ноты укладываются в 4 доли.
    const total = sounding.reduce(
      (sum, note) => sum + (BEATS[note.duration ?? '8n'] ?? 0.5),
      0,
    );
    expect(total).toBeLessThanOrEqual(4.001);
    expect(total).toBeGreaterThan(1);

    const signature = (lick: typeof first) =>
      lick.notes.map(note => `${note.pitch}:${note.string}:${note.fret}:${note.duration}`).join(' ');

    // «Заново» даёт новую фразу, а тот же сид — ту же самую.
    expect(signature(second)).not.toBe(signature(first));
    expect(signature(same)).toBe(signature(first));
  });

  it('фраза на главной странице: один такт по умолчанию, до четырёх — по запросу', () => {
    const durationOf = (bars?: number) => {
      const lick = bars === undefined
        ? generateSmartLick(SCALE, 'E', 'minor', 120, { beats: 4, noteValue: 4 }, 11)
        : generateSmartLick(SCALE, 'E', 'minor', 120, { beats: 4, noteValue: 4 }, 11, bars);
      return lick.notes.filter(note => !note.isRest).reduce(
        (sum, note) => sum + (BEATS[note.duration ?? '8n'] ?? 0.5),
        0,
      );
    };

    // По умолчанию — идея для разбора: один такт.
    expect(durationOf()).toBeLessThanOrEqual(4.001);
    expect(durationOf(1)).toBeLessThanOrEqual(4.001);
    expect(durationOf(1)).toBeGreaterThan(1);

    // По запросу — до четырёх тактов: это те же первые такты мелодии.
    expect(durationOf(4)).toBeGreaterThan(8);
    expect(durationOf(4)).toBeLessThanOrEqual(16.001);
  });
});
