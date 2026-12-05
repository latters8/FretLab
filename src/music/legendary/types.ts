/**
 * Unified model for the legendary solo library.
 *
 * Every imported solo keeps the original musical data: pitch, onset, duration,
 * rests (implicit gaps between notes), tempo, time signature, key, phrase
 * boundaries and — when the source provides them — string/fret positions and
 * articulation events. Articulation is stored separately from the plain note
 * list so a technique is never confused with a pitch event.
 */

/** Techniques that can be attached to a note. `normal` means "no technique". */
export type ArticulationKind =
  | 'bend'
  | 'release'
  | 'vibrato'
  | 'slide'
  | 'hammer-on'
  | 'pull-off'
  | 'legato'
  | 'tap'
  | 'harmonic'
  | 'palm-mute'
  | 'staccato'
  | 'accent'
  | 'let-ring';

export const ARTICULATION_KINDS: readonly ArticulationKind[] = [
  'bend',
  'release',
  'vibrato',
  'slide',
  'hammer-on',
  'pull-off',
  'legato',
  'tap',
  'harmonic',
  'palm-mute',
  'staccato',
  'accent',
  'let-ring',
];

/** Where a solo came from. Determines attribution and licence shown in the UI. */
export type LegendarySource = 'guitar-solo-classification' | 'eg-solo' | 'session-solos';

export interface LegendaryNote {
  /** MIDI note number, 0..127. */
  pitch: number;
  /** Onset in beats (quarter notes) from the start of the solo. */
  start: number;
  /** Sounding duration in beats. */
  duration: number;
  /** Note length actually held before mute, in beats. Defaults to `duration`. */
  gate: number;
  /** String index, 1 = highest (thin) string, 6 = lowest (thick). */
  string?: number;
  /** Fret number, 1..24. */
  fret?: number;
  /** Techniques attached to this note. */
  techniques: ArticulationKind[];
}

export interface LegendaryPhrase {
  /** Index inside the solo, starting at 0. */
  index: number;
  /** Phrase start in beats. */
  start: number;
  /** Phrase end in beats. */
  end: number;
}

export interface LegendarySolo {
  /** Stable id, unique inside the library. */
  id: string;
  /** Human readable title. */
  title: string;
  /** Guitarist credited with the part, when the source names one. */
  artist?: string;
  /** Band or recording artist, when the source names one. */
  band?: string;
  source: LegendarySource;
  /** File the data was imported from (for the credits screen). */
  sourceFile?: string;
  /** Short licence / usage note for this source. */
  license?: string;
  /** Attribution line to display next to the solo. */
  attribution?: string;
  /** Tempo in beats per minute (default 120 when the source omits it). */
  tempo: number;
  /** Time signature as [beats per bar, beat unit]. */
  timeSignature: [number, number];
  /** Key signature: circle-of-fifths position plus mode. */
  key?: { fifths: number; mode: 'major' | 'minor' };
  /** Total length in beats. */
  durationBeats: number;
  /** Total length in bars (rounded up). */
  totalBars: number;
  /** Notes in playing order. */
  notes: LegendaryNote[];
  /** Phrase boundaries, when the source provides them. */
  phrases: LegendaryPhrase[];
  /** Union of techniques used in this solo. */
  techniques: ArticulationKind[];
}

export interface LegendaryLibraryMeta {
  /** Total number of solos in the library. */
  soloCount: number;
  /** Solos that carry at least one articulation event. */
  articulatedCount: number;
  /** Solos whose notes carry string/fret positions. */
  fingeredCount: number;
  /** Union of techniques across the whole library. */
  techniques: ArticulationKind[];
  /** Per-source breakdown. */
  sources: Record<LegendarySource, number>;
  /** Total number of notes in the library. */
  noteCount?: number;
}

/** Note that a technique event happened between two notes (no pitch of its own). */
export interface LegendaryTechniqueEvent {
  /** Beat position of the event. */
  start: number;
  /** Length of the event in beats. */
  duration: number;
  kind: ArticulationKind;
  /** Pitch of the note the technique belongs to, when known. */
  pitch?: number;
}
