import MidiWriter from 'midi-writer-js';

const TICKS_PER_QUARTER = 128;

export interface MidiExportNote {
  isRest?: boolean;
  fret: number | null;
  string: number;
  beatStart: number;
  beatDuration?: number;
  duration?: string;
  velocity?: number;
}

export interface MidiExportChord {
  name: string;
  notes: string[];
  beatStart: number;
  durationBeats: number;
}

export interface MidiExportData {
  bars: number;
  totalBeats: number;
  chords: MidiExportChord[];
  notes: MidiExportNote[];
}

export interface MidiBassEvent {
  pitch: string;
  beatStart: number;
  durationBeats: number;
  velocity?: number;
}

export interface MidiDrumEvent {
  hit: 'kick' | 'snare' | 'hihat' | 'crash' | 'ride' | 'tom';
  beatStart: number;
  velocity?: number;
}

/** Дорожки, которые можно выбрать для экспорта. */
export type MidiTrackName = 'melody' | 'chords' | 'bass' | 'drums';

/** Части аранжировки, из которых собираются дорожки. */
export interface MidiExportParts {
  bass: MidiBassEvent[];
  drums: MidiDrumEvent[];
}

/** Полутоновые номера названий нот. */
const NOTE_SEMITONES: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

/** Открытые струны гитары (индекс 0 — высокая E). */
const OPEN_STRING_MIDI = [64, 59, 55, 50, 45, 40];

/**
 * MIDI-высота басовой ноты.
 *
 * Бас в аранжировке назван по струне («E1» — первая струна), а звучит он
 * октавой выше: E2. Номер из названия отбрасывается, октава кладётся своя —
 * иначе файл играет на октаву ниже, чем сайт.
 */
export function bassMidiPitch(note: string): number {
  const name = note.trim().replace(/[0-9]/g, '');
  const semitone = NOTE_SEMITONES[name] ?? 0;
  // Вторая октава: C2 = 36, E2 = 40.
  return 36 + semitone;
}

/**
 * MIDI-высота аккордовой ноты.
 *
 * Аккорды на сайте играются от третьей октавы (C3 = 48), поэтому и в файле
 * они на третьей октаве — иначе дорожка не совпадёт с тем, что слышно.
 */
export function chordMidiPitch(note: string): number | null {
  const name = note.trim().replace(/[0-9]/g, '');
  const semitone = NOTE_SEMITONES[name];
  return semitone === undefined ? null : 48 + semitone;
}

/** Длительность в тиках — из длительности в долях. */
function ticksForBeats(beats: number): string {
  const ticks = Math.max(1, Math.round(beats * TICKS_PER_QUARTER));
  return `T${ticks}`;
}

/** Дорожка темпа: без неё файл играет на 120 BPM. */
type MidiTrack = InstanceType<typeof MidiWriter.Track>;

function tempoTrack(bpm: number): MidiTrack {
  const track = new MidiWriter.Track();
  track.addEvent(new (MidiWriter as any).TrackNameEvent({ text: 'FretLab' }));
  track.addEvent(new (MidiWriter as any).TempoEvent({
    bpm: Math.max(30, Math.min(300, Math.round(bpm))),
  }));
  return track;
}

/** Дорожка соло: высоты считаются из струны и лада, как на грифе. */
function melodyTrack(soloData: MidiExportData): MidiTrack {
  const track = new MidiWriter.Track();
  track.addEvent(new (MidiWriter as any).TrackNameEvent({ text: 'Melody' }));
  track.addEvent(new (MidiWriter as any).ProgramChangeEvent({ instrument: 29 }));

  soloData.notes.forEach(note => {
    if (note.isRest || note.fret === null) return;
    const pitch = OPEN_STRING_MIDI[note.string] + note.fret;
    const beatDuration = note.beatDuration;
    const duration = beatDuration !== undefined && Number.isFinite(beatDuration) && beatDuration > 0
      ? ticksForBeats(beatDuration)
      : '8';

    track.addEvent(new MidiWriter.NoteEvent({
      pitch: [String(pitch)],
      duration,
      startTick: Math.round(note.beatStart * TICKS_PER_QUARTER),
      velocity: Math.round((note.velocity || 0.7) * 127),
    }));
  });

  return track;
}

