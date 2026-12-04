import { describe, expect, it } from 'vitest';
import { validateArrangement, totalArrangementBeats } from './coordinator';
import {
  generateBassEvents,
  generateDrumEvents,
  generateMelodyEvents,
  generateProgressionIndices,
} from './generators';
import { chordNotes, isChordTone } from './harmony';
import { getStyleRule } from './styleRules';
import { generateSynchronizedSolo } from '../services/AIEngine';
import type { FretLabArrangement } from '../types/song';
import {
  exportArrangementToMidi,
  type MidiExportData,
} from '../utils/browserMidi';
import { generateArrangement, regenerateBar } from '../engines/ArrangementCoordinator';
import { getSafeNotes } from '../engines/HarmonyEngine';
import { generateEchoPhrase } from '../engines/PhraseEchoEngine';

function arrangement(): FretLabArrangement {
  return {
    title: 'Test',
    genre: 'Rock',
    key: 'E',
    mode: 'minor',
    bpm: 120,
    timeSignature: { beats: 4, noteValue: 4 },
    bars: 4,
    seed: 42,
    sections: [{ name: 'Verse', startBar: 0, bars: 4 }],
    chords: [0, 1, 2, 3].map(bar => ({
      track: 'chords',
      chord: bar % 2 === 0 ? 'Em' : 'C',
      notes: bar % 2 === 0 ? ['E', 'G', 'B'] : ['C', 'E', 'G'],
      beatStart: bar * 4,
      durationBeats: 4,
      velocity: 0.8,
    })),
    melody: [],
    bass: [],
    drums: [],
  };
}

describe('ArrangementCoordinator', () => {
  it('calculates and validates a 4-bar arrangement', () => {
    const value = arrangement();
    expect(totalArrangementBeats(value)).toBe(16);
    expect(validateArrangement(value)).toEqual([]);
  });

  it('rejects events outside the arrangement', () => {
    const value = arrangement();
    value.bass = [{
      track: 'bass',
      pitch: 'E1',
      beatStart: 15,
      durationBeats: 4,
      velocity: 0.8,
      technique: 'root',
    }];
    expect(validateArrangement(value).length).toBeGreaterThan(0);
  });

  it('can build the existing chord schedule without generating a discarded melody', () => {
    const value = arrangement();
    const solo = generateSynchronizedSolo(
      ['E', 'F#', 'G', 'A', 'B', 'C', 'D'],
      value.key,
      value.mode,
      value.timeSignature,
      value.chords.map(chord => ({ name: chord.chord, notes: chord.notes })),
      false,
      false,
      value.bars,
    );

    expect(solo.chords).toHaveLength(value.bars);
    expect(solo.notes).toEqual([]);
  });

  it('generates as many chord bars as the custom progression contains', () => {
    const progression = [
      { name: 'C', notes: ['C', 'E', 'G'] },
      { name: 'Am', notes: ['A', 'C', 'E'] },
      { name: 'F', notes: ['F', 'A', 'C'] },
      { name: 'G', notes: ['G', 'B', 'D'] },
      { name: 'Dm', notes: ['D', 'F', 'A'] },
      { name: 'E', notes: ['E', 'G#', 'B'] },
    ];
    const solo = generateSynchronizedSolo(
      ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
      'C',
      'major',
      { beats: 4, noteValue: 4 },
      progression,
      false,
      false,
      progression.length,
    );

    expect(solo.bars).toBe(6);
    expect(solo.chords).toHaveLength(6);
    expect(solo.totalBeats).toBe(24);
  });
});

