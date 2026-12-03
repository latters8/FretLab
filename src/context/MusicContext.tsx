// src/context/MusicContext.tsx

import { createContext, useState, useContext, useRef, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import type { GuitarSoundMode } from '../types/song';

// ============================================
// 🎵 ТИПЫ
// ============================================

export type Mode = 'major' | 'minor' | 'harmonic_minor' | 'melodic_minor' | 'pentatonic' | 'blues' | 'aeolian' | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'locrian' | 'maj7_arp' | 'min7_arp' | 'dom7_arp' | 'dom9_arp' | 'altered';

export const MUSIC_MODES: readonly { value: Mode; en: string; ru: string; group: 'scale' | 'arpeggio' }[] = [
  { value: 'major', en: 'Major', ru: 'Мажор', group: 'scale' },
  { value: 'minor', en: 'Minor', ru: 'Минор', group: 'scale' },
  { value: 'dorian', en: 'Dorian', ru: 'Дорийский', group: 'scale' },
  { value: 'phrygian', en: 'Phrygian', ru: 'Фригийский', group: 'scale' },
  { value: 'lydian', en: 'Lydian', ru: 'Лидийский', group: 'scale' },
  { value: 'mixolydian', en: 'Mixolydian', ru: 'Миксолидийский', group: 'scale' },
  { value: 'aeolian', en: 'Aeolian', ru: 'Эолийский', group: 'scale' },
  { value: 'locrian', en: 'Locrian', ru: 'Локрийский', group: 'scale' },
  { value: 'harmonic_minor', en: 'Harm. Minor', ru: 'Гарм. мин.', group: 'scale' },
  { value: 'melodic_minor', en: 'Mel. Minor', ru: 'Мел. мин.', group: 'scale' },
  { value: 'pentatonic', en: 'Pentatonic', ru: 'Пентатоника', group: 'scale' },
  { value: 'blues', en: 'Blues', ru: 'Блюз', group: 'scale' },
  { value: 'maj7_arp', en: 'Maj7 Arp.', ru: 'Бол. 7', group: 'arpeggio' },
  { value: 'min7_arp', en: 'Min7 Arp.', ru: 'Мин. 7', group: 'arpeggio' },
  { value: 'dom7_arp', en: 'Dom7 Arp.', ru: 'Дом. 7', group: 'arpeggio' },
  { value: 'dom9_arp', en: 'Dom9 Arp.', ru: 'Дом. 9', group: 'arpeggio' },
  { value: 'altered', en: 'Altered', ru: 'Альтеред', group: 'arpeggio' },
];

export const isMusicMode = (value: string): value is Mode =>
  MUSIC_MODES.some(option => option.value === value);

export interface DiatonicChord {
  baseRoman: string;
  triad: string;
  seventhRoman: string;
  seventhChord: string;
  ninthRoman: string;
  ninthChord: string;
  eleventhRoman: string;
  eleventhChord: string;
}

export type VideoPlatform = 'youtube' | 'rutube' | 'vk';

export interface TrackInfo {
  platform: VideoPlatform;
  id: string;
  title: string;
}

export interface TimeSignature {
  beats: number;
  noteValue: number;
}

const ALL_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const INTERVALS: Record<Mode, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  aeolian: [0, 2, 3, 5, 7, 8, 10],
  minor: [0, 2, 3, 5, 7, 8, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  harmonic_minor: [0, 2, 3, 5, 7, 8, 11],
  melodic_minor: [0, 2, 3, 5, 7, 9, 11],
  pentatonic: [0, 2, 4, 7, 9],
  blues: [0, 3, 5, 6, 7, 10],
  maj7_arp: [0, 4, 7, 11],
  min7_arp: [0, 3, 7, 10],
  dom7_arp: [0, 4, 7, 10],
  dom9_arp: [0, 4, 7, 10, 2],
  altered: [0, 1, 3, 4, 8, 10]
};

// ============================================
// 🎼 MUSIC THEORY CONTEXT
// ============================================

interface MusicTheoryContextType {
  keyNote: string;
  mode: Mode;
  timeSignature: TimeSignature;
  currentTrack: TrackInfo;
  guitarSoundMode: GuitarSoundMode;
  setKeyNote: (key: string) => void;
  setMode: (mode: Mode) => void;
  setGuitarSoundMode: (soundMode: GuitarSoundMode) => void;
  setTimeSignature: (sig: TimeSignature) => void;
  setCurrentTrack: (track: TrackInfo) => void;
  getScaleNotes: () => string[];
  getDiatonicChords: () => DiatonicChord[];
}

const MusicTheoryContext = createContext<MusicTheoryContextType | undefined>(undefined);

export const MusicTheoryProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [keyNote, setKeyNote] = useState<string>('E');
  const [mode, setMode] = useState<Mode>('minor');
  const [guitarSoundMode, setGuitarSoundMode] = useState<GuitarSoundMode>(() =>
    localStorage.getItem('fretlab_guitar_sound_mode') === 'synth' ? 'synth' : 'samples',
  );
  const [timeSignature, setTimeSignature] = useState<TimeSignature>({ beats: 4, noteValue: 4 });
  const [currentTrack, setCurrentTrack] = useState<TrackInfo>({
    platform: 'youtube',
    id: 'HdsP-KYQZDQ',
    title: 'Liquid Groove Fusion Backing Track - Em'
  });

  const getScaleNotes = useCallback(() => {
    const rootIndex = ALL_NOTES.indexOf(keyNote);
    if (rootIndex === -1) return [];
    const modeIntervals = INTERVALS[mode] || INTERVALS.major;
    return modeIntervals.map(interval => ALL_NOTES[(rootIndex + interval) % 12]);
  }, [keyNote, mode]);

  useEffect(() => {
    localStorage.setItem('fretlab_guitar_sound_mode', guitarSoundMode);
  }, [guitarSoundMode]);

  const getDiatonicChords = useCallback((): DiatonicChord[] => {
    const scale = getScaleNotes();
    if (scale.length < 7) return [];

    const chords: DiatonicChord[] = [];
    const romanMaj = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
    const romanMin = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

    for (let i = 0; i < 7; i++) {
      const root = scale[i];
      const third = scale[(i + 2) % scale.length];
      const fifth = scale[(i + 4) % scale.length];
      const seventh = scale[(i + 6) % scale.length];
      const ninth = scale[(i + 1) % scale.length];
      const eleventh = scale[(i + 3) % scale.length];

      const rootIdx = ALL_NOTES.indexOf(root);
      const thirdIdx = ALL_NOTES.indexOf(third);
      const fifthIdx = ALL_NOTES.indexOf(fifth);
      const seventhIdx = ALL_NOTES.indexOf(seventh);
      const ninthIdx = ALL_NOTES.indexOf(ninth);
      const eleventhIdx = ALL_NOTES.indexOf(eleventh);

      const int3 = (thirdIdx - rootIdx + 12) % 12;
      const int5 = (fifthIdx - rootIdx + 12) % 12;
      const int7 = (seventhIdx - rootIdx + 12) % 12;
      const int9 = (ninthIdx - rootIdx + 12) % 12;
      const int11 = (eleventhIdx - rootIdx + 12) % 12;

      let triadQuality = '';
      let baseRoman = romanMaj[i];
      let isMinor = false;

      if (int3 === 4 && int5 === 7) { 
        triadQuality = ''; 
        baseRoman = romanMaj[i]; 
      } else if (int3 === 3 && int5 === 7) { 
        triadQuality = 'm'; 
        baseRoman = romanMin[i]; 
        isMinor = true; 
      } else if (int3 === 3 && int5 === 6) { 
        triadQuality = 'dim'; 
        baseRoman = romanMin[i] + '°'; 
      } else if (int3 === 4 && int5 === 8) { 
        triadQuality = 'aug'; 
        baseRoman = romanMaj[i] + '+'; 
      } else { 
        triadQuality = '5'; 
        baseRoman = romanMaj[i] + '5'; 
      }

      const triad = root + triadQuality;

      let seventhQuality = triadQuality;
      let seventhRoman = baseRoman;

      if (int3 === 4 && int5 === 7 && int7 === 11) { 
        seventhQuality = 'maj7'; 
        seventhRoman = romanMaj[i] + 'maj7'; 
      } else if (int3 === 4 && int5 === 7 && int7 === 10) { 
        seventhQuality = '7'; 
        seventhRoman = romanMaj[i] + '7'; 
      } else if (int3 === 3 && int5 === 7 && int7 === 10) { 
        seventhQuality = 'm7'; 
        seventhRoman = romanMin[i] + '7'; 
      } else if (int3 === 3 && int5 === 6 && int7 === 10) { 
        seventhQuality = 'm7b5'; 
        seventhRoman = romanMin[i] + '7b5'; 
      } else if (int3 === 3 && int5 === 6 && int7 === 9) { 
        seventhQuality = 'dim7'; 
        seventhRoman = romanMin[i] + '°7'; 
      } else { 
        seventhQuality = triadQuality + '(add7)'; 
        seventhRoman = baseRoman + '7'; 
      }

      const seventhChord = root + seventhQuality;

      let ninthQuality = seventhQuality;
      let ninthRoman = seventhRoman;

      if (seventhQuality === 'maj7') {
         if (int9 === 2) { ninthQuality = 'maj9'; ninthRoman = romanMaj[i] + 'maj9'; }
         else if (int9 === 1) { ninthQuality = 'maj7b9'; ninthRoman = romanMaj[i] + 'maj7b9'; }
         else { ninthQuality = 'maj7'; ninthRoman = romanMaj[i] + 'maj7'; }
      } else if (seventhQuality === '7') {
         if (int9 === 2) { ninthQuality = '9'; ninthRoman = romanMaj[i] + '9'; }
         else if (int9 === 1) { ninthQuality = '7b9'; ninthRoman = romanMaj[i] + '7b9'; }
         else if (int9 === 3) { ninthQuality = '7#9'; ninthRoman = romanMaj[i] + '7#9'; }
         else { ninthQuality = '7'; ninthRoman = romanMaj[i] + '7'; }
      } else if (seventhQuality === 'm7') {
         if (int9 === 2) { ninthQuality = 'm9'; ninthRoman = romanMin[i] + '9'; }
         else if (int9 === 1) { ninthQuality = 'm7b9'; ninthRoman = romanMin[i] + '7b9'; }
         else { ninthQuality = 'm7'; ninthRoman = romanMin[i] + '7'; }
      } else if (seventhQuality === 'm7b5') {
         if (int9 === 2) { ninthQuality = 'm9b5'; ninthRoman = romanMin[i] + '9b5'; }
         else if (int9 === 1) { ninthQuality = 'm7b5b9'; ninthRoman = romanMin[i] + '7b5b9'; }
         else { ninthQuality = 'm7b5'; ninthRoman = romanMin[i] + '7b5'; }
      }

      const ninthChord = root + ninthQuality;

      let eleventhQuality = ninthQuality;
      let eleventhRoman = ninthRoman;

      if (ninthQuality.includes('maj9') || ninthQuality.includes('maj7')) {
         if (int11 === 6) { eleventhQuality = 'maj9#11'; eleventhRoman = romanMaj[i] + 'maj9#11'; }
         else if (int11 === 5) { eleventhQuality = 'maj11'; eleventhRoman = romanMaj[i] + 'maj11'; }
      } else if (ninthQuality.includes('m9') || ninthQuality.includes('m7')) {
         eleventhQuality = 'm11'; eleventhRoman = romanMin[i] + '11';
      } else if (ninthQuality.includes('9') && !isMinor) {
         eleventhQuality = '11'; eleventhRoman = romanMaj[i] + '11';
      } else if (seventhQuality.includes('m7b5')) {
         eleventhQuality = 'm11b5'; eleventhRoman = romanMin[i] + '11b5';
      }

      const eleventhChord = root + eleventhQuality;

      chords.push({
         baseRoman, triad,
         seventhRoman, seventhChord,
         ninthRoman, ninthChord,
         eleventhRoman, eleventhChord
      });
    }
    return chords;
  }, [getScaleNotes]);

  return (
    <MusicTheoryContext.Provider value={{
      keyNote, mode, timeSignature, currentTrack, guitarSoundMode,
      setKeyNote, setMode, setGuitarSoundMode, setTimeSignature, setCurrentTrack,
      getScaleNotes, getDiatonicChords
    }}>
      {children}
    </MusicTheoryContext.Provider>
  );
};

