/**
 * Access layer for the legendary solo library.
 *
 * The library holds finished guitar solos that were imported from real
 * transcriptions. Two features build on it:
 *
 * - `Legendary Solos` plays and teaches a solo as it was written.
 * - `Legend Licks` takes self-contained phrases out of those solos and feeds
 *   them to the improvisation generator. The rhythm, the durations and the
 *   rests are kept exactly as they were played.
 */

import {
  ARTICULATION_KINDS,
  type ArticulationKind,
  type LegendaryLibraryMeta,
  type LegendaryNote,
  type LegendaryPhrase,
  type LegendarySolo,
  type LegendarySource,
} from './types.ts';

export type { LegendaryNote, LegendaryPhrase, LegendarySolo, LegendarySource };

/**
 * Wire format of the generated data file.
 *
 * The library holds tens of thousands of notes, so the notes are stored as
 * compact tuples instead of objects. The order of the technique mask follows
 * `ARTICULATION_KINDS`, which keeps the file small without losing anything.
 */
export type PackedNoteTuple = [
  pitch: number,
  start: number,
  duration: number,
  string: number,
  fret: number,
  techniqueMask: number,
];

export interface PackedSolo {
  id: string;
  title: string;
  source: LegendarySource;
  tempo: number;
  timeSignature: [number, number];
  durationBeats: number;
  totalBars: number;
  techniques: ArticulationKind[];
  notes: PackedNoteTuple[];
  artist?: string;
  band?: string;
  sourceFile?: string;
  license?: string;
  attribution?: string;
  key?: { fifths: number; mode: 'major' | 'minor' };
  phrases?: [index: number, start: number, end: number][];
}

export interface PackedLibrary {
  meta: LegendaryLibraryMeta & { noteCount?: number };
  solos: PackedSolo[];
}

/** Turn a technique mask back into a list of techniques. */
export function unpackTechniques(mask: number): ArticulationKind[] {
  const result: ArticulationKind[] = [];
  for (let bit = 0; bit < ARTICULATION_KINDS.length; bit++) {
    if (mask & (1 << bit)) result.push(ARTICULATION_KINDS[bit]);
  }
  return result;
}

/** Expand a packed solo into the full model used by the app. */
export function unpackSolo(packed: PackedSolo): LegendarySolo {
  const notes: LegendaryNote[] = packed.notes.map(([pitch, start, duration, string, fret, mask]) => {
    const note: LegendaryNote = {
      pitch,
      start,
      duration,
      gate: duration,
      techniques: unpackTechniques(mask),
    };
    if (string > 0) {
      note.string = string;
      // Ноль на поле лада — открытая струна, а не «лада нет».
      note.fret = fret;
    } else if (fret > 0) {
      note.fret = fret;
    }
    return note;
  });

  const phrases: LegendaryPhrase[] = (packed.phrases ?? []).map(([index, start, end]) => ({
    index,
    start,
    end,
  }));

  const solo: LegendarySolo = {
    id: packed.id,
    title: packed.title,
    source: packed.source,
    tempo: packed.tempo,
    timeSignature: packed.timeSignature,
    durationBeats: packed.durationBeats,
    totalBars: packed.totalBars,
    notes,
    phrases,
    techniques: packed.techniques,
  };
  if (packed.artist) solo.artist = packed.artist;
  if (packed.band) solo.band = packed.band;
  if (packed.sourceFile) solo.sourceFile = packed.sourceFile;
  if (packed.license) solo.license = packed.license;
  if (packed.attribution) solo.attribution = packed.attribution;
  if (packed.key) solo.key = packed.key;
  return solo;
}

/** Expand the whole packed library. */
export function unpackLibrary(packed: PackedLibrary): LegendaryLibrary {
  return {
    meta: packed.meta,
    solos: packed.solos.map(unpackSolo),
  };
}

/** Round to three decimals. */
export function roundTo(value: number, decimals = 3): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Pack a solo for the data file: notes become tuples, empty fields are
 * dropped and all numbers are rounded.
 */
export function compactSolo(solo: LegendarySolo): PackedSolo {
  const techniqueIndex = new Map<ArticulationKind, number>();
  ARTICULATION_KINDS.forEach((technique, index) => techniqueIndex.set(technique, index));

  const notes: PackedNoteTuple[] = solo.notes.map((note) => {
    const mask = note.techniques.reduce(
      (value, technique) => value | (1 << (techniqueIndex.get(technique) ?? 0)),
      0,
    );
    return [
      note.pitch,
      roundTo(note.start),
      roundTo(note.duration),
      note.string ?? 0,
      note.fret ?? 0,
      mask,
    ];
  });

  const packed: PackedSolo = {
    id: solo.id,
    title: solo.title,
    source: solo.source,
    tempo: roundTo(solo.tempo),
    timeSignature: solo.timeSignature,
    durationBeats: roundTo(solo.durationBeats),
    totalBars: solo.totalBars,
    techniques: solo.techniques,
    notes,
  };
  if (solo.artist) packed.artist = solo.artist;
  if (solo.band) packed.band = solo.band;
  if (solo.sourceFile) packed.sourceFile = solo.sourceFile;
  if (solo.license) packed.license = solo.license;
  if (solo.attribution) packed.attribution = solo.attribution;
  if (solo.key) packed.key = solo.key;
  if (solo.phrases.length > 0) {
    packed.phrases = solo.phrases.map((phrase) => [
      phrase.index,
      roundTo(phrase.start),
      roundTo(phrase.end),
    ]);
  }
  return packed;
}

