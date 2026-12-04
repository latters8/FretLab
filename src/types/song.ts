export interface ChordEvent {
  chord: string;          // Например: "Am7", "D9", "Gmaj7"
  duration_beats: number; // Длительность в долях (обычно 4 доли = 1 такт)
}

export interface SongSection {
  name: string;           // "Intro", "Verse", "Chorus"
  bars: number;           // Количество тактов в секции
  chords: ChordEvent[];   // Массив аккордов в этой секции
}

export interface SongBlueprint {
  title: string;
  genre: string;
  bpm: number;
  key: string;            // Тональность (например, "C minor")
  time_signature: string; // Обычно "4/4"
  structure: SongSection[];
}

export type FretLabGenre =
  | 'Rock'
  | 'Hard Rock'
  | 'Metal'
  | 'Thrash Metal'
  | 'Groove Metal'
  | 'Blues'
  | 'Blues Rock'
  | 'Funk'
  | 'Classical'
  | 'Jazz'
  | 'Country'
  | 'Punk Rock'
  | 'Neo Soul';

export type TrackId = 'chords' | 'melody' | 'bass' | 'drums';

export interface MusicBeatEvent {
  track: TrackId;
  beatStart: number;
  durationBeats: number;
  velocity: number;
  timingOffsetBeats?: number;
  locked?: boolean;
}

export interface ChordBeatEvent extends MusicBeatEvent {
  track: 'chords';
  chord: string;
  notes: string[];
  inversion?: number;
}

export type GuitarTechnique =
  | { type: 'bend'; amount: number; direction: 'up' | 'down' }
  | { type: 'vibrato'; depth: number; rate: number }
  | { type: 'hammer-on' }
  | { type: 'pull-off' }
  | { type: 'slide'; fromMidi: number; toMidi: number }
  | { type: 'harmonic'; kind: 'natural' | 'artificial'; fret?: number; semitoneOffset?: number }
  | { type: 'palm-mute' }
  | { type: 'legato' };

export interface MelodyBeatEvent extends MusicBeatEvent {
  track: 'melody';
  pitch: string;
  string: number;
  fret: number | null;
  isRest: boolean;
  articulation?: 'none' | 'slide' | 'hammer' | 'pull' | 'bend' | 'vibrato' | 'harmonic' | 'palm-mute';
  techniques?: GuitarTechnique[];
  accent?: boolean;
  duration?: string;
  /** Позиция левой руки (лад) — заполняется фингеринг-солвером. */
  position?: number;
}

export interface BassBeatEvent extends MusicBeatEvent {
  track: 'bass';
  pitch: string;
  technique?: 'root' | 'fifth' | 'passing' | 'syncopated' | 'pedal' | 'walking';
}

export type DrumHit = 'kick' | 'snare' | 'hihat' | 'crash' | 'ride' | 'tom';

export interface DrumBeatEvent extends MusicBeatEvent {
  track: 'drums';
  hit: DrumHit;
  ghost?: boolean;
}

export interface ArrangementSection {
  name: 'Intro' | 'Verse' | 'Pre-Chorus' | 'Chorus' | 'Bridge' | 'Solo' | 'Outro';
  startBar: number;
  bars: number;
  locked?: boolean;
}

export interface FretLabArrangement {
  title: string;
  genre: FretLabGenre;
  key: string;
  mode: string;
  bpm: number;
  timeSignature: { beats: number; noteValue: number };
  bars: number;
  seed: number;
  sections: ArrangementSection[];
  chords: ChordBeatEvent[];
  melody: MelodyBeatEvent[];
  bass: BassBeatEvent[];
  drums: DrumBeatEvent[];
}