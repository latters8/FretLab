/**
 * MusicXML (score-partwise) reader for the legendary solo library.
 *
 * The importer keeps every musical value the source provides: pitch, onset,
 * duration, rests, tempo, time signature, key, phrase boundaries (via repeats
 * and bar lines), string/fret positions and ties — the only articulation-like
 * marker the Guitar Solo Classification files contain. Nothing is invented:
 * when the file has no technique information, the notes stay technique-free.
 *
 * Two things about the source are worth knowing:
 *
 *  - **Parts stay apart.** A score can carry several parts (`guitar 1`,
 *    `solo1`, `Bass`, `Drums`…). Each part is parsed separately, and the solo
 *    is chosen by name, so the library never mixes a bass line or a drum part
 *    into a guitar solo.
 *  - **The pitch is written an octave high.** Guitar notation sounds an octave
 *    lower than it is written; in these files every note is exactly one octave
 *    above the position given by its string and fret. The importer returns the
 *    written pitch — the sounding transposition is applied when the library is
 *    built.
 */

import {
  childNamed,
  childNumber,
  childText,
  childrenNamed,
  parseXml,
  type XmlElement,
} from './xml.ts';

export interface MusicXmlNote {
  /** MIDI note number. */
  pitch: number;
  /** Onset in beats from the start of the part. */
  start: number;
  /** Duration in beats. */
  duration: number;
  /** Sustain (tie) start — the note is held over into the next note. */
  tieStart: boolean;
  /** Sustain (tie) stop — the note continues from the previous one. */
  tieStop: boolean;
  string?: number;
  fret?: number;
}

export interface MusicXmlSolo {
  title?: string;
  composer?: string;
  /** Names of the parts in the score. */
  partNames: string[];
  tempo: number;
  timeSignature: [number, number];
  key?: { fifths: number; mode: 'major' | 'minor' };
  /** Tuning of each staff, from low to high string. */
  tunings: string[][];
  /** Notes of the solo part (see `parts`). */
  notes: MusicXmlNote[];
  /** Every part of the score, parsed separately. */
  parts: MusicXmlPart[];
  /** Measure numbers where a repeat or a section change happens. */
  sectionMarkers: number[];
  totalBeats: number;
  measureCount: number;
}

/** One part (staff) of a MusicXML score. */
export interface MusicXmlPart {
  /** Part name from the score: `solo1`, `Track 1`, `Bass`… */
  name: string;
  /** Notes of the part. */
  notes: MusicXmlNote[];
  /** Length of the part in beats. */
  totalBeats: number;
  /** Number of measures in the part. */
  measureCount: number;
}

const STEP_TO_SEMITONE: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function pitchToMidi(step: string, octave: number, alter: number): number {
  const base = STEP_TO_SEMITONE[step.toUpperCase()];
  if (base === undefined) return 60;
  return (octave + 1) * 12 + base + alter;
}

function parseKey(element: XmlElement | undefined): { fifths: number; mode: 'major' | 'minor' } | undefined {
  if (!element) return undefined;
  const fifths = childNumber(element, 'fifths');
  if (fifths === undefined) return undefined;
  const mode = childText(element, 'mode');
  return { fifths, mode: mode === 'minor' ? 'minor' : 'major' };
}

function parseTime(element: XmlElement | undefined): [number, number] | undefined {
  if (!element) return undefined;
  const beats = childNumber(element, 'beats');
  const unit = childNumber(element, 'beat-type');
  if (beats === undefined || unit === undefined) return undefined;
  return [beats, unit];
}

function parseTuning(element: XmlElement | undefined): string[] {
  const details = childNamed(element, 'staff-details');
  if (!details) return [];
  const tuning = childNamed(details, 'staff-tuning');
  if (!tuning) return [];
  return childrenNamed(tuning, 'string')
    .sort((a, b) => Number(a.attributes.number ?? 0) - Number(b.attributes.number ?? 0))
    .map((entry) => entry.text.trim());
}

