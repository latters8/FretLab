/**
 * Minimal Standard MIDI File reader.
 *
 * Dependency free on purpose: the project must not grow new npm packages just
 * to read a file format. The parser covers everything the legendary solo
 * library needs — tempo map, time signature, key signature, note on/off pairs
 * and track names.
 */

export interface MidiMetaEvent {
  tick: number;
  kind: 'meta';
  type: number;
  data: number[];
}

export interface MidiSysexEvent {
  tick: number;
  kind: 'sysex';
  data: number[];
}

export interface MidiChannelEvent {
  tick: number;
  kind: 'channel';
  /** Raw status byte, e.g. 0x90 for note on. */
  status: number;
  data: number[];
}

export type MidiEvent = MidiMetaEvent | MidiSysexEvent | MidiChannelEvent;

export interface MidiTrack {
  name: string;
  events: MidiEvent[];
}

export interface MidiFile {
  format: number;
  trackCount: number;
  /** Ticks per quarter note. */
  division: number;
  tracks: MidiTrack[];
}

const META = 0xff;
const SYSEX = 0xf0;
const SYSEX_END = 0xf7;

function readVarLen(bytes: Uint8Array, pos: number): [number, number] {
  let value = 0;
  let p = pos;
  for (;;) {
    const byte = bytes[p++];
    value = (value << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) break;
    if (p >= bytes.length) break;
  }
  return [value, p];
}

/** Parse a Standard MIDI File. Throws when the header is not `MThd`. */
export function parseMidiFile(bytes: Uint8Array): MidiFile {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 0;
  const readText = (length: number) => {
    let out = '';
    for (let i = 0; i < length; i++) out += String.fromCharCode(bytes[p++]);
    return out;
  };

  const header = readText(4);
  if (header !== 'MThd') throw new Error(`Not a MIDI file: header is "${header}"`);
  const headerLength = view.getUint32(p);
  p += 4;
  const format = view.getUint16(p);
  p += 2;
  const trackCount = view.getUint16(p);
  p += 2;
  const division = view.getUint16(p);
  p += 2;
  p += headerLength - 6;

  const tracks: MidiTrack[] = [];
  for (let t = 0; t < trackCount; t++) {
    const chunkId = readText(4);
    if (chunkId !== 'MTrk') throw new Error(`Expected MTrk chunk, got "${chunkId}"`);
    const chunkLength = view.getUint32(p);
    p += 4;
    const end = p + chunkLength;
    let tick = 0;
    let runningStatus = 0;
    let name = '';
    const events: MidiEvent[] = [];

    while (p < end) {
      const [delta, next] = readVarLen(bytes, p);
      p = next;
      tick += delta;
      let status = bytes[p];
      if (status & 0x80) {
        p++;
        if (status < 0xf0) runningStatus = status;
      } else {
        status = runningStatus;
      }

      if (status === META) {
        const type = bytes[p++];
        const [metaLength, afterLength] = readVarLen(bytes, p);
        p = afterLength;
        const data = Array.from(bytes.slice(p, p + metaLength));
        p += metaLength;
        if (type === 0x03) name = String.fromCharCode(...data);
        events.push({ tick, kind: 'meta', type, data });
      } else if (status === SYSEX || status === SYSEX_END) {
        const [sysexLength, afterLength] = readVarLen(bytes, p);
        p = afterLength;
        const data = Array.from(bytes.slice(p, p + sysexLength));
        p += sysexLength;
        events.push({ tick, kind: 'sysex', data });
      } else {
        const dataLength = status === 0xc0 || status === 0xd0 ? 1 : 2;
        const data = Array.from(bytes.slice(p, p + dataLength));
        p += dataLength;
        events.push({ tick, kind: 'channel', status, data });
      }
    }

    tracks.push({ name, events });
    p = end;
  }

  return { format, trackCount, division, tracks };
}

export interface TempoEvent {
  /** Tick where the tempo changes. */
  tick: number;
  /** Microseconds per quarter note. */
  microseconds: number;
}