/** Дорожка аккордов: длительность — настоящая, а не всегда целая. */
function chordsTrack(soloData: MidiExportData): MidiTrack {
  const track = new MidiWriter.Track();
  track.addEvent(new (MidiWriter as any).TrackNameEvent({ text: 'Chords' }));
  track.addEvent(new (MidiWriter as any).ProgramChangeEvent({ instrument: 1 }));

  soloData.chords.forEach(chord => {
    const pitches = chord.notes
      .map(chordMidiPitch)
      .filter((pitch): pitch is number => pitch !== null)
      .map(String);

    if (pitches.length === 0) return;

    track.addEvent(new MidiWriter.NoteEvent({
      pitch: pitches,
      duration: ticksForBeats(chord.durationBeats || 4),
      startTick: Math.round(chord.beatStart * TICKS_PER_QUARTER),
      velocity: 80,
    }));
  });

  return track;
}

/** Дорожка баса. */
function bassTrack(events: MidiBassEvent[]): MidiTrack {
  const track = new MidiWriter.Track();
  track.addEvent(new (MidiWriter as any).TrackNameEvent({ text: 'Bass' }));
  track.addEvent(new (MidiWriter as any).ProgramChangeEvent({ instrument: 33 }));

  events.forEach(event => {
    track.addEvent(new MidiWriter.NoteEvent({
      pitch: [String(bassMidiPitch(event.pitch))],
      duration: ticksForBeats(event.durationBeats || 0.5),
      startTick: Math.round(event.beatStart * TICKS_PER_QUARTER),
      velocity: Math.round((event.velocity ?? 0.8) * 127),
    }));
  });

  return track;
}

/** Дорожка барабанов — General MIDI. */
const drumMidiNotes: Record<MidiDrumEvent['hit'], string> = {
  kick: '36',
  snare: '38',
  hihat: '42',
  crash: '49',
  ride: '51',
  tom: '45',
};

function drumsTrack(events: MidiDrumEvent[]): MidiTrack {
  const track = new MidiWriter.Track();
  track.addEvent(new (MidiWriter as any).TrackNameEvent({ text: 'Drums' }));

  events.forEach(event => {
    track.addEvent(new MidiWriter.NoteEvent({
      pitch: [drumMidiNotes[event.hit]],
      duration: '16',
      startTick: Math.round(event.beatStart * TICKS_PER_QUARTER),
      velocity: Math.round((event.velocity ?? 0.8) * 127),
    }));
  });

  return track;
}

/**
 * Аранжировка в одном MIDI-файле: выбранные дорожки — отдельными треками.
 *
 * Формат 1 — так его и ждёт DAW: у каждой дорожки свой инструмент, темп
 * общий. Файл получается ровно тем, что слышно на сайте, и его можно
 * открыть в любой программе и разложить по дорожкам.
 */
export function exportArrangementToMidi(
  soloData: MidiExportData,
  parts: MidiExportParts,
  tracks: Record<MidiTrackName, boolean>,
  bpm: number,
): Uint8Array {
  const midiTracks: MidiTrack[] = [tempoTrack(bpm)];

  if (tracks.melody) midiTracks.push(melodyTrack(soloData));
  if (tracks.chords) midiTracks.push(chordsTrack(soloData));
  if (tracks.bass) midiTracks.push(bassTrack(parts.bass));
  if (tracks.drums) midiTracks.push(drumsTrack(parts.drums));

  return new MidiWriter.Writer(midiTracks).buildFile() as Uint8Array;
}

export function downloadMidiFile(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${filename}.mid`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Ссылку нельзя отзывать сразу: браузер начинает загрузку не мгновенно,
  // и отзыв без задержки обрывает файл на полпути.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
