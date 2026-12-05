/**
 * Legend Licks — phrases taken out of the legendary solos and used as
 * improvisation material.
 *
 * The phrases keep the rhythm, the durations and the rests of the original
 * recording. They can be transposed so that they fit the chord that is
 * currently played.
 */

import type { MelodyNote } from '../../engines/PhraseEchoEngine';
import {
  extractLicks,
  unpackLibrary,
  type LegendaryLibrary,
  type LegendLick,
} from './library.ts';
import { pitchToPosition } from './positions.ts';
import type { LegendaryNote } from './types.ts';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface LegendLickOptions {
  /** Length of a phrase in bars. */
  bars?: number;
  /** Minimum number of notes in a phrase. */
  minNotes?: number;
  /** Maximum number of phrases taken from one solo. */
  maxPerSolo?: number;
}

let cachedLicks: LegendLick[] | null = null;
let cachedLibrary: LegendaryLibrary | null = null;

/**
 * Load the library and cut it into phrases.
 *
 * The data file is loaded on demand and the phrases are cached, so switching
 * between the generator and the legend material stays fast.
 */
export async function loadLegendLicks(options: LegendLickOptions = {}): Promise<LegendLick[]> {
  if (cachedLicks) return cachedLicks;
  const module = await import('../../data/legendaryLibrary.json');
  const library = unpackLibrary(module.default as never);
  cachedLibrary = library;
  const licks: LegendLick[] = [];
  for (const solo of library.solos) {
    licks.push(...extractLicks(solo, options));
  }
  cachedLicks = licks;
  return licks;
}

/** The loaded library, if the licks were already loaded. */
export function getLegendLibrary(): LegendaryLibrary | null {
  return cachedLibrary;
}

/** Distinct guitarists (or bands) that contributed phrases. */
export function legendGuitarists(licks: LegendLick[]): string[] {
  const names = new Set<string>();
  for (const lick of licks) {
    const name = lick.artist ?? lick.band;
    if (name) names.add(name);
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

/** Pick a phrase: either a random one or a random one of a given guitarist. */
export function pickLegendLick(licks: LegendLick[], guitarist: string): LegendLick | null {
  if (licks.length === 0) return null;
  const pool =
    guitarist === 'random'
      ? licks
      : licks.filter((lick) => (lick.artist ?? lick.band) === guitarist);
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Turn a phrase into the note list the practice mode works with.
 *
 * Gaps between the notes become rests, so the rhythm of the original
 * performance is preserved exactly.
 */
export function legendLickToMelodyNotes(
  notes: LegendaryNote[],
  totalBeats: number,
  semitones = 0,
): MelodyNote[] {
  const result: MelodyNote[] = [];
  let cursor = 0;

  const pushRest = (duration: number) => {
    result.push({
      pitch: '',
      pitchClass: '',
      midi: 0,
      string: 0,
      fret: 0,
      durationBeats: duration,
      isRest: true,
    });
  };

  for (const note of notes) {
    const start = note.start;
    if (start > cursor + 1e-6) {
      pushRest(start - cursor);
      cursor = start;
    }
    const midi = Math.max(0, Math.min(127, note.pitch + semitones));
    const position = pitchToPosition(midi);
    result.push({
      pitch: `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`,
      pitchClass: NOTE_NAMES[midi % 12],
      midi,
      // The practice mode counts strings from the low E, the library from the
      // high one.
      string: position ? 6 - position.string : 0,
      fret: position ? position.fret : 0,
      durationBeats: note.duration,
      isRest: false,
    });
    cursor = Math.max(cursor, note.start + note.duration);
  }

  if (cursor < totalBeats - 1e-6) pushRest(totalBeats - cursor);
  return result;
}

/**
 * Shift a phrase so that its lowest note matches the given pitch class.
 *
 * This is the harmonic adaptation: the melodic shape of the phrase stays the
 * same, but it now sits on the chord that is being practised.
 */
export function transpositionForChord(notes: LegendaryNote[], rootPitchClass: number): number {
  if (notes.length === 0) return 0;
  const lowest = Math.min(...notes.map((note) => note.pitch));
  return ((rootPitchClass - (lowest % 12)) % 12 + 12) % 12;
}

/** Length of a phrase in beats. */
export function lickBeats(lick: LegendLick): number {
  return lick.bars * lick.timeSignature[0] * (4 / lick.timeSignature[1]);
}
