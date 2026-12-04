import { describe, expect, it } from 'vitest';
import { PHRASE_LIBRARY, figuresForStyle, strongFiguresForStyle } from './phraseLibrary';
import {
  approachNoteClasses,
  createHarmonyContext,
  isBlueNote,
  isUsablePitch,
  pitchClass,
  pitchClassesOf,
  resolveTargetClass,
} from './melodyTheory';
import { planPhrase } from './phrasePlanner';
import { generateMelodyEvents, getGenreNames } from './generators';
import { getStyleRule, STYLE_RULES } from './styleRules';
import { validateArrangement } from './coordinator';
import type { FretLabArrangement, FretLabGenre } from '../types/song';

const NOTE_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function arrangement(genre: FretLabGenre = 'Rock', bars = 8): FretLabArrangement {
  return {
    title: 'Test',
    genre,
    key: 'E',
    mode: 'minor',
    bpm: 110,
    timeSignature: { beats: 4, noteValue: 4 },
    bars,
    seed: 31,
    sections: [{ name: 'Verse', startBar: 0, bars }],
    chords: Array.from({ length: bars }, (_, bar) => ({
      track: 'chords' as const,
      chord: bar % 4 === 3 ? 'B7' : bar % 2 === 0 ? 'Em7' : 'Am7',
      notes: bar % 4 === 3 ? ['B', 'D#', 'F#', 'A'] : bar % 2 === 0 ? ['E', 'G', 'B', 'D'] : ['A', 'C', 'E', 'G'],
      beatStart: bar * 4,
      durationBeats: 4,
      velocity: 0.8,
    })),
    melody: [],
    bass: [],
    drums: [],
  };
}

describe('база мелодических фигур', () => {
  it('даёт фигуры каждому стилю', () => {
    getGenreNames().forEach(genre => {
      const figures = figuresForStyle(genre);
      expect(figures.length).toBeGreaterThanOrEqual(3);
      // На сильной доле должна быть опора — аккордовая точка.
      expect(strongFiguresForStyle(genre).length).toBeGreaterThan(0);
    });
  });

  it('описывает фигуры как теорию, а не как готовые ноты', () => {
    const ids = new Set<string>();

    PHRASE_LIBRARY.forEach(figure => {
      expect(ids.has(figure.id)).toBe(false);
      ids.add(figure.id);

      expect(figure.offsets.length).toBeGreaterThanOrEqual(2);
      expect(figure.rhythm.length).toBeGreaterThanOrEqual(figure.offsets.length);
      // Фигура должна помещаться в такт.
      const total = figure.rhythm.reduce((sum, value) => sum + value, 0);
      expect(total).toBeLessThanOrEqual(4.001);
      // И не уходить за пределы простой октавы в каждую сторону.
      expect(Math.max(...figure.offsets)).toBeLessThanOrEqual(14);
      expect(Math.min(...figure.offsets)).toBeGreaterThanOrEqual(-14);
      expect(figure.weight).toBeGreaterThan(0);
    });
  });
});

