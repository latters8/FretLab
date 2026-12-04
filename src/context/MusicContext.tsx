// src/context/MusicContext.tsx

import { createContext, useState, useContext, useRef, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import { MODE_INTERVALS, type Mode } from '../music/tonic';
import { buildDiatonicChords, type DiatonicChord } from '../music/diatonic';

// Тип лада, список ладов и их интервалы живут в src/music/tonic.ts — это
// единый источник правды для квинтового круга, генераторов и тоники.
// Реэкспортируем, чтобы старые импорты из контекста продолжали работать.
export type { Mode } from '../music/tonic';
export { MUSIC_MODES, isMusicMode } from '../music/tonic';

// Диатоника считается в src/music/diatonic.ts — тем же правилом, что и
// аккорды фраз, поэтому главная и соло-генератор берут одну и ту же таблицу.
export type { DiatonicChord } from '../music/diatonic';

// ============================================
// 🎵 ТИПЫ
// ============================================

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

// ============================================
// 🎼 MUSIC THEORY CONTEXT
// ============================================

interface MusicTheoryContextType {
  keyNote: string;
  mode: Mode;
  timeSignature: TimeSignature;
  currentTrack: TrackInfo;
  setKeyNote: (key: string) => void;
  setMode: (mode: Mode) => void;
  setTimeSignature: (sig: TimeSignature) => void;
  setCurrentTrack: (track: TrackInfo) => void;
  getScaleNotes: () => string[];
  getDiatonicChords: () => DiatonicChord[];
}

const MusicTheoryContext = createContext<MusicTheoryContextType | undefined>(undefined);

export const MusicTheoryProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [keyNote, setKeyNote] = useState<string>('E');
  const [mode, setMode] = useState<Mode>('minor');
  const [timeSignature, setTimeSignature] = useState<TimeSignature>({ beats: 4, noteValue: 4 });
  const [currentTrack, setCurrentTrack] = useState<TrackInfo>({
    platform: 'youtube',
    id: 'HdsP-KYQZDQ',
    title: 'Liquid Groove Fusion Backing Track - Em'
  });

  const getScaleNotes = useCallback(() => {
    const rootIndex = ALL_NOTES.indexOf(keyNote);
    if (rootIndex === -1) return [];
    const modeIntervals = MODE_INTERVALS[mode] || MODE_INTERVALS.major;
    return modeIntervals.map(interval => ALL_NOTES[(rootIndex + interval) % 12]);
  }, [keyNote, mode]);

  const getDiatonicChords = useCallback((): DiatonicChord[] =>
    buildDiatonicChords(getScaleNotes()), [getScaleNotes]);

  return (
    <MusicTheoryContext.Provider value={{
      keyNote, mode, timeSignature, currentTrack,
      setKeyNote, setMode, setTimeSignature, setCurrentTrack,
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