export interface MidiTiming {
  division: number;
  tempoMap: TempoEvent[];
  /** Beats per minute of the first tempo event. */
  bpm: number;
  timeSignature: { beats: number; unit: number };
  keySignature?: { fifths: number; mode: 'major' | 'minor' };
}

/** Collect tempo, time signature and key signature from all tracks. */
export function readMidiTiming(file: MidiFile): MidiTiming {
  const tempoMap: TempoEvent[] = [];
  let timeSignature = { beats: 4, unit: 4 };
  let keySignature: MidiTiming['keySignature'];

  for (const track of file.tracks) {
    for (const event of track.events) {
      if (event.kind !== 'meta') continue;
      if (event.type === 0x51 && event.data.length >= 3) {
        const microseconds =
          (event.data[0] << 16) | (event.data[1] << 8) | event.data[2];
        tempoMap.push({ tick: event.tick, microseconds });
      } else if (event.type === 0x58 && event.data.length >= 2) {
        timeSignature = { beats: event.data[0], unit: 2 ** event.data[1] };
      } else if (event.type === 0x59 && event.data.length >= 2) {
        keySignature = {
          fifths: (event.data[0] << 24) >> 24,
          mode: event.data[1] === 1 ? 'minor' : 'major',
        };
      }
    }
  }

  tempoMap.sort((a, b) => a.tick - b.tick);
  const first = tempoMap[0]?.microseconds ?? 500000;
  return {
    division: file.division,
    tempoMap,
    bpm: Math.round((60000000 / first) * 100) / 100,
    timeSignature,
    keySignature,
  };
}

/**
 * Convert an absolute tick to beats.
 *
 * The division of a MIDI file already counts ticks per quarter note, so one
 * beat is a quarter note and the tempo plays no role here. The tempo only
 * decides how long a beat lasts in seconds.
 */
export function makeTickToBeats(timing: MidiTiming): (tick: number) => number {
  const division = timing.division > 0 ? timing.division : 480;
  return (tick: number) => tick / division;
}

export interface RawMidiNote {
  pitch: number;
  velocity: number;
  /** Onset in beats. */
  start: number;
  /** Duration in beats. */
  duration: number;
  /** Channel the note came from. */
  channel: number;
}

/**
 * Extract note on/off pairs as beats.
 *
 * Notes without a matching note off are closed at the end of the track, so no
 * information is silently dropped.
 */
export function extractMidiNotes(file: MidiFile, timing: MidiTiming): RawMidiNote[] {
  const toBeats = makeTickToBeats(timing);
  const notes: RawMidiNote[] = [];
  const pending = new Map<string, { tick: number; velocity: number; channel: number }>();

  for (const track of file.tracks) {
    let lastTick = 0;
    for (const event of track.events) {
      lastTick = event.tick;
      if (event.kind !== 'channel') continue;
      const type = event.status & 0xf0;
      if (type !== 0x90 && type !== 0x80) continue;
      const pitch = event.data[0] ?? 0;
      const velocity = event.data[1] ?? 0;
      const key = `${event.status & 0x0f}:${pitch}`;
      if (type === 0x90 && velocity > 0) {
        pending.set(key, { tick: event.tick, velocity, channel: event.status & 0x0f });
      } else {
        const open = pending.get(key);
        if (!open) continue;
        pending.delete(key);
        notes.push({
          pitch,
          velocity: open.velocity,
          start: toBeats(open.tick),
          duration: toBeats(event.tick) - toBeats(open.tick),
          channel: open.channel,
        });
      }
    }
    for (const [key, open] of pending) {
      pending.delete(key);
      notes.push({
        pitch: Number(key.split(':')[1]),
        velocity: open.velocity,
        start: toBeats(open.tick),
        duration: toBeats(lastTick) - toBeats(open.tick),
        channel: open.channel,
      });
    }
  }

  notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return notes;
}
