/**
 * EG-Solo importer.
 *
 * EG-Solo ships every clip three times: a note MIDI (pitch, onset, duration,
 * tempo, time signature, key), a technique MIDI whose note pitch encodes the
 * playing technique, and TSV tables with the same annotation in seconds plus
 * the phrase boundaries.
 *
 * The MIDI files are the primary source: they carry the tempo map and share
 * one tick grid, so a technique event can be matched to the note it belongs
 * to. Nothing is invented — a technique is only attached when a note starts
 * at exactly the same moment.
 */

import {
  extractMidiNotes,
  parseMidiFile,
  readMidiTiming,
  type MidiFile,
  type MidiTiming,
} from './smf.ts';
import type { ArticulationKind, LegendaryNote, LegendaryPhrase, LegendarySolo } from './types.ts';

/** EG-Solo encodes the playing technique as the MIDI pitch of the event. */
const TECHNIQUE_PITCH_BASE = 36;

/** Technique code (as used by the EG-Solo TSV tables) → library technique. */
export const EG_SOLO_TECHNIQUES: Record<number, ArticulationKind | undefined> = {
  0: undefined,
  1: 'slide',
  2: 'bend',
  3: 'vibrato',
  4: 'palm-mute',
  5: 'pull-off',
  6: 'harmonic',
  7: 'hammer-on',
  8: 'tap',
};

export interface EgSoloTsvRow {
  start: number;
  end: number;
  technique: string;
  phrase?: string;
}

/** Phrase markers used by the EG-Solo phrase table. */
const PHRASE_MARKERS = new Set(['begin', 'middle', 'end']);

/**
 * Read an EG-Solo TSV table.
 *
 * The tables have different shapes — the phrase table starts with an unnamed
 * index column, the note table has no index — so the columns are read by their
 * header names instead of by position. The header keeps its leading empty cell
 * on purpose: trimming the line would shift every column by one.
 */
function parseTsv(source: string): EgSoloTsvRow[] {
  const lines = source
    .replace(/\r\n/g, '\n')
    .replace(/\n+$/, '')
    .split('\n')
    .filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];
  const header = lines[0].split('\t').map((cell) => cell.trim().toLowerCase());
  const startColumn = header.indexOf('start');
  const endColumn = header.indexOf('end');
  const techniqueColumn = header.indexOf('technique');
  const phraseColumn = header.indexOf('phrase');
  const hasHeader = startColumn >= 0 && endColumn >= 0;

  const rows: EgSoloTsvRow[] = [];
  for (const line of lines.slice(1)) {
    const parts = line.split('\t');
    // Without a usable header the shape of the row tells where the columns are:
    // a trailing marker means the row starts with an index.
    const markerAt = parts.findIndex((cell) => PHRASE_MARKERS.has(cell.trim().toLowerCase()));
    const shifted = !hasHeader && markerAt === parts.length - 1 && parts.length >= 5 ? 1 : 0;
    const pick = (column: number, fallback: number) =>
      hasHeader ? parts[column] ?? '' : (parts[fallback + shifted] ?? '');

    const start = Number(pick(startColumn, parts.length - 3));
    const end = Number(pick(endColumn, parts.length - 2));
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    const technique = pick(techniqueColumn, parts.length - 1).trim();
    const row: EgSoloTsvRow = { start, end, technique };
    const marker = (hasHeader ? parts[phraseColumn] : parts[parts.length - 1])?.trim();
    if (marker) row.phrase = marker;
    rows.push(row);
  }
  return rows;
}

export interface EgSoloInput {
  id: string;
  title?: string;
  band?: string;
  noteMidi: Uint8Array;
  techniqueMidi: Uint8Array;
  /** TSV of the phrase table (index, start, end, technique, phrase marker). */
  phraseTable?: string;
}

export interface EgSoloResult {
  solo: LegendarySolo;
  /** Technique events that could not be attached to a note. */
  unattributedTechniques: number;
  /** Technique events in total. */
  techniqueEvents: number;
}