export const useMusicTheory = () => {
  const context = useContext(MusicTheoryContext);
  if (context === undefined) throw new Error('useMusicTheory must be used within a MusicTheoryProvider');
  return context;
};

// ============================================
// 🎵 MUSIC PLAYBACK CONTEXT
// ============================================

interface MusicPlaybackContextType {
  bpm: number;
  isPlaying: boolean;
  activeStep: number;
  setBpm: (bpm: number) => void;
  togglePlay: () => void;
}

const MusicPlaybackContext = createContext<MusicPlaybackContextType | undefined>(undefined);

export const MusicPlaybackProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [bpm, setBpm] = useState<number>(120);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeStep, setActiveStep] = useState<number>(-1);

  const audioContext = useRef<AudioContext | null>(null);
  const nextNoteTime = useRef(0);
  const timerID = useRef<number>(0);
  const stepRef = useRef(0);

  const playClick = (time: number, isAccent: boolean) => {
    if (!audioContext.current) return;
    const osc = audioContext.current.createOscillator();
    const gain = audioContext.current.createGain();
    osc.frequency.value = isAccent ? 1200 : 800;
    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    osc.connect(gain);
    gain.connect(audioContext.current.destination);
    osc.start(time);
    osc.stop(time + 0.1);
  };

  const scheduler = useCallback(() => {
    if (!audioContext.current) return;
    while (nextNoteTime.current < audioContext.current.currentTime + 0.1) {
      const current = stepRef.current;
      const isAccent = current % 4 === 0; // default 4/4
      playClick(nextNoteTime.current, isAccent);
      setActiveStep(current);
      nextNoteTime.current += (60.0 / bpm) / 4;
      stepRef.current = (current + 1) % 32;
    }
    timerID.current = requestAnimationFrame(scheduler);
  }, [bpm]);

  useEffect(() => {
    if (isPlaying) {
      if (!audioContext.current) audioContext.current = new AudioContext();
      if (audioContext.current.state === 'suspended') audioContext.current.resume();
      nextNoteTime.current = audioContext.current.currentTime + 0.1;
      stepRef.current = 0;
      scheduler();
      
      window.dispatchEvent(new CustomEvent('metronome-toggle', { 
        detail: { isPlaying: true } 
      }));
    } else {
      cancelAnimationFrame(timerID.current);
      setActiveStep(-1);
      
      window.dispatchEvent(new CustomEvent('metronome-toggle', { 
        detail: { isPlaying: false } 
      }));
    }
    return () => cancelAnimationFrame(timerID.current);
  }, [isPlaying, scheduler]);

  const togglePlay = () => setIsPlaying(prev => !prev);

  return (
    <MusicPlaybackContext.Provider value={{
      bpm, isPlaying, activeStep,
      setBpm, togglePlay
    }}>
      {children}
    </MusicPlaybackContext.Provider>
  );
};

export const useMusicPlayback = () => {
  const context = useContext(MusicPlaybackContext);
  if (context === undefined) throw new Error('useMusicPlayback must be used within a MusicPlaybackProvider');
  return context;
};

// ============================================
// 🎵 ОБЩИЙ ПРОВАЙДЕР (для удобства)
// ============================================

export const MusicProvider: React.FC<{ children: ReactNode }> = ({ children }) => (
  <MusicTheoryProvider>
    <MusicPlaybackProvider>
      {children}
    </MusicPlaybackProvider>
  </MusicTheoryProvider>
);
// ============================================
// 🎵 ОБРАТНАЯ СОВМЕСТИМОСТЬ (useMusic)
// ============================================

export interface MusicContextType extends MusicTheoryContextType, MusicPlaybackContextType {}

export const useMusic = (): MusicContextType => {
  const theory = useMusicTheory();
  const playback = useMusicPlayback();
  
  return {
    ...theory,
    ...playback
  };
};