describe('Harmony and style generators', () => {
  it('builds chord tones', () => {
    expect(chordNotes('E', 'minor')).toEqual(['E', 'G', 'B']);
    expect(isChordTone('G', ['E', 'G', 'B'])).toBe(true);
  });

  it('uses strong and weak beat note rules for harmony', () => {
    const cMaj7: FretLabArrangement['chords'][number] = {
      track: 'chords',
      chord: 'Cmaj7',
      notes: ['C', 'E', 'G', 'B'],
      beatStart: 0,
      durationBeats: 4,
      velocity: 0.8,
    };
    expect(getSafeNotes(cMaj7, true)).toEqual(expect.arrayContaining(['C', 'E', 'G', 'B']));
    expect(getSafeNotes(cMaj7, false)).toEqual(expect.arrayContaining(['D', 'F', 'A']));
  });

  it('adds drum fills on 4-bar phrase boundaries', () => {
    const value = arrangement();
    value.bars = 8;
    value.sections = [{ name: 'Verse', startBar: 0, bars: 8 }];
    value.chords = Array.from({ length: 8 }, (_, bar) => ({
      track: 'chords' as const,
      chord: bar % 2 === 0 ? 'Em' : 'C',
      notes: bar % 2 === 0 ? ['E', 'G', 'B'] : ['C', 'E', 'G'],
      beatStart: bar * 4,
      durationBeats: 4,
      velocity: 0.8,
    }));
    const drums = generateDrumEvents(value);
    [3, 7].forEach(bar => {
      const fillHits = drums.filter(event =>
        event.beatStart >= bar * 4 + 2 &&
        event.beatStart < (bar + 1) * 4 &&
        (event.hit === 'tom' || event.hit === 'snare'),
      );
      expect(fillHits.length).toBeGreaterThan(0);
    });
  });

  it('regenerates only the selected bar', () => {
    const value = arrangement();
    value.bass = generateBassEvents(value);
    value.drums = generateDrumEvents(value);
    value.melody = generateMelodyEvents(value, ['E', 'F#', 'G', 'A', 'B', 'C', 'D'], 'style');

    const coordinated = generateArrangement(
      value,
      'style',
      ['E', 'F#', 'G', 'A', 'B', 'C', 'D'],
    );
    const regenerated = regenerateBar(
      coordinated,
      1,
      coordinated.seed + 137,
      'style',
      ['E', 'F#', 'G', 'A', 'B', 'C', 'D'],
    );

    const outsideBar = (beat: number) => beat < 4 || beat >= 8;
    expect(regenerated.melody.filter(event => outsideBar(event.beatStart)))
      .toEqual(coordinated.melody.filter(event => outsideBar(event.beatStart)));
    expect(regenerated.bass.filter(event => outsideBar(event.beatStart)))
      .toEqual(coordinated.bass.filter(event => outsideBar(event.beatStart)));
    expect(regenerated.drums.filter(event => outsideBar(event.beatStart)))
      .toEqual(coordinated.drums.filter(event => outsideBar(event.beatStart)));
  });

  it('generates coordinated bass and drum events', () => {
    const value = arrangement();
    value.bass = generateBassEvents(value);
    value.drums = generateDrumEvents(value);
    expect(value.bass.length).toBeGreaterThan(0);
    expect(value.drums.length).toBeGreaterThan(0);
    expect(validateArrangement(value)).toEqual([]);
  });

  it('generates deterministic Classical melody without techniques', () => {
    const value = arrangement();
    value.genre = 'Classical';
    value.bars = 32;
    value.sections = [{ name: 'Verse', startBar: 0, bars: 32 }];
    value.chords = Array.from({ length: value.bars }, (_, bar) => ({
      track: 'chords' as const,
      chord: bar % 2 === 0 ? 'Em' : 'C',
      notes: bar % 2 === 0 ? ['E', 'G', 'B'] : ['C', 'E', 'G'],
      beatStart: bar * 4,
      durationBeats: 4,
      velocity: 0.8,
    }));

    const scale = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];
    const generated = generateMelodyEvents(value, scale);
    const soundingNotes = generated.filter(note => !note.isRest && note.fret !== null);

    expect(generateMelodyEvents(value, scale)).toEqual(generated);
    expect(soundingNotes.length).toBeGreaterThan(0);
    expect(generateDrumEvents(value)).toEqual([]);

    // Приёмов в мелодии нет: нота — это высота, лад, длительность и
    // динамика. Нечего помечать в нотации, если нечего играть.
    expect(generated.some(note => 'techniques' in note)).toBe(false);
    expect(generated.some(note => 'articulation' in note)).toBe(false);
  });

  it('creates musically coherent but meaningfully different seeded arrangements', () => {
    const value = arrangement();
    const scale = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];
    const seeds = Array.from({ length: 32 }, (_, index) => (index * 31 + 7) % 999 + 1);
    const melodySignatures = new Set(seeds.map(seed =>
      generateMelodyEvents({ ...value, seed }, scale, 'style')
        .map(note => `${note.beatStart}:${note.pitch}`)
        .join('|'),
    ));
    const rhythmSignatures = new Set(seeds.map(seed =>
      generateMelodyEvents({ ...value, seed }, scale, 'style')
        .filter(note => !note.isRest)
        .map(note => note.beatStart)
        .join(','),
    ));
    const pitchClasses = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const intervalSignatures = new Set(seeds.map(seed => {
      const notes = generateMelodyEvents({ ...value, seed }, scale, 'style')
        .filter(note => !note.isRest)
        .map(note => pitchClasses.indexOf(note.pitch));
      return notes.slice(1).map((pitch, index) => {
        const interval = (pitch - notes[index] + 12) % 12;
        return interval > 6 ? interval - 12 : interval;
      }).join(',');
    }));
    const bassSignatures = new Set(seeds.map(seed =>
      generateBassEvents({ ...value, seed })
        .map(note => `${note.beatStart}:${note.pitch}`)
        .join('|'),
    ));
    const drumSignatures = new Set(seeds.map(seed =>
      generateDrumEvents({ ...value, seed })
        .map(note => `${note.beatStart}:${note.hit}:${note.ghost ? 'ghost' : 'full'}`)
        .join('|'),
    ));
    const progressions = new Set(seeds.map(seed =>
      generateProgressionIndices(seed, 7, 'minor').join(','),
    ));

    expect(melodySignatures.size).toBeGreaterThanOrEqual(25);
    expect(rhythmSignatures.size).toBeGreaterThanOrEqual(20);
    expect(intervalSignatures.size).toBeGreaterThanOrEqual(25);
    expect(bassSignatures.size).toBeGreaterThanOrEqual(18);
    expect(drumSignatures.size).toBeGreaterThanOrEqual(25);
    expect(progressions.size).toBeGreaterThanOrEqual(4);
    expect(generateBassEvents(value)).toEqual(generateBassEvents(value));
    expect(generateDrumEvents(value)).toEqual(generateDrumEvents(value));

    const bass = generateBassEvents(value);
    bass.forEach(note => {
      const chord = value.chords.find(event =>
        event.beatStart <= note.beatStart &&
        event.beatStart + event.durationBeats > note.beatStart,
      );
      expect(chord).toBeDefined();
      expect(isChordTone(note.pitch, chord?.notes ?? [])).toBe(true);
    });

    seeds.forEach(seed => {
      const progressionChords = generateProgressionIndices(seed, value.bars, value.mode)
        .map((degree, bar) => ({
          track: 'chords' as const,
          chord: scale[degree],
          notes: [scale[degree], scale[(degree + 2) % scale.length], scale[(degree + 4) % scale.length]],
          beatStart: bar * value.timeSignature.beats,
          durationBeats: value.timeSignature.beats,
          velocity: 0.8,
        }));
      const progressionMelody = generateMelodyEvents(
        { ...value, seed, chords: progressionChords },
        scale,
        'style',
      );

      progressionChords.forEach((chord, bar) => {
        const downbeat = progressionMelody.find(note =>
          note.beatStart === bar * value.timeSignature.beats,
        );
        expect(chord.notes).toContain(downbeat?.pitch);
      });
      expect(progressionMelody[progressionMelody.length - 1].pitch)
        .toBe(progressionChords[progressionChords.length - 1].notes[0]);
    });
  });

  it('generates a seeded melody that lands on each bar chord and resolves the progression', () => {
    const value = arrangement();
    const scale = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];
    const melody = generateMelodyEvents(value, scale, 'style');

    expect(melody.length).toBeGreaterThan(0);
    expect(generateMelodyEvents(value, scale, 'style')).toEqual(melody);
    expect(generateMelodyEvents({ ...value, seed: value.seed + 1 }, scale, 'style')).not.toEqual(melody);

    value.chords.forEach((chord, bar) => {
      const downbeat = melody.find(note => note.beatStart === bar * value.timeSignature.beats);
      expect(downbeat).toBeDefined();
      expect(chord.notes).toContain(downbeat?.pitch);
    });

    expect(melody[melody.length - 1].pitch).toBe('C');
    expect(melody.every(note =>
      note.fret !== null &&
      note.fret >= 0 &&
      note.fret <= 18 &&
      note.beatStart + note.durationBeats <= totalArrangementBeats(value),
    )).toBe(true);
  });

  it('держит плотность в рамках стиля и не превращает фразу в ровный поток', () => {
    const genres = ['Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Blues', 'Funk'] as const;
    const densities = new Map<string, number>();

    genres.forEach(genre => {
      const value = { ...arrangement(), genre, bars: 8, seed: 123 };
      value.sections = [{ name: 'Verse', startBar: 0, bars: 8 }];
      value.chords = Array.from({ length: 8 }, (_, bar) => ({
        track: 'chords' as const,
        chord: bar % 2 === 0 ? 'Em' : 'C',
        notes: bar % 2 === 0 ? ['E', 'G', 'B'] : ['C', 'E', 'G'],
        beatStart: bar * 4,
        durationBeats: 4,
        velocity: 0.8,
      }));

      const melody = generateMelodyEvents(
        value,
        ['E', 'F#', 'G', 'A', 'B', 'C', 'D'],
        'style',
      );
      const limit = getStyleRule(genre).melodyDensityPerBar.max;
      let total = 0;

      for (let bar = 0; bar < value.bars; bar++) {
        const count = melody.filter(note =>
          !note.isRest &&
          note.beatStart >= bar * 4 &&
          note.beatStart < (bar + 1) * 4,
        ).length;
        expect(count).toBeLessThanOrEqual(limit);
        expect(count).toBeGreaterThan(0);
        total += count;
      }

      densities.set(genre, total / value.bars);
      expect(new Set(melody.map(note => `${note.beatStart}:${note.pitch}`)).size)
        .toBeGreaterThan(10);
    });

    // Стили не звучат одинаково: у блюза плотность другая, нежели у фанка.
    expect(new Set(densities.values()).size).toBeGreaterThan(3);
  });

  it('держит плотность блюза и ставит паузу между фразами', () => {
    const value = { ...arrangement(), genre: 'Blues' as const, bars: 8, seed: 123 };
    value.sections = [{ name: 'Verse', startBar: 0, bars: 8 }];
    value.chords = Array.from({ length: 8 }, (_, bar) => ({
      track: 'chords' as const,
      chord: bar % 2 === 0 ? 'Em' : 'C',
      notes: bar % 2 === 0 ? ['E', 'G', 'B'] : ['C', 'E', 'G'],
      beatStart: bar * 4,
      durationBeats: 4,
      velocity: 0.8,
    }));
    const scale = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];
    const melody = generateMelodyEvents(value, scale, 'style');
    const limit = getStyleRule('Blues').melodyDensityPerBar.max;

    for (let bar = 0; bar < value.bars; bar++) {
      const noteCount = melody.filter(note =>
        !note.isRest &&
        note.beatStart >= bar * 4 &&
        note.beatStart < (bar + 1) * 4,
      ).length;
      expect(noteCount).toBeLessThanOrEqual(limit);
    }
    const rests = melody.filter(note => note.isRest);
    expect(rests.some(note => note.durationBeats >= 1.5)).toBe(true);
    rests.forEach(rest => {
      const lastPhraseNote = melody
        .filter(note => !note.isRest && note.beatStart < rest.beatStart)
        .sort((left, right) => right.beatStart - left.beatStart)[0];
      expect(lastPhraseNote).toBeDefined();
      // Пауза начинается сразу после конца фразы: между ними не может быть
      // ни тишины, ни вторжения в паузу.
      const gap = rest.beatStart - (lastPhraseNote!.beatStart + lastPhraseNote!.durationBeats);
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(0.3);
    });
  });

  it('заканчивает фразу честно: в мелодии только ноты, без приёмов', () => {
    const value = { ...arrangement(), genre: 'Blues' as const, bars: 4, seed: 77 };
    const melody = generateMelodyEvents(value, ['E', 'F#', 'G', 'A', 'B', 'C', 'D'], 'style');

    // Бенд, слайд и вибрато семплом гитары не сыграть — их в генерации нет.
    expect(melody.some(note => 'techniques' in note)).toBe(false);
    expect(melody.some(note => 'articulation' in note)).toBe(false);
    // Зато каждая нота — это честные высота, лад и длительность.
    expect(melody.filter(note => !note.isRest).every(note =>
      typeof note.pitch === 'string' && note.fret !== null && note.durationBeats > 0,
    )).toBe(true);
  });

  it('gives triplet rhythm more subdivision than even eighths', () => {
    const value = arrangement();
    const scale = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];

    const eighths = generateMelodyEvents(value, scale, 'eighths');
    const triplets = generateMelodyEvents(value, scale, 'triplets');
    const dotted = generateMelodyEvents(value, scale, 'dotted');

    expect(triplets.length).toBeGreaterThanOrEqual(eighths.length);
    expect(eighths.every(note => Math.abs(note.beatStart * 2 - Math.round(note.beatStart * 2)) < 0.0001)).toBe(true);
    expect(triplets.some(note => {
      const subdivision = (note.beatStart % 1) * 3;
      return subdivision > 0 && Math.abs(subdivision - Math.round(subdivision)) < 0.0001;
    })).toBe(true);
    expect(dotted.some(note => Math.abs(note.beatStart % 1 - 0.75) < 0.0001)).toBe(true);
  });

  it('lets the selected genre choose a different default groove', () => {
    const value = arrangement();
    const scale = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];
    const rock = generateMelodyEvents(value, scale, 'style');
    const blues = generateMelodyEvents({ ...value, genre: 'Blues' }, scale, 'style');

    expect(rock.map(note => note.beatStart)).not.toEqual(blues.map(note => note.beatStart));
  });

  it('varies note timing within every style while remaining seed-deterministic', () => {
    const genres = ['Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Blues', 'Blues Rock', 'Funk'] as const;
    const scale = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];

    genres.forEach(genre => {
      const signatures = Array.from({ length: 16 }, (_, seed) => {
        const value = { ...arrangement(), genre, seed: seed + 1 };
        const melody = generateMelodyEvents(value, scale, 'style');
        expect(generateMelodyEvents(value, scale, 'style')).toEqual(melody);
        return melody
          .filter(note => !note.isRest)
          .map(note => `${note.beatStart}:${note.durationBeats}`)
          .join('|');
      });

      expect(new Set(signatures).size).toBeGreaterThanOrEqual(3);
    });
  });
});