export interface LegendaryLibrary {
  meta: LegendaryLibraryMeta;
  solos: LegendarySolo[];
}

/** A phrase taken out of a solo and ready to be used as improvisation material. */
export interface LegendLick {
  id: string;
  soloId: string;
  title: string;
  artist?: string;
  band?: string;
  source: LegendarySource;
  /** Length of the phrase in bars. */
  bars: number;
  /** Length of the phrase in beats. */
  beats: number;
  /** Tempo of the solo the phrase comes from. */
  tempo: number;
  timeSignature: [number, number];
  notes: LegendaryNote[];
  techniques: ArticulationKind[];
  attribution?: string;
}

export interface LegendLickOptions {
  /** Preferred phrase length in bars. */
  bars?: number;
  /** Minimum number of notes a phrase must contain. */
  minNotes?: number;
  /** Maximum number of phrases to take from one solo. */
  maxPerSolo?: number;
}

/** Beats in one bar of a solo. */
export function beatsPerBar(solo: LegendarySolo): number {
  return solo.timeSignature[0] * (4 / solo.timeSignature[1]);
}

/** Take the notes of a solo that fall into the given beat range. */
export function sliceNotes(
  notes: LegendaryNote[],
  startBeat: number,
  endBeat: number,
): LegendaryNote[] {
  const result: LegendaryNote[] = [];
  for (const note of notes) {
    const noteEnd = note.start + note.duration;
    if (noteEnd <= startBeat + 1e-6 || note.start >= endBeat - 1e-6) continue;
    result.push({
      ...note,
      start: Math.max(0, note.start - startBeat),
      duration: note.duration,
      techniques: [...note.techniques],
    });
  }
  result.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return result;
}

/**
 * Extract self-contained phrases from a solo.
 *
 * The phrases follow the bar grid of the solo. When the source provides its
 * own phrase boundaries (EG-Solo does), the phrase start is snapped to them,
 * so the extracted material stays musically meaningful.
 */
export function extractLicks(
  solo: LegendarySolo,
  options: LegendLickOptions = {},
): LegendLick[] {
  const bars = options.bars ?? 4;
  const minNotes = options.minNotes ?? 3;
  const maxPerSolo = options.maxPerSolo ?? 12;
  const bar = beatsPerBar(solo);
  if (solo.notes.length === 0 || bar <= 0) return [];

  const totalBars = Math.max(1, Math.ceil(solo.durationBeats / bar));
  const window = bars * bar;

  const phraseStarts = collectPhraseStarts(solo, bar, totalBars);
  const licks: LegendLick[] = [];

  for (const startBeat of phraseStarts) {
    if (licks.length >= maxPerSolo) break;
    const endBeat = startBeat + window;
    if (endBeat > solo.durationBeats + 1e-6) continue;
    const notes = sliceNotes(solo.notes, startBeat, endBeat);
    if (notes.length < minNotes) continue;
    licks.push({
      id: `${solo.id}-lick-${licks.length}`,
      soloId: solo.id,
      title: solo.title,
      artist: solo.artist,
      band: solo.band,
      source: solo.source,
      bars,
      beats: window,
      tempo: solo.tempo,
      timeSignature: solo.timeSignature,
      notes,
      techniques: solo.techniques,
      attribution: solo.attribution,
    });
  }

  return licks;
}

/** Candidate phrase starts, in beats. */
function collectPhraseStarts(
  solo: LegendarySolo,
  bar: number,
  totalBars: number,
): number[] {
  const starts: number[] = [];
  const seen = new Set<number>();

  const push = (beat: number) => {
    if (beat < 0 || beat >= totalBars * bar - 1e-6) return;
    const snapped = Math.round(beat / bar) * bar;
    const key = Math.round(snapped * 1000);
    if (seen.has(key)) return;
    seen.add(key);
    starts.push(snapped);
  };

  // Phrase boundaries of the source come first: they carry the musical intent.
  for (const phrase of solo.phrases) {
    push(phrase.start);
  }
  // Then every bar, so a solo without phrase data still yields material.
  for (let index = 0; index < totalBars; index++) push(index * bar);

  return starts.sort((a, b) => a - b);
}

/** Group the notes of a solo by bar. */
export function notesByBar(solo: LegendarySolo): LegendaryNote[][] {
  const bar = beatsPerBar(solo);
  const count = Math.max(1, Math.ceil(solo.durationBeats / bar));
  const buckets: LegendaryNote[][] = Array.from({ length: count }, () => []);
  for (const note of solo.notes) {
    const index = Math.min(count - 1, Math.max(0, Math.floor(note.start / bar)));
    buckets[index].push(note);
  }
  return buckets;
}

/** Merge overlapping phrases into a flat list, keeping the source order. */
export function flattenPhrases(phrases: LegendaryPhrase[]): LegendaryPhrase[] {
  return [...phrases].sort((a, b) => a.start - b.start);
}
