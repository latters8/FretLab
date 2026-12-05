/**
 * Fretboard helpers for the legendary solo library.
 *
 * The library keeps the string and fret of a note when the source provides
 * them. Some datasets (EG-Solo) only carry the pitch, so the position is
 * derived from the standard tuning — the note is placed on the highest
 * string that can play it without leaving the fingerboard.
 */

import type { LegendaryNote } from './types.ts';

/** Open string pitches, string 1 (highest) first. */
export const STANDARD_TUNING = [64, 59, 55, 50, 45, 40];

export const STRING_NAMES = ['e', 'B', 'G', 'D', 'A', 'E'];

export const MAX_FRET = 24;

export interface GuitarPosition {
  /** String index, 1 = highest. */
  string: number;
  /** Fret number, 1..24. */
  fret: number;
}

/** Pitch of a string/fret position in the standard tuning. */
export function positionToPitch(string: number, fret: number): number {
  const open = STANDARD_TUNING[string - 1];
  if (open === undefined) return 60;
  return open + fret;
}

/** Find a playable position for a pitch on the standard tuning. */
export function pitchToPosition(pitch: number): GuitarPosition | null {
  for (let string = 1; string <= STANDARD_TUNING.length; string++) {
    const open = STANDARD_TUNING[string - 1];
    const fret = pitch - open;
    if (fret >= 0 && fret <= MAX_FRET) return { string, fret };
  }
  return null;
}

/** Position of a note: the stored one, or one derived from the pitch. */
export function notePosition(note: LegendaryNote): GuitarPosition | null {
  if (note.string !== undefined && note.fret !== undefined && note.string >= 1 && note.string <= 6) {
    return { string: note.string, fret: note.fret };
  }
  return pitchToPosition(note.pitch);
}

/** Shift a note list by a number of semitones. */
export function transposeNotes(notes: LegendaryNote[], semitones: number): LegendaryNote[] {
  return notes.map((note) => ({
    ...note,
    pitch: Math.max(0, Math.min(127, note.pitch + semitones)),
    techniques: [...note.techniques],
  }));
}

/** Shift a note list so that its lowest note lands on the given pitch class. */
export function transposeToTonic(notes: LegendaryNote[], tonicPitchClass: number): LegendaryNote[] {
  if (notes.length === 0) return [];
  const lowest = Math.min(...notes.map((note) => note.pitch));
  const shift = ((tonicPitchClass - (lowest % 12)) % 12 + 12) % 12;
  return transposeNotes(notes, shift);
}

/** Pitch class (0..11) of a MIDI note. */
export function pitchClass(pitch: number): number {
  return ((pitch % 12) + 12) % 12;
}
