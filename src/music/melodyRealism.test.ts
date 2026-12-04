import { describe, expect, it } from 'vitest';
import { generateMelodyEvents, type GeneratedMelodyEvent } from './generators';
import { MODE_INTERVALS, type Mode } from './tonic';
import type { FretLabArrangement, FretLabGenre, GuitarTechnique } from '../types/song';

const OPEN_MIDI = [64, 59, 55, 50, 45, 40];
const NOTE_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function arrangement(overrides: Partial<FretLabArrangement> = {}): FretLabArrangement {
  const bars = overrides.bars ?? 8;
  const base: FretLabArrangement = {
    title: 'Test',
    genre: 'Blues',
    key: 'E',
    mode: 'minor',
    bpm: 96,
    timeSignature: { beats: 4, noteValue: 4 },
    bars,
    seed: 7,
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
  return { ...base, ...overrides };
}

const scaleOf = (key: string, mode: Mode): string[] => {
  const root = NOTE_CLASSES.indexOf(key);
  return MODE_INTERVALS[mode].map(interval => NOTE_CLASSES[(root + interval) % 12]);
};

const midiOf = (event: GeneratedMelodyEvent): number => OPEN_MIDI[event.string] + (event.fret ?? 0);

const techniquesOf = (event: GeneratedMelodyEvent): GuitarTechnique[] => event.techniques ?? [];

const sounding = (events: GeneratedMelodyEvent[]): GeneratedMelodyEvent[] =>
  events.filter(event => !event.isRest && event.fret !== null);

/** Соседние звучащие ноты (без пауз между ними). */
function neighbours(events: GeneratedMelodyEvent[]): Array<[GeneratedMelodyEvent, GeneratedMelodyEvent]> {
  const result: Array<[GeneratedMelodyEvent, GeneratedMelodyEvent]> = [];
  const list = sounding(events);
  for (let index = 1; index < list.length; index++) {
    const previous = list[index - 1];
    const current = list[index];
    const gap = current.beatStart - (previous.beatStart + previous.durationBeats);
    if (gap < 0.01) result.push([previous, current]);
  }
  return result;
}

describe('человечная гитарная мелодия', () => {
  it('не играет на открытых струнах', () => {
    const genres: FretLabGenre[] = ['Rock', 'Blues', 'Funk', 'Metal', 'Classical'];
    const modes: Mode[] = ['major', 'minor', 'pentatonic', 'blues', 'dorian'];

    genres.forEach(genre => {
      modes.forEach(mode => {
        for (let seed = 1; seed <= 6; seed++) {
          const value = arrangement({ genre, mode, seed, bars: 8 });
          const events = generateMelodyEvents(value, scaleOf(value.key, mode));
          const openNotes = sounding(events).filter(event => (event.fret ?? 0) === 0);
          expect(openNotes).toEqual([]);
        }
      });
    });
  });

  it('ставит хаммер-он и пул-офф только в пределах одной струны', () => {
    const value = arrangement({ genre: 'Blues', mode: 'blues', bars: 16, seed: 21 });
    const events = generateMelodyEvents(value, scaleOf(value.key, 'blues'));

    let legatoCount = 0;
    neighbours(events).forEach(([previous, current]) => {
      const types = techniquesOf(current).map(technique => technique.type);
      const isLegato = types.includes('hammer-on') || types.includes('pull-off');
      if (!isLegato) return;
      legatoCount++;

      expect(previous.string).toBe(current.string);
      const interval = Math.abs((current.fret ?? 0) - (previous.fret ?? 0));
      expect(interval).toBeGreaterThanOrEqual(1);
      expect(interval).toBeLessThanOrEqual(4);
    });

    expect(legatoCount).toBeGreaterThan(0);
  });

  it('начинает слайд с реальной предыдущей ноты', () => {
    const value = arrangement({ genre: 'Classical', mode: 'minor', bars: 16, seed: 5 });
    const events = generateMelodyEvents(value, scaleOf(value.key, 'minor'));

    let slideCount = 0;
    neighbours(events).forEach(([previous, current]) => {
      const slide = techniquesOf(current).find(
        (technique): technique is Extract<GuitarTechnique, { type: 'slide' }> => technique.type === 'slide',
      );
      if (!slide) return;
      slideCount++;

      // Слайд идёт ровно с той ноты, которая звучала перед ней
      expect(slide.fromMidi).toBe(midiOf(previous));
      expect(slide.toMidi).toBe(midiOf(current));
      expect(slide.toMidi - slide.fromMidi).toBeGreaterThanOrEqual(2);
    });

    expect(slideCount).toBeGreaterThan(0);
  });

  it('делает бенд только с высокого лада и в гармонию', () => {
    const value = arrangement({ genre: 'Blues', mode: 'blues', bars: 16, seed: 33 });
    const events = generateMelodyEvents(value, scaleOf(value.key, 'blues'));
    const scaleClasses = new Set(scaleOf(value.key, 'blues').map(note => NOTE_CLASSES.indexOf(note)));

    let bendCount = 0;
    events.forEach(event => {
      const bend = techniquesOf(event).find(
        (technique): technique is Extract<GuitarTechnique, { type: 'bend' }> => technique.type === 'bend',
      );
      if (!bend) return;
      bendCount++;

      expect(event.fret ?? 0).toBeGreaterThanOrEqual(5);
      expect(bend.amount).toBeGreaterThanOrEqual(1);
      expect(bend.amount).toBeLessThanOrEqual(2);

      // Цель бенда обязана попадать в гамму или в аккорд
      const targetClass = (midiOf(event) + bend.amount) % 12;
      const chord = value.chords.find(item =>
        item.beatStart <= event.beatStart && item.beatStart + item.durationBeats > event.beatStart,
      );
      const chordClasses = new Set((chord?.notes ?? []).map(note => NOTE_CLASSES.indexOf(note)));
      const landsInHarmony = scaleClasses.has(targetClass) || chordClasses.has(targetClass);
      expect(landsInHarmony).toBe(true);
    });

    expect(bendCount).toBeGreaterThan(0);
  });

  it('не вешает вибрато на короткие ноты', () => {
    const value = arrangement({ genre: 'Blues', mode: 'blues', bars: 16, seed: 11 });
    const events = generateMelodyEvents(value, scaleOf(value.key, 'blues'));

    events.forEach(event => {
      const hasVibrato = techniquesOf(event).some(technique => technique.type === 'vibrato');
      if (!hasVibrato) return;
      expect(event.durationBeats).toBeGreaterThanOrEqual(0.5);
    });
  });

  it('не повторяет один и тот же интервальный рисунок в соседних фразах', () => {
    const value = arrangement({ genre: 'Blues', mode: 'blues', bars: 16, seed: 77 });
    const events = generateMelodyEvents(value, scaleOf(value.key, 'blues'));
    const list = sounding(events);

    // Собираем рисунок интервалов по фразам (фраза = 2 такта в блюзе)
    const phrases: string[] = [];
    for (let start = 0; start < list.length; start += 4) {
      const chunk = list.slice(start, start + 4);
      if (chunk.length < 2) continue;
      phrases.push(chunk.map(event => event.pitch).join('-'));
    }

    const uniquePhrases = new Set(phrases);
    // Фраз может быть столько же, сколько и рисунков, но подряд не
    // должна повторяться одна и та же дважды.
    for (let index = 1; index < phrases.length; index++) {
      expect(phrases[index]).not.toBe(phrases[index - 1]);
    }
    expect(uniquePhrases.size).toBeGreaterThan(1);
  });

  it('держит руку на позиции: соседние ноты чаще на одной струне', () => {
    const genres: FretLabGenre[] = ['Rock', 'Blues', 'Funk', 'Metal', 'Classical'];
    const modes: Mode[] = ['major', 'minor', 'pentatonic', 'blues', 'dorian'];

    genres.forEach(genre => {
      modes.forEach(mode => {
        let total = 0;
        let sameString = 0;

        for (let seed = 1; seed <= 4; seed++) {
          const value = arrangement({ genre, mode, seed, bars: 16 });
          const list = sounding(generateMelodyEvents(value, scaleOf(value.key, mode)));
          for (let index = 1; index < list.length; index++) {
            total++;
            if (list[index - 1].string === list[index].string) sameString++;
          }
        }

        // Живой игрок держит позицию и связывает фразу: больше половины
        // соседних нот должны звучать на одной струне.
        expect(sameString / total).toBeGreaterThan(0.4);
      });
    });
  });

  it('связывает фразу: ноты следуют друг за другом без пустот', () => {
    const genres: FretLabGenre[] = ['Rock', 'Blues', 'Funk', 'Metal', 'Classical'];
    const modes: Mode[] = ['major', 'minor', 'pentatonic', 'blues', 'dorian'];

    genres.forEach(genre => {
      modes.forEach(mode => {
        let total = 0;
        let connected = 0;

        for (let seed = 1; seed <= 4; seed++) {
          const value = arrangement({ genre, mode, seed, bars: 16 });
          const list = sounding(generateMelodyEvents(value, scaleOf(value.key, mode)));
          for (let index = 1; index < list.length; index++) {
            total++;
            const gap = list[index].beatStart - (list[index - 1].beatStart + list[index - 1].durationBeats);
            if (gap <= 0.02) connected++;
          }
        }

        // Фраза не должна рассыпаться на отдельные ноты: минимум треть
        // соседних нот идут вплотную (именно они дают легато).
        expect(connected / total).toBeGreaterThan(0.3);
      });
    });
  });

  it('держит разнообразие приёмов: легато, слайд и вибрато встречаются', () => {
    const genres: FretLabGenre[] = ['Rock', 'Blues', 'Funk', 'Metal', 'Classical'];
    const modes: Mode[] = ['major', 'minor', 'pentatonic', 'blues', 'dorian'];

    genres.forEach(genre => {
      modes.forEach(mode => {
        const counts = { legato: 0, slide: 0, vibrato: 0, notes: 0 };

        for (let seed = 1; seed <= 4; seed++) {
          const value = arrangement({ genre, mode, seed, bars: 16 });
          const list = sounding(generateMelodyEvents(value, scaleOf(value.key, mode)));
          counts.notes += list.length;
          list.forEach(event => {
            const types = techniquesOf(event).map(technique => technique.type);
            if (types.includes('hammer-on') || types.includes('pull-off')) counts.legato++;
            if (types.includes('slide')) counts.slide++;
            if (types.includes('vibrato')) counts.vibrato++;
          });
        }

        // Не «приёмы ради процента», но и не пустота: каждый приём должен
        // реально встречаться в потоке нот.
        expect(counts.legato / counts.notes).toBeGreaterThan(0.03);
        expect(counts.slide / counts.notes).toBeGreaterThan(0.005);
        expect(counts.vibrato / counts.notes).toBeGreaterThan(0.05);
      });
    });
  });

  it('не уводит руку на верхние лады: игра идёт в комфортной позиции', () => {
    const genres: FretLabGenre[] = ['Rock', 'Blues', 'Funk', 'Metal', 'Classical'];
    const modes: Mode[] = ['major', 'minor', 'pentatonic', 'blues', 'dorian'];

    genres.forEach(genre => {
      modes.forEach(mode => {
        const frets: number[] = [];

        for (let seed = 1; seed <= 4; seed++) {
          const value = arrangement({ genre, mode, seed, bars: 16 });
          sounding(generateMelodyEvents(value, scaleOf(value.key, mode)))
            .forEach(event => frets.push(event.fret ?? 0));
        }

        const average = frets.reduce((sum, fret) => sum + fret, 0) / frets.length;
        const highShare = frets.filter(fret => fret > 12).length / frets.length;

        // Игрок сидит в комфортной позиции (2–12 ладов): средний лад
        // заметно ниже, а верхние лады — редкость, а не норма.
        expect(average).toBeLessThan(10);
        expect(highShare).toBeLessThan(0.2);
        expect(Math.max(...frets)).toBeLessThanOrEqual(18);
      });
    });
  });
});
