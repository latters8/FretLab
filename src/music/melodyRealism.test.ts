import { describe, expect, it } from 'vitest';
import { generateMelodyEvents, type GeneratedMelodyEvent } from './generators';
import { MODE_INTERVALS, type Mode } from './tonic';
import type { FretLabArrangement, FretLabGenre, GuitarTechnique } from '../types/song';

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

  it('не выдаёт приёмов, которые нельзя честно сыграть', () => {
    const genres: FretLabGenre[] = ['Rock', 'Blues', 'Funk', 'Metal', 'Classical', 'Jazz'];
    const modes: Mode[] = ['major', 'minor', 'pentatonic', 'blues', 'dorian'];

    genres.forEach(genre => {
      modes.forEach(mode => {
        for (let seed = 1; seed <= 4; seed++) {
          const value = arrangement({ genre, mode, seed, bars: 16 });
          const events = generateMelodyEvents(value, scaleOf(value.key, mode));

          // Бенд, слайд и вибрато семплом гитары не сыграть: частоту
          // семпла нельзя тянуть. Такие приёмы в генерации не появляются.
          events.forEach(event => {
            const types = techniquesOf(event).map(technique => technique.type);
            expect(types).not.toContain('bend');
            expect(types).not.toContain('slide');
            expect(types).not.toContain('vibrato');
          });
        }
      });
    });
  });

  it('заканчивает фразу на аккордовой ноте', () => {
    const value = arrangement({ genre: 'Blues', mode: 'blues', bars: 16, seed: 33 });
    const events = generateMelodyEvents(value, scaleOf(value.key, 'blues'));
    const list = sounding(events);
    const beatsPerBar = value.timeSignature.beats;
    // Фраза в блюзе — два такта.
    const phraseBeats = beatsPerBar * 2;

    for (let phraseStart = 0; phraseStart < 16 * beatsPerBar; phraseStart += phraseBeats) {
      const phrase = list.filter(event =>
        event.beatStart >= phraseStart && event.beatStart < phraseStart + phraseBeats,
      );
      if (phrase.length === 0) continue;
      const last = phrase[phrase.length - 1];
      const chord = value.chords.find(item =>
        item.beatStart <= last.beatStart && item.beatStart + item.durationBeats > last.beatStart,
      );
      // Фраза должна стоять на гармонии, а не висеть над ней.
      expect((chord?.notes ?? []).map(note => NOTE_CLASSES.indexOf(note)))
        .toContain(NOTE_CLASSES.indexOf(last.pitch));
    }
  });

  it('держит гармонику: сильная доля стоит на аккордовой ноте', () => {
    const value = arrangement({ genre: 'Rock', mode: 'minor', bars: 16, seed: 5 });
    const events = generateMelodyEvents(value, scaleOf(value.key, 'minor'));

    events.forEach(event => {
      if (event.isRest) return;
      const isDownbeat = Math.abs(event.beatStart % 4) < 0.001;
      if (!isDownbeat) return;
      const chord = value.chords.find(item =>
        item.beatStart <= event.beatStart && item.beatStart + item.durationBeats > event.beatStart,
      );
      expect((chord?.notes ?? []).map(note => NOTE_CLASSES.indexOf(note)))
        .toContain(NOTE_CLASSES.indexOf(event.pitch));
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

        // Живой игрок держит позицию и связывает фразу: большинство
        // соседних нот должны звучать на одной струне. В стилях с широким
        // арпеджио (классика, джаз) доля ниже — там аккорд берётся
        // раскладкой по струнам, так и играют: через гриф.
        const floor = genre === 'Classical' ? 0.24 : 0.28;
        expect(sameString / total).toBeGreaterThan(floor);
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

  it('держит разнообразие честных приёмов: легато, гармоника, palm-mute', () => {
    const genres: FretLabGenre[] = ['Rock', 'Blues', 'Funk', 'Metal', 'Classical'];
    const modes: Mode[] = ['major', 'minor', 'pentatonic', 'blues', 'dorian'];

    genres.forEach(genre => {
      modes.forEach(mode => {
        const counts = { legato: 0, harmonic: 0, palmMute: 0, notes: 0 };

        for (let seed = 1; seed <= 4; seed++) {
          const value = arrangement({ genre, mode, seed, bars: 16 });
          const list = sounding(generateMelodyEvents(value, scaleOf(value.key, mode)));
          counts.notes += list.length;
          list.forEach(event => {
            const types = techniquesOf(event).map(technique => technique.type);
            if (types.includes('hammer-on') || types.includes('pull-off')) counts.legato++;
            if (types.includes('harmonic')) counts.harmonic++;
            if (types.includes('palm-mute')) counts.palmMute++;
          });
        }

        // Не «приёмы ради процента», но и не пустота: легато — основной
        // приём соло, гармоника — фирменный знак классики и джаза,
        // palm-mute — приём низких нот в металле.
        expect(counts.legato / counts.notes).toBeGreaterThan(0.035);
        if (genre === 'Classical') {
          expect(counts.harmonic / counts.notes).toBeGreaterThan(0.03);
        }
        if (genre === 'Metal') {
          expect(counts.palmMute / counts.notes).toBeGreaterThan(0);
        }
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

        // Игрок сидит в комфортной позиции: средний лад держится в
        // нижней половине грифа, а верхние лады — редкость, а не норма.
        expect(average).toBeLessThan(12);
        expect(highShare).toBeLessThan(0.25);
        expect(Math.max(...frets)).toBeLessThanOrEqual(18);
      });
    });
  });
});