/** Read a MusicXML file and return its musical content. */
export function parseMusicXml(source: string): MusicXmlSolo | null {
  const root = parseXml(source);
  if (!root) return null;

  const work = childNamed(root, 'work');
  const movement = childNamed(root, 'movement-title');
  const identification = childNamed(root, 'identification');
  const creator = identification ? childNamed(identification, 'creator') : undefined;

  const partNames: string[] = [];
  const partList = childNamed(root, 'part-list');
  if (partList) {
    for (const scorePart of childrenNamed(partList, 'score-part')) {
      partNames.push(childText(scorePart, 'part-name') ?? scorePart.attributes.id ?? '');
    }
  }

  let tempo = 120;
  const timeSignature: [number, number] = [4, 4];
  let key: { fifths: number; mode: 'major' | 'minor' } | undefined;
  const tunings: string[][] = [];
  const sectionMarkers: number[] = [];
  let totalBeats = 0;
  let measureCount = 0;

  const parts = childrenNamed(root, 'part');
  const parsedParts: MusicXmlPart[] = [];
  for (const [partIndex, part] of parts.entries()) {
    let divisions = 1;
    let position = 0; // in beats, relative to the part start
    let lastNoteStart = 0;
    let partMeasureCount = 0;
    const partNotes: MusicXmlNote[] = [];

    for (const measure of childrenNamed(part, 'measure')) {
      const measureNumber = Number(measure.attributes.number ?? partMeasureCount + 1);
      partMeasureCount = Math.max(partMeasureCount, measureNumber);

      for (const node of measure.children) {
        if (node.name === 'attributes') {
          const div = childNumber(node, 'divisions');
          if (div !== undefined && div > 0) divisions = div;
          const parsedKey = parseKey(childNamed(node, 'key'));
          if (parsedKey && !key) key = parsedKey;
          const parsedTime = parseTime(childNamed(node, 'time'));
          if (parsedTime) {
            timeSignature[0] = parsedTime[0];
            timeSignature[1] = parsedTime[1];
          }
          const tuning = parseTuning(node);
          if (tuning.length > 0) tunings[partIndex] = tuning;
        } else if (node.name === 'direction') {
          const sound = childNamed(node, 'sound');
          const soundTempo = sound?.attributes.tempo ? Number(sound.attributes.tempo) : undefined;
          if (soundTempo && Number.isFinite(soundTempo) && soundTempo > 0) tempo = soundTempo;
          else {
            const metronome = childNamed(childNamed(node, 'direction-type'), 'metronome');
            const perMinute = metronome ? childNumber(metronome, 'per-minute') : undefined;
            if (perMinute && perMinute > 0) tempo = perMinute;
          }
        } else if (node.name === 'barline') {
          const style = childText(node, 'bar-style');
          const repeat = childNamed(node, 'repeat');
          if (repeat || (style && style !== 'light-heavy')) sectionMarkers.push(measureNumber);
        } else if (node.name === 'backup') {
          const duration = childNumber(node, 'duration') ?? 0;
          position -= duration / divisions;
        } else if (node.name === 'forward') {
          const duration = childNumber(node, 'duration') ?? 0;
          position += duration / divisions;
        } else if (node.name === 'note') {
          const duration = childNumber(node, 'duration') ?? 0;
          const isChord = childNamed(node, 'chord') !== undefined;
          const isRest = childNamed(node, 'rest') !== undefined;
          const isGrace = childNamed(node, 'grace') !== undefined;
          const timeModification = childNamed(node, 'time-modification');

          if (!isChord) {
            lastNoteStart = position;
          }
          const noteStart = isChord ? lastNoteStart : position;

          if (!isRest) {
            const pitchElement = childNamed(node, 'pitch');
            if (pitchElement) {
              const step = childText(pitchElement, 'step') ?? 'C';
              const octave = childNumber(pitchElement, 'octave') ?? 4;
              const alter = childNumber(pitchElement, 'alter') ?? 0;
              const tieElements = childrenNamed(node, 'tie');
              const notations = childNamed(node, 'notations');
              const technical = notations ? childNamed(notations, 'technical') : undefined;
              const stringNumber = technical ? childNumber(technical, 'string') : undefined;
              const fret = technical ? childNumber(technical, 'fret') : undefined;

              const note: MusicXmlNote = {
                pitch: pitchToMidi(step, octave, alter),
                start: noteStart,
                duration: isGrace ? 0 : duration / divisions,
                tieStart: tieElements.some((tie) => tie.attributes.type === 'start'),
                tieStop: tieElements.some((tie) => tie.attributes.type === 'stop'),
              };
              if (stringNumber !== undefined) note.string = stringNumber;
              if (fret !== undefined) note.fret = fret;
              partNotes.push(note);
              if (timeModification) {
                // Tuplets keep their real sounding length in the source; nothing to
                // correct here, the flag only marks that the note is not metric.
                note.duration = duration / divisions;
              }
            }
          }

          if (!isChord) position += duration / divisions;
          if (isChord && position < noteStart + duration / divisions) {
            position = noteStart + duration / divisions;
          }
        }
      }
    }
    totalBeats = Math.max(totalBeats, position);
    measureCount = Math.max(measureCount, partMeasureCount);
    partNotes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
    parsedParts.push({
      name: partNames[partIndex] ?? `Part ${partIndex + 1}`,
      notes: partNotes,
      totalBeats: position,
      measureCount: partMeasureCount,
    });
  }

  // Основная партия — соло. В файлах, где есть несколько партий, соло
  // названы прямо (`solo1`, `solo2`); в одночастных файлах берётся единственная.
  const mainPart = parsedParts.find(part => /solo/i.test(part.name)) ?? parsedParts[0];
  const notes = mainPart?.notes ?? [];

  return {
    title: childText(root, 'movement-title') ?? movement?.text.trim() ?? childText(work ?? root, 'work-title'),
    composer: creator?.text.trim(),
    partNames,
    tempo,
    timeSignature,
    key,
    tunings: tunings.filter(Boolean),
    notes,
    parts: parsedParts,
    sectionMarkers: Array.from(new Set(sectionMarkers)).sort((a, b) => a - b),
    totalBeats,
    measureCount,
  };
}