describe('теоретический слой', () => {
  it('допускает ступени гаммы, аккордовые ноты и синие ноты', () => {
    const scale = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
    const chord = ['C', 'E', 'G', 'Bb'];
    const strict = createHarmonyContext(scale, chord, false);
    const withBlue = createHarmonyContext(scale, chord, true);

    // Ступень гаммы уместна всегда.
    expect(isUsablePitch(pitchClass('D'), strict)).toBe(true);
    // Аккордовая нота вне гаммы — так играют септаккорды (Bb в до мажоре).
    expect(isUsablePitch(pitchClass('Bb'), strict)).toBe(true);
    // Синяя нота — именно ♭5 (F# в до мажоре), и только если стиль разрешает.
    expect(isBlueNote(pitchClass('F#'), scale)).toBe(true);
    expect(isUsablePitch(pitchClass('F#'), withBlue)).toBe(true);
    expect(isUsablePitch(pitchClass('F#'), strict)).toBe(false);
    // Случайная хроматика синей нотой не является — её брать нельзя.
    expect(isUsablePitch(pitchClass('D#'), withBlue)).toBe(false);
  });

  it('подбирает подходные ноты по стилю', () => {
    const scaleClasses = pitchClassesOf(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
    const chromatic = approachNoteClasses(pitchClass('C'), scaleClasses, 'chromatic');
    expect(chromatic).toContain(pitchClass('B'));
    expect(chromatic).toContain(pitchClass('C#'));

    const diatonic = approachNoteClasses(pitchClass('C'), scaleClasses, 'diatonic');
    expect(diatonic).toEqual([pitchClass('B')]);
    expect(approachNoteClasses(pitchClass('C'), scaleClasses, 'none')).toEqual([]);
  });

  it('выбирает, на чём фраза разрешается', () => {
    const chord = [pitchClass('C'), pitchClass('E'), pitchClass('G')];
    expect(resolveTargetClass(chord, 'root')).toBe(pitchClass('C'));
    expect(resolveTargetClass(chord, 'third')).toBe(pitchClass('E'));
    expect(resolveTargetClass(chord, 'fifth')).toBe(pitchClass('G'));
    expect(resolveTargetClass([], 'root')).toBeNull();
  });
});

describe('планировщик фраз', () => {
  it('ставит аккордовую точку на сильную долю и разрешает фразу', () => {
    const style = getStyleRule('Rock');
    const value = arrangement('Rock', 4);
    const planned = planPhrase({
      genre: 'Rock',
      style,
      scale: ['E', 'F#', 'G', 'A', 'B', 'C', 'D'],
      chords: value.chords,
      beatsPerBar: 4,
      phraseStartBeat: 0,
      phraseEndBeat: 8,
      pauseBeats: 0,
      isAnswer: false,
      isFinal: true,
      previousMidi: null,
      homeFret: 7,
      maxNotesPerBar: style.melodyDensityPerBar.max,
      random: () => 0.5,
    });

    expect(planned.length).toBeGreaterThan(0);

    // Начало фразы — на сильной доле и на аккордовой ноте.
    const first = planned[0];
    expect(first.beatStart).toBe(0);
    const chord = value.chords[0];
    expect(chord.notes.map(note => NOTE_CLASSES.indexOf(note))).toContain(first.pitchClass);

    // Последняя нота фразы — тоже аккордовая: фраза стоит на гармонии.
    const last = planned[planned.length - 1];
    const lastChord = value.chords[value.chords.length - 1];
    expect(lastChord.notes.map(note => NOTE_CLASSES.indexOf(note))).toContain(last.pitchClass);
  });
});

describe('стили', () => {
  const styles: FretLabGenre[] = [
    'Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Blues', 'Blues Rock',
    'Funk', 'Classical', 'Jazz', 'Country', 'Punk Rock', 'Neo Soul',
  ];

  it('держит правила стилей и список жанров в UI в одном состоянии', () => {
    // Выпадающий список в соло-генераторе строится из getGenreNames(),
    // а правила — из STYLE_RULES. Если один список разошёлся с другим,
    // стиль без правил упал бы в getStyleRule().
    expect(Object.keys(STYLE_RULES).sort()).toEqual([...getGenreNames()].sort());
    expect([...getGenreNames()].sort()).toEqual([...styles].sort());
  });

  it('генерируют играбельную аранжировку в каждом стиле', () => {
    styles.forEach(genre => {
      const value = arrangement(genre, 8);
      const melody = generateMelodyEvents(value, ['E', 'F#', 'G', 'A', 'B', 'C', 'D'], 'style');
      const sounding = melody.filter(note => !note.isRest && note.fret !== null);

      expect(sounding.length).toBeGreaterThan(8);
      expect(validateArrangement({ ...value, melody })).toEqual([]);

      sounding.forEach(note => {
        expect(note.fret).toBeGreaterThan(0);
        expect(note.fret).toBeLessThanOrEqual(18);
        expect(note.string).toBeGreaterThanOrEqual(0);
        expect(note.string).toBeLessThanOrEqual(5);
      });

      // Стиль задаёт плотность: она не выходит за рамки правила стиля.
      const limit = getStyleRule(genre).melodyDensityPerBar.max;
      for (let bar = 0; bar < value.bars; bar++) {
        const count = sounding.filter(note =>
          note.beatStart >= bar * 4 && note.beatStart < (bar + 1) * 4,
        ).length;
        expect(count).toBeLessThanOrEqual(limit);
      }
    });
  });

  it('различаются между собой: у блюза своя плотность и свои паузы', () => {
    const scale = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];
    const blues = generateMelodyEvents(arrangement('Blues', 8), scale, 'style');
    const funk = generateMelodyEvents(arrangement('Funk', 8), scale, 'style');

    const bluesNotes = blues.filter(note => !note.isRest).length;
    const funkNotes = funk.filter(note => !note.isRest).length;
    expect(bluesNotes).not.toBe(funkNotes);

    // В блюзе фраза короче и «вдох» перед следующей мыслью длиннее.
    expect(getStyleRule('Blues').phraseLengthBars)
      .toBeLessThan(getStyleRule('Rock').phraseLengthBars);
    expect(getStyleRule('Blues').pauseAfterPhraseBeats)
      .toBeGreaterThan(getStyleRule('Funk').pauseAfterPhraseBeats);
    // Блюз разрешает синие ноты, джаз — хроматические подходы.
    expect(getStyleRule('Blues').allowBlueNotes).toBe(true);
    expect(getStyleRule('Jazz').approachNotes).toBe('chromatic');
    expect(getStyleRule('Metal').approachNotes).toBe('none');
  });
});
