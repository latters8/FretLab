import { describe, expect, it } from 'vitest';
import { SCALES } from '../data/scales';
import { generateEchoPhrase } from './PhraseEchoEngine';
import { getTargetNotes, parseChord } from './TargetNoteEngine';

describe('improvisation scale library', () => {
  it('contains more than 35 complete, valid scales', () => {
    expect(SCALES.length).toBeGreaterThanOrEqual(35);
    for (const scale of SCALES) {
      expect(scale.intervals.length).toBeGreaterThan(0);
      expect(scale.intervals.every(interval => Number.isInteger(interval) && interval >= 0 && interval < 12)).toBe(true);
    }
    expect(SCALES.map(scale => scale.id)).toEqual(expect.arrayContaining([
      'major', 'minor', 'harmonic_minor', 'melodic_minor', 'pentatonic', 'blues', 'aeolian',
    ]));
  });
});

describe('TargetNoteEngine', () => {
  it('distinguishes root and chord tones over Cmaj7', () => {
    const notes = getTargetNotes('Cmaj7', 'major');
    expect(notes.find(note => note.pitch === 'C')?.role).toBe('root');
    expect(notes.filter(note => note.role === 'chordTone').map(note => note.pitch))
      .toEqual(expect.arrayContaining(['E', 'G', 'B']));
  });

  it('marks scale tensions on weak beats, but not strong beats', () => {
    expect(getTargetNotes('Cmaj7', 'lydian').find(note => note.pitch === 'F#')?.role).toBe('tension');
    expect(getTargetNotes('Cmaj7', 'lydian', 'strong').find(note => note.pitch === 'F#')?.role).toBe('passing');
    expect(getTargetNotes('C7', 'mixolydian').find(note => note.pitch === 'A')?.role).toBe('tension');
  });

  it('marks notes outside the selected scale', () => {
    expect(getTargetNotes('Cmaj7', 'major').find(note => note.pitch === 'C#')?.role).toBe('outside');
  });

  it('uses the selected key tonic when the chord is not the tonic chord', () => {
    const notes = getTargetNotes('Dm7', 'major', 'weak', 'C');
    expect(notes.find(note => note.pitch === 'F')?.role).toBe('chordTone');
    expect(notes.find(note => note.pitch === 'F#')?.role).toBe('outside');
  });

  it('rejects unsupported chord names instead of returning misleading roles', () => {
    expect(() => getTargetNotes('Cunknown', 'major')).toThrow('Unsupported chord');
  });

  it('uses the existing chord library and normalizes flat roots', () => {
    expect(parseChord('Bbmaj7')).toMatchObject({ root: 10, intervals: [0, 4, 7, 11] });
  });
});

describe('PhraseEchoEngine', () => {
  it('keeps level-one phrases on chord tones and within one fret position', () => {
    for (let seed = 0; seed < 100; seed++) {
      const phrase = generateEchoPhrase('Cmaj7', 'major', 1, String(seed));
      const notes = phrase.filter(note => !note.isRest);
      expect(notes.every(note => ['C', 'E', 'G', 'B'].includes(note.pitchClass))).toBe(true);
      expect(Math.max(...notes.map(note => note.fret)) - Math.min(...notes.map(note => note.fret))).toBeLessThanOrEqual(5);
      expect(new Set(notes.map(note => note.durationBeats)).size).toBeGreaterThan(1);
      expect(phrase.some(note => note.isRest)).toBe(true);
    }
  });

  it('is deterministic and ends level-five phrases with a rest', () => {
    expect(generateEchoPhrase('Dm7', 'dorian', 3, 'abc'))
      .toEqual(generateEchoPhrase('Dm7', 'dorian', 3, 'abc'));
    expect(generateEchoPhrase('Cmaj7', 'major', 5, 'test').at(-1)?.isRest).toBe(true);
  });

  it('varies beginner phrase rhythms across seeds without losing repeatability', () => {
    const rhythmSignatures = Array.from({ length: 32 }, (_, seed) =>
      generateEchoPhrase('Cmaj7', 'major', 1, String(seed))
        .map(note => `${note.isRest ? 'r' : 'n'}:${note.durationBeats}`)
        .join(','),
    );

    expect(new Set(rhythmSignatures).size).toBeGreaterThan(8);
    expect(generateEchoPhrase('Cmaj7', 'major', 1, 'variation-seed'))
      .toEqual(generateEchoPhrase('Cmaj7', 'major', 1, 'variation-seed'));
  });
});