describe('PhraseEchoEngine', () => {
  it('creates a varied, chord-resolving phrase inside the selected fretboard position', () => {
    const phrase = generateEchoPhrase('Em', 'minor', 1, 'practice-seed', 5);
    const notes = phrase.filter(note => !note.isRest);

    expect(notes).toHaveLength(3);
    expect(phrase.some(note => note.isRest)).toBe(true);
    expect(notes[notes.length - 1].pitchClass).toBe('E');
    expect(notes.every(note => note.fret >= 5 && note.fret <= 9)).toBe(true);
    expect(notes.slice(1).every((note, index) => note.midi !== notes[index].midi)).toBe(true);
    expect(generateEchoPhrase('Em', 'minor', 1, 'practice-seed', 5)).toEqual(phrase);
  });
});

describe('Browser MIDI exports', () => {
  it('creates a multi-track MIDI file with the chosen tracks', () => {
    const solo: MidiExportData = {
      bars: 1,
      totalBeats: 4,
      chords: [{ name: 'Em', notes: ['E', 'G', 'B'], beatStart: 0, durationBeats: 4 }],
      notes: [{ fret: 12, string: 5, beatStart: 0, beatDuration: 1, velocity: 0.8 }],
    };
    const parts = {
      bass: [{ pitch: 'E1', beatStart: 0, durationBeats: 2 }],
      drums: [{ hit: 'kick' as const, beatStart: 0, velocity: 0.9 }],
    };

    const file = exportArrangementToMidi(
      solo,
      parts,
      { melody: true, chords: true, bass: true, drums: true },
      120,
    );

    expect(file.length).toBeGreaterThan(20);
    expect(String.fromCharCode(...file.slice(0, 4))).toBe('MThd');
    // Формат 1: выбранные дорожки плюс дорожка темпа.
    expect((file[10] << 8) | file[11]).toBe(5);

    const text = String.fromCharCode(...file);
    expect(text).toContain('Melody');
    expect(text).toContain('Chords');
    expect(text).toContain('Bass');
    expect(text).toContain('Drums');
  });

  it('exports only the tracks that were chosen', () => {
    const solo: MidiExportData = {
      bars: 1,
      totalBeats: 4,
      chords: [{ name: 'Em', notes: ['E', 'G', 'B'], beatStart: 0, durationBeats: 4 }],
      notes: [{ fret: 12, string: 5, beatStart: 0, beatDuration: 1, velocity: 0.8 }],
    };

    const file = exportArrangementToMidi(
      solo,
      { bass: [], drums: [] },
      { melody: true, chords: false, bass: false, drums: false },
      120,
    );

    expect((file[10] << 8) | file[11]).toBe(2);
    const text = String.fromCharCode(...file);
    expect(text).toContain('Melody');
    expect(text).not.toContain('Chords');
  });

  it('exports generated triplet note timing and duration to a valid MIDI file', () => {
    const value = arrangement();
    const melody = generateMelodyEvents(value, ['E', 'F#', 'G', 'A', 'B', 'C', 'D'], 'triplets');
    const midi = exportArrangementToMidi({
      bars: value.bars,
      totalBeats: totalArrangementBeats(value),
      chords: [],
      notes: melody.map(note => ({
        fret: note.fret,
        string: note.string,
        beatStart: note.beatStart,
        beatDuration: note.durationBeats,
        duration: note.duration,
        velocity: note.velocity,
      })),
    }, { bass: [], drums: [] }, { melody: true, chords: false, bass: false, drums: false }, value.bpm);

    expect(midi.length).toBeGreaterThan(20);
    expect(String.fromCharCode(...midi.slice(0, 4))).toBe('MThd');
  });
});
