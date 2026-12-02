import type { ChordBeatEvent } from '../types/song';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function getChordRoot(chord: ChordBeatEvent): string {
  return chord.chord.match(/^[A-G](?:#|b)?/i)?.[0]?.replace('b', '#') ?? chord.notes[0] ?? 'C';
}

export function getChordTones(chord: ChordBeatEvent): string[] {
  return chord.notes.length > 0
    ? chord.notes.map(note => note.replace(/[^A-G#b]/g, ''))
    : [getChordRoot(chord)];
}

export function getAvailableTensions(chord: ChordBeatEvent): string[] {
  const root = getChordRoot(chord);
  const rootIndex = NOTE_NAMES.indexOf(root);
  if (rootIndex < 0) return [];

  const quality = chord.chord.toLowerCase();
  const isMajor = !quality.includes('m') || quality.includes('maj');
  const intervals = isMajor ? [2, 5, 9] : [2, 5, 8];
  return intervals
    .map(interval => NOTE_NAMES[(rootIndex + interval) % 12])
    .filter(note => !getChordTones(chord).includes(note));
}

export function getApproachNotes(chord: ChordBeatEvent): string[] {
  return getChordTones(chord).flatMap(note => {
    const index = NOTE_NAMES.indexOf(note);
    if (index < 0) return [];
    return [NOTE_NAMES[(index - 1 + 12) % 12], NOTE_NAMES[(index + 1) % 12]];
  }).filter((note, index, notes) => notes.indexOf(note) === index);
}

export function getSafeNotes(chord: ChordBeatEvent, strongBeat: boolean): string[] {
  const tones = getChordTones(chord);
  if (strongBeat) return tones;

  const root = getChordRoot(chord);
  const rootIndex = NOTE_NAMES.indexOf(root);
  if (rootIndex < 0) return [...tones, ...getApproachNotes(chord)];

  const quality = chord.chord.toLowerCase();
  const isMinor = quality.includes('m') && !quality.includes('maj');
  const intervals = isMinor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const diatonicPassing = intervals.map(interval => NOTE_NAMES[(rootIndex + interval) % 12]);
  return [...tones, ...diatonicPassing, ...getApproachNotes(chord)]
    .filter((note, index, notes) => notes.indexOf(note) === index);
}
