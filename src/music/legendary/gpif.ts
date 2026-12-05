/**
 * Guitar Pro 7/8 (GPIF) reader for the legendary solo library.
 *
 * A `.gp` file is a ZIP archive; the music lives in `Content/score.gpif` as
 * XML. The importer keeps the hand-transcribed data as it is: pitch, string,
 * fret, note value, tempo, time signature, key and every articulation mark
 * Guitar Pro stores (bend, hammer-on/pull-off, slide, palm mute, harmonic,
 * tapping, vibrato, accent, let ring).
 *
 * One Guitar Pro quirk needs care: a bar can contain more written note value
 * than its time signature, because Guitar Pro writes the full nominal value
 * of a note that is tied across the bar line. The importer therefore
 * compresses such a bar to its exact length, which keeps the bar grid intact
 * — important for bar loops and phrase extraction — while preserving the
 * relative rhythm. Bars with a trailing rest keep their real length.
 */

import {
  childNamed,
  childText,
  childrenNamed,
  parseXml,
  type XmlElement,
} from './xml.ts';
import type { ArticulationKind } from './types.ts';

export interface GpifNote {
  pitch: number;
  start: number;
  duration: number;
  string?: number;
  fret?: number;
  techniques: ArticulationKind[];
  /** Internal: the note starts a tie chain. */
  tieOrigin?: boolean;
  /** Internal: the note continues a tie chain and is not struck again. */
  tieDestination?: boolean;
}

export interface GpifSolo {
  title: string;
  subtitle?: string;
  artist?: string;
  copyright?: string;
  tabber?: string;
  tempo: number;
  timeSignature: [number, number];
  key?: { fifths: number; mode: 'major' | 'minor' };
  notes: GpifNote[];
  totalBars: number;
  durationBeats: number;
}

/** Note value in 1/1024 of a whole note. */
const NOTE_VALUE_UNITS: Record<string, number> = {
  Whole: 4096,
  Half: 2048,
  Quarter: 1024,
  Eighth: 512,
  '16th': 256,
  '32nd': 128,
  '64th': 64,
  '128th': 32,
  '256th': 16,
  '512th': 8,
};

interface Rhythm {
  units: number;
}

function rhythmUnits(element: XmlElement): number {
  const value = childText(element, 'NoteValue') ?? 'Quarter';
  const base = NOTE_VALUE_UNITS[value] ?? 1024;
  const dots = childNamed(element, 'AugmentationDot');
  const dotCount = dots ? Number(dots.attributes.count ?? 1) : 0;
  let units = base;
  if (dotCount > 0) units = base * (2 - 1 / 2 ** dotCount);
  const tuplet = childNamed(element, 'PrimaryTuplet');
  if (tuplet) {
    const numerator = Number(tuplet.attributes.num ?? 0);
    const denominator = Number(tuplet.attributes.den ?? 0);
    if (numerator > 0 && denominator > 0) units = (units * denominator) / numerator;
  }
  return units;
}

interface GpifNoteData {
  pitch?: number;
  string?: number;
  fret?: number;
  techniques: ArticulationKind[];
  tieOrigin: boolean;
  tieDestination: boolean;
}

function readProperty(properties: XmlElement | undefined, name: string): XmlElement | undefined {
  if (!properties) return undefined;
  return childrenNamed(properties, 'Property').find((p) => p.attributes.name === name);
}

