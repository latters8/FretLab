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
  const candidates = positionsFor(pitch);
  if (candidates.length === 0) return null;
  // Открытая струна — самая естественная позиция для своей ноты.
  const open = candidates.find(candidate => candidate.fret === 0);
  if (open) return open;
  // Иначе — ближе к «домашнему» ладу: так нота не уезжает на край грифа.
  let best = candidates[0];
  for (const candidate of candidates) {
    if (Math.abs(candidate.fret - HOME_FRET) < Math.abs(best.fret - HOME_FRET)) best = candidate;
  }
  return best;
}

/** Лад, к которому тяготеет рука, когда позиция не задана источником. */
const HOME_FRET = 5;

/** All playable positions of a pitch, from the highest string down. */
export function positionsFor(pitch: number): GuitarPosition[] {
  const result: GuitarPosition[] = [];
  for (let string = 1; string <= STANDARD_TUNING.length; string++) {
    const open = STANDARD_TUNING[string - 1];
    const fret = pitch - open;
    if (fret >= 0 && fret <= MAX_FRET) result.push({ string, fret });
  }
  return result;
}

/**
 * Позиции для списка нот.
 *
 * У части источников (EG-Solo) струн и ладов нет — только высота. Чтобы
 * табулатура и гриф были не «разбросаны», позиции выбираются так, как играл бы
 * человек: рука остаётся на одном месте и переходит на соседние струны.
 * Позиции, заданные источником, сохраняются как есть.
 */
export function derivePositions(notes: LegendaryNote[]): (GuitarPosition | null)[] {
  const result: (GuitarPosition | null)[] = [];
  let previous: GuitarPosition | null = null;

  for (const note of notes) {
    if (note.string !== undefined && note.fret !== undefined && note.string >= 1 && note.string <= 6) {
      const stored: GuitarPosition = { string: note.string, fret: note.fret };
      result.push(stored);
      previous = stored;
      continue;
    }

    const candidates = positionsFor(note.pitch);
    if (candidates.length === 0) {
      result.push(null);
      continue;
    }

    let best = candidates[0];
    let bestCost = positionCost(best, previous);
    for (const candidate of candidates.slice(1)) {
      const cost = positionCost(candidate, previous);
      if (cost < bestCost) {
        best = candidate;
        bestCost = cost;
      }
    }
    result.push(best);
    previous = best;
  }

  return result;
}

/** Стоимость перехода: смена струны дороже, чем сдвиг по ладам. */
function positionCost(candidate: GuitarPosition, previous: GuitarPosition | null): number {
  const fretCost = Math.abs(candidate.fret - HOME_FRET) * 0.35;
  if (!previous) return fretCost;
  const stringCost = Math.abs(candidate.string - previous.string) * 2.5;
  const moveCost = Math.abs(candidate.fret - previous.fret) * 0.8;
  return fretCost + stringCost + moveCost;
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
