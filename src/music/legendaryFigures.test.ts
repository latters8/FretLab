import { describe, expect, it } from 'vitest';
import {
  PHRASE_LIBRARY,
  REAL_SOLO_FIGURES,
  figuresForStyle,
  libraryRhythmCells,
  strongFiguresForStyle,
} from './phraseLibrary';
import { createHarmonyContext, figureFits } from './melodyTheory';
import { planPhrase } from './phrasePlanner';
import { getStyleRule } from './styleRules';
import { generateSmartLick } from '../services/AIEngine';
import type { FretLabArrangement, FretLabGenre } from '../types/song';

/** Тот же детерминированный генератор, что и в движке. */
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

/** Гаммы, в которых живёт приложение. */
const SCALES: Record<string, string[]> = {
  major: ['E', 'F#', 'G#', 'A', 'B', 'C#', 'D#'],
  minor: ['E', 'F#', 'G', 'A', 'B', 'C', 'D'],
  dorian: ['E', 'F#', 'G', 'A', 'B', 'C', 'D#'],
  mixolydian: ['E', 'F#', 'G#', 'A', 'B', 'C#', 'D'],
  phrygian: ['E', 'F', 'G', 'A', 'B', 'C', 'D'],
  majorPenta: ['E', 'F#', 'G#', 'A', 'B'],
  minorPenta: ['E', 'G', 'A', 'B', 'D'],
  blues: ['E', 'G', 'A', 'Bb', 'B', 'D'],
};

const CHORD_EM = ['E', 'G', 'B'];

function fitsSomewhere(
  figure: { offsets: number[] },
  scale: string[],
  chord: string[],
  allowBlue: boolean,
): boolean {
  const context = createHarmonyContext(scale, chord, allowBlue);
  for (let start = 0; start < 12; start++) {
    if (figureFits(figure as never, start, context)) return true;
  }
  return false;
}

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

describe('фигуры по ритмике настоящих солов', () => {
  it('все новые фигуры помещаются в гамму хотя бы в одной позиции', () => {
    // Мёртвая фигура — та, которую планировщик никогда не поставит.
    // Для каждого рисунка ищется хотя бы одна стартовая нота, при которой
    // все ноты фигуры остаются в гамме.
    const dead: string[] = [];
    REAL_SOLO_FIGURES.forEach(figure => {
      const fits = Object.values(SCALES).some(scale => fitsSomewhere(figure, scale, CHORD_EM, true));
      if (!fits) dead.push(figure.id);
    });
    expect(dead).toEqual([]);
  });

  it('новые фигуры стоят в мажоре и в миноре', () => {
    const dead: string[] = [];
    REAL_SOLO_FIGURES.forEach(figure => {
      const inMajor = fitsSomewhere(figure, SCALES.major, CHORD_EM, false);
      const inMinor = fitsSomewhere(figure, SCALES.minor, CHORD_EM, false);
      if (!inMajor || !inMinor) dead.push(`${figure.id} (${inMajor ? '' : 'maj '}${inMinor ? '' : 'min'})`);
    });
    expect(dead).toEqual([]);
  });

  it('новые фигуры добавлены к существующим, а не заменили их', () => {
    const legacy = PHRASE_LIBRARY.filter(figure => !REAL_SOLO_FIGURES.some(item => item.id === figure.id));
    expect(legacy.length).toBeGreaterThanOrEqual(97);
    expect(PHRASE_LIBRARY.length).toBe(legacy.length + REAL_SOLO_FIGURES.length);
    // Классические ходы на месте.
    expect(legacy.some(figure => figure.id === 'blues-box-up')).toBe(true);
    expect(legacy.some(figure => figure.id === 'rock-penta-run')).toBe(true);
    expect(legacy.some(figure => figure.id === 'metal-gallop')).toBe(true);
  });

  it('у каждого стиля появились новые фигуры', () => {
    const genres: FretLabGenre[] = [
      'Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Blues', 'Blues Rock',
      'Funk', 'Classical', 'Jazz', 'Country', 'Punk Rock', 'Neo Soul',
    ];
    const missing: string[] = [];
    genres.forEach(genre => {
      const ids = new Set(figuresForStyle(genre).map(figure => figure.id));
      const fresh = REAL_SOLO_FIGURES.filter(figure => ids.has(figure.id));
      if (fresh.length === 0) missing.push(genre);
      // База не должна разъехаться: у каждого стиля есть и новые, и старые.
      expect(figuresForStyle(genre).length).toBeGreaterThanOrEqual(10);
      expect(strongFiguresForStyle(genre).length).toBeGreaterThanOrEqual(5);
    });
    expect(missing).toEqual([]);
  });

  it('новые ритмы попали в ячейки импровизации', () => {
    const keys = new Set(libraryRhythmCells().map(cell => cell.durations.join(',')));
    // Пара шестнадцатых, три шестнадцатые, восьмая с двумя шестнадцатыми.
    expect(keys.has('0.25,0.25')).toBe(true);
    expect(keys.has('0.25,0.25,0.25')).toBe(true);
    expect(keys.has('0.5,0.25,0.25')).toBe(true);
    expect(keys.has('0.25,0.25,0.5')).toBe(true);
  });

  it('соло-генератор звучит новыми фигурами', () => {
    const ids = new Set(REAL_SOLO_FIGURES.map(figure => figure.id));
    const style = getStyleRule('Rock');
    const value = arrangement(7);
    const used = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const planned = planPhrase({
        genre: 'Rock',
        style,
        scale: SCALES.minor,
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
      planned.forEach(note => {
        if (note.figureId && ids.has(note.figureId)) used.add(note.figureId);
      });
    }
    // Новый материал не просто лежит в базе — он звучит в фразах.
    expect(used.size).toBeGreaterThanOrEqual(8);
  });

  it('главная страница берёт те же фигуры', () => {
    // Фраза главной собирается тем же ядром: новые ячейки приходят и туда.
    const durations = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const lick = generateSmartLick(SCALES.minor, 'E', 'minor', 120, { beats: 4, noteValue: 4 }, seed);
      lick.notes.forEach(note => durations.add(note.duration ?? ''));
    }
    expect(durations.has('16n')).toBe(true);
  });
});
