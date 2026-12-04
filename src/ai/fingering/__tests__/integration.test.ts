import { describe, expect, it } from 'vitest';
import {
  STANDARD_TUNING,
  noteNameToPitchClass,
  solveFingering,
  type FingeringNote,
} from '../index';
import {
  generateSmartLick,
  generateSynchronizedSolo,
  getPhraseSuggestions,
} from '../../../services/AIEngine';
import { generateMelodyEvents } from '../../../music/generators';
import type { FretLabArrangement } from '../../../types/song';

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
      track: 'chords' as const,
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

function soundingMidi(note: { string: number; fret: number | null }): number | null {
  if (note.fret === null) return null;
  return STANDARD_TUNING[note.string] + note.fret;
}

describe('Fingering solver integration', () => {
  it('keeps the arrangement melody playable without changing the notes', () => {
    const value = arrangement();
    const melody = generateMelodyEvents(value, ['E', 'F#', 'G', 'A', 'B', 'C', 'D'], 'style');
    const sounding = melody.filter(note => !note.isRest && note.fret !== null);

    expect(sounding.length).toBeGreaterThan(0);
    sounding.forEach(note => {
      expect(note.string).toBeGreaterThanOrEqual(0);
      expect(note.string).toBeLessThanOrEqual(5);
      expect(note.fret).toBeGreaterThanOrEqual(0);
      expect(note.fret).toBeLessThanOrEqual(18);
      expect(note.position).toBeGreaterThanOrEqual(0);

      // высота ноты не изменилась: аппликатура звучит тем же классом
      const pitchClass = noteNameToPitchClass(note.pitch);
      expect(pitchClass).not.toBeNull();
      expect((soundingMidi(note) as number) % 12).toBe(pitchClass);
    });
  });

  it('does not require an impossible stretch between neighbouring melody notes', () => {
    const value = arrangement();
    const melody = generateMelodyEvents(value, ['E', 'F#', 'G', 'A', 'B', 'C', 'D'], 'eighths');
    const sounding = melody.filter(note => !note.isRest && note.fret !== null);

    for (let index = 1; index < sounding.length; index++) {
      const previous = sounding[index - 1];
      const current = sounding[index];
      if (previous.fret === 0 || current.fret === 0) continue;
      expect(Math.abs((current.fret as number) - (previous.fret as number))).toBeLessThanOrEqual(4);
    }
  });

  it('stays deterministic for the same seed', () => {
    const value = arrangement();
    const scale = ['E', 'F#', 'G', 'A', 'B', 'C', 'D'];

    expect(generateMelodyEvents(value, scale, 'style')).toEqual(generateMelodyEvents(value, scale, 'style'));
  });

  it('produces playable notes in a generated lick', () => {
    const lick = generateSmartLick(['C', 'D', 'E', 'F', 'G', 'A', 'B'], 'C', 'major', 120);

    expect(lick.notes.length).toBeGreaterThan(0);
    lick.notes.filter(note => !note.isRest && note.fret !== null).forEach(note => {
      expect(note.string).toBeGreaterThanOrEqual(0);
      expect(note.string).toBeLessThanOrEqual(5);
      expect(note.fret).toBeGreaterThanOrEqual(0);
      expect(note.fret).toBeLessThanOrEqual(24);
      expect(note.pitch).toBeTruthy();

      const pitchClass = noteNameToPitchClass(note.pitch as string);
      expect(pitchClass).not.toBeNull();
      expect((soundingMidi(note) as number) % 12).toBe(pitchClass);
    });
  });

  it('produces playable notes in a synchronized solo', () => {
    const solo = generateSynchronizedSolo(
      ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
      'C',
      'major',
      { beats: 4, noteValue: 4 },
      [{ name: 'C', notes: ['C', 'E', 'G'] }, { name: 'G', notes: ['G', 'B', 'D'] }],
      false,
      true,
      2,
    );

    expect(solo.notes.length).toBeGreaterThan(0);
    solo.notes.filter(note => !note.isRest && note.fret !== null).forEach(note => {
      expect(note.pitch).toBeTruthy();
      const pitchClass = noteNameToPitchClass(note.pitch as string);
      expect(pitchClass).not.toBeNull();
      expect((soundingMidi(note) as number) % 12).toBe(pitchClass);
    });
  });

  it('keeps the arpeggio suggestion ascending inside one octave', () => {
    const suggestions = getPhraseSuggestions({ name: 'C', notes: ['C', 'E', 'G'] }, 'C', 'major', 'beginner');
    const arpeggio = suggestions.find(suggestion => suggestion.style === 'arpeggio');
    const midis = (arpeggio?.notes ?? []).map(note => soundingMidi(note) as number);

    expect(midis.length).toBeGreaterThan(1);
    expect(midis[midis.length - 1] - midis[0]).toBeLessThanOrEqual(12);
    midis.forEach((midi, index) => {
      if (index > 0) expect(midi).toBeGreaterThan(midis[index - 1]);
    });
  });

  it('anchors the 3-6-5-3 phrase suggestion to the chord root', () => {
    const suggestions = getPhraseSuggestions({ name: 'Em', notes: ['E', 'G', 'B'] }, 'E', 'minor', 'intermediate');
    const enclosure = suggestions.find(suggestion => suggestion.style === 'jazz');

    expect(enclosure).toBeDefined();
    const pitches = (enclosure?.notes ?? []).map(note => note.pitch);
    expect(pitches[0]).toBe('E');
    expect(pitches[pitches.length - 1]).toBe('E');
  });

  it('keeps the phrase suggestions playable', () => {
    const suggestions = getPhraseSuggestions({ name: 'C', notes: ['C', 'E', 'G'] }, 'C', 'major', 'beginner');

    suggestions.forEach(suggestion => {
      suggestion.notes.filter(note => !note.isRest && note.fret !== null).forEach(note => {
        expect(note.string).toBeGreaterThanOrEqual(0);
        expect(note.string).toBeLessThanOrEqual(5);
        expect(note.fret).toBeGreaterThanOrEqual(0);
        expect(note.fret).toBeLessThanOrEqual(24);
        const pitchClass = noteNameToPitchClass(note.pitch as string);
        expect(pitchClass).not.toBeNull();
        expect((soundingMidi(note) as number) % 12).toBe(pitchClass);
      });
    });
  });

  it('keeps the solver result free of impossible spans', () => {
    const notes: FingeringNote[] = [60, 64, 67, 72, 76, 74, 71, 67].map((pitch, index) => ({
      pitch,
      start: index,
      duration: 1,
      velocity: 0.8,
    }));
    const solved = solveFingering(notes);

    expect(solved).toHaveLength(notes.length);
    for (let index = 1; index < solved.length; index++) {
      const previous = solved[index - 1].fret as number;
      const current = solved[index].fret as number;
      if (previous === 0 || current === 0) continue;
      expect(Math.abs(current - previous)).toBeLessThanOrEqual(4);
    }
  });
});
