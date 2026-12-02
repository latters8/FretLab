import { getScaleById } from '../data/scales';
import { parseChord } from './TargetNoteEngine';

export interface MelodyNote {
  pitch: string;
  pitchClass: string;
  midi: number;
  string: number;
  fret: number;
  durationBeats: number;
  isRest: boolean;
}

const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const OPEN_STRING_MIDI = [40, 45, 50, 55, 59, 64];

const createRandom = (seed: string): (() => number) => {
  let value = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    value ^= seed.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return () => {
    value += 0x6D2B79F5;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
};

const getFretboardCandidates = (pitchClasses: Set<number>, position: number): Omit<MelodyNote, 'durationBeats' | 'isRest'>[] => {
  const candidates: Omit<MelodyNote, 'durationBeats' | 'isRest'>[] = [];
  for (let string = 0; string < OPEN_STRING_MIDI.length; string++) {
    for (let fret = position; fret <= position + 4; fret++) {
      const midi = OPEN_STRING_MIDI[string] + fret;
      const pitchClass = SHARP_NOTES[midi % 12];
      if (pitchClasses.has(midi % 12) && midi >= 48 && midi <= 76) {
        candidates.push({
          pitch: `${pitchClass}${Math.floor(midi / 12) - 1}`,
          pitchClass,
          midi,
          string,
          fret,
        });
      }
    }
  }
  return candidates;
};

export function generateEchoPhrase(
  chordName: string,
  scaleId: string,
  level: number,
  seed: string,
  position?: number,
): MelodyNote[] {
  const chord = parseChord(chordName);
  if (!chord) throw new Error(`Unsupported chord: ${chordName}`);
  const safeLevel = Math.max(1, Math.min(5, Math.floor(level)));
  const random = createRandom(seed);
  const scale = getScaleById(scaleId);
  const chordTones = new Set(chord.intervals.map(interval => (chord.root + interval) % 12));
  const scaleTones = new Set(scale.intervals.map(interval => (chord.root + interval) % 12));
  const handPosition = position ?? 3 + Math.floor(random() * 3);
  const candidates = (position === -1
    ? (() => {
      const allCandidates: Omit<MelodyNote, 'durationBeats' | 'isRest'>[] = [];
      for (let string = 0; string < OPEN_STRING_MIDI.length; string++) {
        for (let fret = 0; fret <= 24; fret++) {
          const midi = OPEN_STRING_MIDI[string] + fret;
          const pitchClass = SHARP_NOTES[midi % 12];
          if ((safeLevel === 1 ? chordTones : scaleTones).has(midi % 12) && midi >= 48 && midi <= 76) {
            allCandidates.push({
              pitch: `${pitchClass}${Math.floor(midi / 12) - 1}`,
              pitchClass,
              midi,
              string,
              fret,
            });
          }
        }
      }
      return allCandidates;
    })()
    : getFretboardCandidates(safeLevel === 1 ? chordTones : scaleTones, handPosition)
      .sort((left, right) => left.midi - right.midi))
    .sort((left, right) => left.midi - right.midi);
  if (candidates.length === 0) throw new Error(`No playable notes found for ${chordName} in this fretboard position`);

  const noteCount = safeLevel + 2;
  const notes: MelodyNote[] = [];
  const chordCandidates = candidates.filter(note => chordTones.has(note.midi % 12));
  const startPool = chordCandidates.length > 0 ? chordCandidates : candidates;
  let previous = startPool[Math.floor(random() * startPool.length)];
  const contours = [
    [1, 1, -1, -1, 1],
    [1, -1, 1, -1, 1],
    [-1, -1, 1, 1, -1],
    [-1, 1, -1, 1, -1],
    [1, 1, 1, -1, -1],
    [-1, -1, -1, 1, 1],
    [1, -1, -1, 1, 1],
    [-1, 1, 1, -1, -1],
  ];
  const simpleRhythms = [
    [0.75, 1],
    [1, 0.75],
    [0.5, 0.5, 1],
    [1, 0.5, 0.5],
    [0.5, 1, 0.5],
  ];
  const variedRhythms = [
    [0.5, 0.5, 1, 1],
    [0.75, 1.25, 0.5, 1],
    [1, 0.5, 0.5, 1],
    [1.5, 0.5, 1],
    [0.5, 1, 0.5, 1.5],
    [1.25, 0.75, 0.75, 0.75],
    [0.75, 0.75, 1.5, 0.5],
  ];
  const contour = contours[Math.floor(random() * contours.length)];
  const rhythmOptions = safeLevel <= 2 ? simpleRhythms : variedRhythms;
  const rhythm = rhythmOptions[Math.floor(random() * rhythmOptions.length)];
  const restAfter = Math.floor(random() * (noteCount - 1));

  for (let index = 0; index < noteCount; index++) {
    const isEnding = index === noteCount - 1;
    const useChordTone = safeLevel === 1 || isEnding || random() < (safeLevel === 2 ? 0.75 : 0.58);
    const rootCandidates = isEnding ? candidates.filter(note => note.midi % 12 === chord.root) : [];
    const allowed = isEnding
      ? rootCandidates.length > 0 ? rootCandidates : chordCandidates
      : useChordTone
        ? chordCandidates
        : candidates;
    const distinct = allowed.filter(note => note.midi !== previous.midi);
    const pool = distinct.length > 0 ? distinct : allowed.length > 0 ? allowed : candidates;
    const stepwise = pool.filter(note => Math.abs(note.midi - previous.midi) <= 5);
    const choices = stepwise.length > 0 ? stepwise : pool.filter(note => Math.abs(note.midi - previous.midi) <= 7);
    const availableChoices = choices.length > 0 ? choices : pool;
    const direction = contour[index % contour.length];
    const scored = availableChoices.map(note => {
      const interval = note.midi - previous.midi;
      const directionPenalty = interval !== 0 && Math.sign(interval) === direction ? 0 : 2;
      const leapPenalty = Math.abs(interval) <= 2 ? 0 : Math.abs(interval) <= 5 ? 1 : 4;
      return { note, score: leapPenalty + directionPenalty };
    });
    const bestScore = Math.min(...scored.map(candidate => candidate.score));
    const bestCandidates = scored
      .filter(candidate => candidate.score <= bestScore + 1.5)
      .map(candidate => candidate.note);
    const selected = isEnding && pool.length > 0
      ? pool.reduce((nearest, note) =>
        Math.abs(note.midi - previous.midi) < Math.abs(nearest.midi - previous.midi) ? note : nearest,
      pool[0])
      : bestCandidates[Math.floor(random() * bestCandidates.length)];
    previous = selected;
    const durationBeats = isEnding
      ? 1.5
      : rhythm[index % rhythm.length];
    notes.push({
      ...selected,
      durationBeats,
      isRest: false,
    });
    if (index === restAfter) {
      notes.push({
        pitch: '',
        pitchClass: '',
        midi: -1,
        string: -1,
        fret: -1,
        durationBeats: 0.5,
        isRest: true,
      });
    }
  }
  if (safeLevel === 5) {
    notes.push({
      pitch: '',
      pitchClass: '',
      midi: -1,
      string: -1,
      fret: -1,
      durationBeats: 1,
      isRest: true,
    });
  }
  return notes;
}