/** Import one EG-Solo clip. */
export function importEgSolo(input: EgSoloInput): EgSoloResult | null {
  let noteFile: MidiFile;
  let techniqueFile: MidiFile;
  try {
    noteFile = parseMidiFile(input.noteMidi);
    techniqueFile = parseMidiFile(input.techniqueMidi);
  } catch {
    return null;
  }

  const timing: MidiTiming = readMidiTiming(noteFile);
  const rawNotes = extractMidiNotes(noteFile, timing);
  if (rawNotes.length === 0) return null;

  const notes: LegendaryNote[] = rawNotes.map((note) => ({
    pitch: note.pitch,
    start: note.start,
    duration: Math.max(0.02, note.duration),
    gate: Math.max(0.02, note.duration),
    techniques: [],
  }));

  // Technique events live on their own MIDI track with the same tick grid.
  const techniqueNotes = extractMidiNotes(techniqueFile, readMidiTiming(techniqueFile));
  const byOnset = new Map<number, number[]>();
  for (const [index, note] of notes.entries()) {
    const key = Math.round(note.start * 1000) / 1000;
    const list = byOnset.get(key) ?? [];
    list.push(index);
    byOnset.set(key, list);
  }

  let techniqueEvents = 0;
  let unattributed = 0;
  const used = new Set<number>();
  for (const event of techniqueNotes) {
    const code = event.pitch - TECHNIQUE_PITCH_BASE;
    const technique = EG_SOLO_TECHNIQUES[code];
    techniqueEvents += 1;
    if (!technique) continue;
    const key = Math.round(event.start * 1000) / 1000;
    const candidates = byOnset.get(key);
    if (!candidates || candidates.length === 0) {
      unattributed += 1;
      continue;
    }
    const target = candidates.find((index) => !used.has(index)) ?? candidates[0];
    used.add(target);
    const note = notes[target];
    if (!note.techniques.includes(technique)) note.techniques.push(technique);
  }

  // Phrase boundaries come from the phrase table, whose markers open and close
  // a phrase; the rows in between belong to the phrase that is running. A clip
  // can start a phrase twice at the same moment, so a repeated start with the
  // same time continues the open phrase instead of closing it.
  const phrases: LegendaryPhrase[] = [];
  const phraseRows = input.phraseTable ? parseTsv(input.phraseTable) : [];
  const secondsToBeats = makeSecondsToBeats(timing);
  let openPhrase: LegendaryPhrase | undefined;
  let phraseIndex = 0;
  const closePhrase = (endBeat: number) => {
    if (!openPhrase) return;
    openPhrase.end = endBeat;
    phrases.push(openPhrase);
    openPhrase = undefined;
  };
  for (const row of phraseRows) {
    const marker = row.phrase;
    const start = secondsToBeats(row.start);
    if (marker === 'begin') {
      if (openPhrase && Math.abs(openPhrase.start - start) > 1e-6) closePhrase(start);
      if (!openPhrase) openPhrase = { index: phraseIndex++, start, end: 0 };
      continue;
    }
    if (!openPhrase) openPhrase = { index: phraseIndex++, start, end: 0 };
    if (marker === 'end') closePhrase(secondsToBeats(row.end));
  }
  if (openPhrase) {
    const last = notes[notes.length - 1];
    closePhrase(last ? last.start + last.duration : openPhrase.start);
  }

  const durationBeats = notes.reduce(
    (max, note) => Math.max(max, note.start + note.duration),
    0,
  );
  const beatsPerBar = timing.timeSignature.beats * (4 / timing.timeSignature.unit);

  const techniques = collectTechniques(notes);

  const solo: LegendarySolo = {
    id: input.id,
    title: input.title ?? input.id,
    band: input.band,
    source: 'eg-solo',
    tempo: timing.bpm,
    timeSignature: [timing.timeSignature.beats, timing.timeSignature.unit],
    key: timing.keySignature,
    durationBeats,
    totalBars: Math.max(1, Math.round(durationBeats / beatsPerBar)),
    notes,
    phrases,
    techniques,
    attribution: 'EG-Solo dataset (bryanyu1997) — note and technique annotation',
    license: 'No licence published with the dataset — free for study, ask the author before redistribution.',
  };

  return { solo, unattributedTechniques: unattributed, techniqueEvents };
}

/** Convert seconds to beats using the tempo map of the clip. */
function makeSecondsToBeats(timing: MidiTiming): (seconds: number) => number {
  const { tempoMap, division } = timing;
  const points = tempoMap.map((entry) => ({
    tick: entry.tick,
    beats: 0,
    seconds: 0,
    usPerQuarter: entry.microseconds,
  }));
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const deltaBeats = (cur.tick - prev.tick) / division;
    cur.beats = prev.beats + deltaBeats;
    cur.seconds = prev.seconds + deltaBeats * (prev.usPerQuarter / 1000000);
  }
  const fallback = points[0] ?? { tick: 0, beats: 0, seconds: 0, usPerQuarter: 500000 };
  return (seconds: number) => {
    let base = fallback;
    for (const point of points) {
      if (point.seconds <= seconds) base = point;
      else break;
    }
    const deltaBeats = (seconds - base.seconds) * (1000000 / base.usPerQuarter);
    return base.beats + deltaBeats;
  };
}

/** Union of the techniques used by a note list. */
export function collectTechniques(notes: LegendaryNote[]): ArticulationKind[] {
  const set = new Set<ArticulationKind>();
  for (const note of notes) {
    for (const technique of note.techniques) set.add(technique);
  }
  return [...set];
}
