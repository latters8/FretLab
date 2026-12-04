import { describe, expect, it } from 'vitest';
import { generateMelodyEvents } from './generators';
import { getStyleRule } from './styleRules';
import { PHRASE_LIBRARY } from './phraseLibrary';
import { createHarmonyContext, isUsablePitch, pitchClass } from './melodyTheory';
import type { FretLabArrangement, FretLabGenre } from '../types/song';

const SCALE = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];
const SCALE_CLASSES = new Set(SCALE.map(pitchClass));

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

  it('не выходит за пределы тональности', () => {
    GENRES.forEach(genre => {
      for (let seed = 1; seed <= 10; seed++) {
        const value = arrangement(seed, genre, 8);
        const melody = generateMelodyEvents(value, SCALE, 'random');

        melody.filter(note => !note.isRest).forEach(note => {
          const chord = value.chords.find(item =>
            item.beatStart <= note.beatStart && item.beatStart + item.durationBeats > note.beatStart);
          const chordClasses = (chord?.notes ?? []).map(item => pitchClass(item));
          // Только ступени гаммы и ноты звучащего аккорда: ни синей ноты (♭5),
          // ни хроматической подходной ноты в импровизации нет.
          expect(
            SCALE_CLASSES.has(pitchClass(note.pitch)) || chordClasses.includes(pitchClass(note.pitch)),
          ).toBe(true);
        });
      }
    });
  });

  it('держит сетку шестнадцатых и заполняет такт без дыр', () => {
    GENRES.forEach(genre => {
      const style = getStyleRule(genre);
      const beatsPerBar = 4;

      for (let seed = 1; seed <= 10; seed++) {
        const value = arrangement(seed, genre, 8);
        const melody = generateMelodyEvents(value, SCALE, 'random').filter(note => !note.isRest);

        melody.forEach(note => {
          // Такт делится на 16: начало ноты и её длительность — кратные 1/16.
          expect(Math.abs(note.beatStart * 4 - Math.round(note.beatStart * 4))).toBeLessThan(0.001);
          expect(Math.abs(note.durationBeats * 4 - Math.round(note.durationBeats * 4))).toBeLessThan(0.001);
        });

        for (let bar = 0; bar < value.bars; bar++) {
          const notes = melody.filter(note =>
            note.beatStart >= bar * beatsPerBar && note.beatStart < (bar + 1) * beatsPerBar);

          // Такт начинается с ноты и ноты идут подряд: тишины внутри такта нет.
          notes.forEach((note, index) => {
            if (index === 0) {
              expect(Math.abs(note.beatStart - bar * beatsPerBar)).toBeLessThan(0.001);
              return;
            }
            const previous = notes[index - 1];
            expect(Math.abs(note.beatStart - (previous.beatStart + previous.durationBeats)))
              .toBeLessThan(0.001);
          });

          // Такт заполнен до конца: либо до границы такта, либо до «вдоха»
          // перед следующей фразой.
          const phraseStartBar = Math.floor(bar / style.phraseLengthBars) * style.phraseLengthBars;
          const phraseBars = Math.min(style.phraseLengthBars, value.bars - phraseStartBar);
          const phraseEndBeat = (phraseStartBar + phraseBars) * beatsPerBar;
          const isLastBarOfPhrase = (bar + 1) * beatsPerBar >= phraseEndBeat;
          const hasFollowingPhrase = phraseStartBar + phraseBars < value.bars;
          const limit = isLastBarOfPhrase
            ? phraseEndBeat - (hasFollowingPhrase ? style.pauseAfterPhraseBeats : 0)
            : (bar + 1) * beatsPerBar;
          const filled = notes.reduce((sum, note) => sum + note.durationBeats, 0);
          expect(Math.abs(filled - (limit - bar * beatsPerBar))).toBeLessThan(0.001);
        }
      }
    });
  });

  it('берёт ритм из всей базы, а не только из стиля', () => {
    // У классики в базе только половинные и целые ноты. Если в рандомном
    // режиме появляются шестнадцатые — ритм пришёл из другой части библиотеки.
    const ownDurations = new Set<number>();
    PHRASE_LIBRARY.filter(figure => figure.styles.includes('Classical')).forEach(figure =>
      figure.rhythm.forEach(duration => ownDurations.add(duration)));

    const randomDurations = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      generateMelodyEvents(arrangement(seed, 'Classical', 8), SCALE, 'random')
        .filter(note => !note.isRest)
        .forEach(note => randomDurations.add(note.durationBeats));
    }

    expect(ownDurations.has(0.25)).toBe(false);
    expect(randomDurations.has(0.25)).toBe(true);
    expect(randomDurations.size).toBeGreaterThan(ownDurations.size);
  });
});