function propertyNumber(properties: XmlElement | undefined, name: string): number | undefined {
  const property = readProperty(properties, name);
  if (!property) return undefined;
  const raw = childText(property, 'Number') ?? childText(property, 'Fret') ?? childText(property, 'String');
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function propertyEnabled(properties: XmlElement | undefined, name: string): boolean {
  const property = readProperty(properties, name);
  if (!property) return false;
  if (childNamed(property, 'Enable')) return true;
  const flags = childText(property, 'Flags');
  if (flags !== undefined) return Number(flags) !== 0;
  return false;
}

function readNote(element: XmlElement): GpifNoteData {
  const properties = childNamed(element, 'Properties');
  const techniques: ArticulationKind[] = [];

  const pitch = propertyNumber(properties, 'Midi');
  const string = propertyNumber(properties, 'String');
  const fret = propertyNumber(properties, 'Fret');

  if (propertyEnabled(properties, 'Bended')) techniques.push('bend');
  if (propertyEnabled(properties, 'HopoOrigin')) techniques.push('hammer-on');
  if (propertyEnabled(properties, 'HopoDestination')) techniques.push('pull-off');
  if (propertyEnabled(properties, 'Slide')) techniques.push('slide');
  if (propertyEnabled(properties, 'PalmMuted')) techniques.push('palm-mute');
  if (propertyEnabled(properties, 'Harmonic')) techniques.push('harmonic');
  if (propertyEnabled(properties, 'Tapped') || propertyEnabled(properties, 'LeftHandTapped')) {
    techniques.push('tap');
  }
  if (childNamed(element, 'Vibrato')) techniques.push('vibrato');
  if (childNamed(element, 'Accent')) techniques.push('accent');
  if (childNamed(element, 'LetRing')) techniques.push('let-ring');

  const tie = childNamed(element, 'Tie');
  const tieOrigin = tie?.attributes.origin === 'true';
  const tieDestination = tie?.attributes.destination === 'true';

  return {
    pitch,
    string,
    fret,
    techniques,
    tieOrigin,
    tieDestination,
  };
}

/** Parse the `Content/score.gpif` XML of a Guitar Pro 7/8 file. */
export function parseGpif(source: string): GpifSolo | null {
  const root = parseXml(source);
  if (!root) return null;

  const score = childNamed(root, 'Score');
  const title = score ? childText(score, 'Title') : undefined;
  if (!title) return null;

  const master = childNamed(root, 'MasterTrack');
  const automations = master ? childNamed(master, 'Automations') : undefined;
  let tempo = 120;
  for (const automation of automations ? childrenNamed(automations, 'Automation') : []) {
    if (childText(automation, 'Type') !== 'Tempo') continue;
    const raw = childText(automation, 'Value');
    if (!raw) continue;
    const value = Number.parseFloat(raw.split(/\s+/)[0]);
    if (Number.isFinite(value) && value > 0) tempo = value;
  }

  const masterBarsElement = childNamed(root, 'MasterBars');
  const masterBars = masterBarsElement ? childrenNamed(masterBarsElement, 'MasterBar') : [];

  let timeSignature: [number, number] = [4, 4];
  let key: GpifSolo['key'];

  const barVoices = new Map<string, number>();
  const barsElement = childNamed(root, 'Bars');
  for (const bar of barsElement ? childrenNamed(barsElement, 'Bar') : []) {
    const voices = (childText(bar, 'Voices') ?? '')
      .split(/\s+/)
      .map((value) => Number(value))
      .filter((value) => value >= 0);
    barVoices.set(bar.attributes.id ?? '', voices[0] ?? -1);
  }

  const voiceBeats = new Map<string, string[]>();
  const voicesElement = childNamed(root, 'Voices');
  for (const voice of voicesElement ? childrenNamed(voicesElement, 'Voice') : []) {
    voiceBeats.set(
      voice.attributes.id ?? '',
      (childText(voice, 'Beats') ?? '').split(/\s+/).filter(Boolean),
    );
  }

  const rhythms = new Map<string, Rhythm>();
  const rhythmsElement = childNamed(root, 'Rhythms');
  for (const rhythm of rhythmsElement ? childrenNamed(rhythmsElement, 'Rhythm') : []) {
    rhythms.set(rhythm.attributes.id ?? '', { units: rhythmUnits(rhythm) });
  }

  const beats = new Map<string, { rhythmRef: string; noteIds: string[] }>();
  const beatsElement = childNamed(root, 'Beats');
  for (const beat of beatsElement ? childrenNamed(beatsElement, 'Beat') : []) {
    const rhythmElement = childNamed(beat, 'Rhythm');
    beats.set(beat.attributes.id ?? '', {
      rhythmRef: rhythmElement?.attributes.ref ?? '',
      noteIds: (childText(beat, 'Notes') ?? '').split(/\s+/).filter(Boolean),
    });
  }

  const noteData = new Map<string, GpifNoteData>();
  const notesElement = childNamed(root, 'Notes');
  for (const note of notesElement ? childrenNamed(notesElement, 'Note') : []) {
    noteData.set(note.attributes.id ?? '', readNote(note));
  }

  const notes: GpifNote[] = [];
  let barStart = 0;
  let totalBars = 0;

  for (const masterBar of masterBars) {
    const time = childText(masterBar, 'Time');
    if (time) {
      const [beats, unit] = time.split('/').map((value) => Number(value));
      if (Number.isFinite(beats) && Number.isFinite(unit) && beats > 0 && unit > 0) {
        timeSignature = [beats, unit];
      }
    }
    const keyElement = childNamed(masterBar, 'Key');
    if (keyElement) {
      const accidentalCount = Number(childText(keyElement, 'AccidentalCount') ?? '0');
      const mode = childText(keyElement, 'Mode');
      if (Number.isFinite(accidentalCount)) {
        key = { fifths: accidentalCount, mode: mode === 'Minor' ? 'minor' : 'major' };
      }
    }

    const barIndexes = (childText(masterBar, 'Bars') ?? '').split(/\s+/).filter(Boolean);
    const barLength = timeSignature[0] * (4 / timeSignature[1]);

    // A master bar can carry one bar per track; every track shares the same
    // timeline, so the notes of all tracks are merged here.
    const entries: { rhythm: Rhythm; noteIds: string[] }[] = [];
    for (const barIndex of barIndexes) {
      const voiceId = barVoices.get(barIndex);
      if (voiceId === undefined || voiceId < 0) continue;
      for (const beatId of voiceBeats.get(String(voiceId)) ?? []) {
        const beat = beats.get(beatId);
        if (!beat) continue;
        const rhythm = rhythms.get(beat.rhythmRef) ?? { units: 1024 };
        entries.push({ rhythm, noteIds: beat.noteIds });
      }
    }

    if (entries.length > 0) {
      const rawUnits = entries.reduce((sum, entry) => sum + entry.rhythm.units, 0);
      const barUnits = barLength * 1024;
      // Guitar Pro writes the full nominal value of a note that is tied over
      // the bar line, so a bar can hold more than its time signature. Such a
      // bar is compressed to fit; a bar with a trailing rest keeps its real
      // length and stays silent until the next bar.
      const scale = rawUnits > barUnits ? barUnits / rawUnits : 1;
      let cursor = 0;
      for (const entry of entries) {
        const duration = (entry.rhythm.units / 1024) * scale;
        for (const noteId of entry.noteIds) {
          const data = noteData.get(noteId);
          if (!data || data.pitch === undefined) continue;
          const note: GpifNote = {
            pitch: data.pitch,
            start: barStart + cursor,
            duration,
            techniques: [...data.techniques],
            tieOrigin: data.tieOrigin,
            tieDestination: data.tieDestination,
          };
          if (data.string !== undefined) note.string = data.string;
          if (data.fret !== undefined) note.fret = data.fret;
          notes.push(note);
        }
        cursor += duration;
      }
      totalBars += 1;
    }

    barStart += barLength;
  }

  // A tie means the second note of the pair is not struck again.
  for (const note of notes) {
    if (!note.tieDestination) continue;
    const origin = notes.find(
      (candidate) =>
        candidate.tieOrigin &&
        candidate.pitch === note.pitch &&
        candidate.start < note.start &&
        Math.abs(candidate.start + candidate.duration - note.start) <= 0.01,
    );
    if (!origin) continue;
    note.techniques = [...new Set([...note.techniques, 'legato' as ArticulationKind])];
  }

  notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);

  return {
    title,
    subtitle: score ? childText(score, 'SubTitle') : undefined,
    artist: score ? childText(score, 'Artist') : undefined,
    copyright: score ? childText(score, 'Copyright') : undefined,
    tabber: score ? childText(score, 'Tabber') : undefined,
    tempo,
    timeSignature,
    key,
    notes,
    totalBars,
    durationBeats: barStart,
  };
}
