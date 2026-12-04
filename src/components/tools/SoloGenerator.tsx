// src/components/tools/SoloGenerator.tsx

import { useState, useEffect, useRef, useCallback } from 'react';
import type React from 'react';
import { useMusic } from '../../context/MusicContext';
import { generateSynchronizedSolo, getSuggestedNotesForChord, getPhraseSuggestions, predictNextNote, applyFingeringToLickNotes, type LickNote, type SyncSoloData, type SuggestionNote, type PhraseSuggestion } from '../../services/AIEngine';
import { generateTips, type Tip } from '../../utils/tipsGenerator';
import TablatureDisplay from '../fretboard/TablatureDisplay';
import AnimatedTipBlock from '../tips/AnimatedTipBlock';
import StudioMixer from './StudioMixer';
import PhraseSuggestionOverlay from './PhraseSuggestionOverlay';
import { Button } from '../ui/Button';
import { useTranslation } from '../../context/LocaleContext';
import * as Tone from 'tone';
import { audioManager, type GuitarSoundMode } from '../../services/AudioManager';
import {
  DrumPatterns,
  getRandomPattern,
  mutatePattern,
  type DrumPattern,
  PatternGenerator
} from '../../utils/drumPatterns';
import {
  downloadMidiFile,
  exportArrangementToMidi,
  type MidiTrackName,
} from '../../utils/browserMidi';
import type { DrumBeatEvent, FretLabArrangement, FretLabGenre } from '../../types/song';
import {
  generateProgressionIndices,
  getGenreNames,
  type MelodyRhythm,
} from '../../music/generators';
import { getStyleRule } from '../../music/styleRules';
import { getModeHarmony, getModeTonic, getTonicChordName } from '../../music/tonic';
import { generateArrangement, regenerateBar, regeneratePhrase } from '../../engines/ArrangementCoordinator';
import { parseChord } from '../../utils/chordMath';
import { isFretLabEasterEggSequence, notifyChordSelected, showSoloEasterEgg } from '../../utils/easterEggs';

const ALL_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function matchesEasterEggChordSequence(data: SyncSoloData): boolean {
  return isFretLabEasterEggSequence(data.chords.map(chord => chord.name));
}

function createVariationSeed(previousSeed?: number): number {
  const seed = Math.floor(Math.random() * MAX_VARIATION) + 1;
  return seed === previousSeed ? (seed % MAX_VARIATION) + 1 : seed;
}

/**
 * Предел номера вариации.
 *
 * Номер — это сид генератора, и мелодий на каждый сид приходится своя.
 * Предел в 999 был тесен: вариаций больше, чем мог вызвать игрок.
 */
const MAX_VARIATION = 999999;

function createArrangementDrumPattern(
  events: DrumBeatEvent[],
  beatsPerBar: number,
  genre: FretLabGenre,
): DrumPattern {
  const length = 16;
  const kick = Array<number>(length).fill(0);
  const snare = Array<number>(length).fill(0);
  const hihat = Array<number>(length).fill(0);
  const ride = Array<number>(length).fill(0);
  const crash = Array<number>(length).fill(0);
  const tom = Array<number>(length).fill(0);
  const lanes: Record<DrumBeatEvent['hit'], number[]> = { kick, snare, hihat, ride, crash, tom };

  events.forEach(event => {
    if (event.beatStart >= beatsPerBar) return;
    const step = Math.min(length - 1, Math.round((event.beatStart / beatsPerBar) * length));
    lanes[event.hit][step] = Math.max(lanes[event.hit][step], event.ghost ? 0.5 : 1);
  });

  return {
    kick,
    snare,
    hihat,
    ride,
    crash,
    tom,
    name: `${genre} generated`,
    description: `Seeded ${genre} arrangement groove`,
    complexity: 3,
    isRandom: true,
  };
}

function findActiveNoteIndex(data: SyncSoloData, beat: number): number {
  return data.notes.findIndex(note =>
    beat >= note.beatStart && beat < note.beatStart + note.beatDuration,
  );
}

const SoloGenerator: React.FC = () => {
  const { t } = useTranslation();
  const { keyNote, mode, bpm, timeSignature, getScaleNotes, getDiatonicChords, setKeyNote, setMode, setBpm, setTimeSignature } = useMusic();

  const [soloData, setSoloData] = useState<SyncSoloData | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const generationTimerRef = useRef<number | null>(null);
  const triggerEasterEgg = useCallback((data: SyncSoloData) => {
    if (!matchesEasterEggChordSequence(data)) return;
    showSoloEasterEgg();
  }, []);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoopOn, setIsLoopOn] = useState(false);
  const [isChordsOn] = useState(true);
  const [isSoloOn] = useState(true);
const [playbackProgress, setPlaybackProgress] = useState(0);
  
  // 🆕 ФАЗА 2: Interactive mode
  const [isInteractiveMode, setIsInteractiveMode] = useState<boolean>(false);
  const [suggestedNotes, setSuggestedNotes] = useState<SuggestionNote[]>([]);
  const [phraseSuggestions, setPhraseSuggestions] = useState<PhraseSuggestion[]>([]);
  const [tips, setTips] = useState<Tip[]>([]);
  const [diatonicChords, setDiatonicChords] = useState<any[]>([]);
  const [progression, setProgression] = useState<{ name: string; notes: string[] }[]>([]);
  const [editingBarIndex, setEditingBarIndex] = useState<number | null>(null);
  const [customChordRoot, setCustomChordRoot] = useState('C');
  const [customChordQuality, setCustomChordQuality] = useState('');

  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const currentPlayBarRef = useRef<number>(-1);
  const trackContainerRef = useRef<HTMLDivElement | null>(null);
  const [trackWidth, setTrackWidth] = useState<number>(1200);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // 📐 ResizeObserver для динамической ширины трека
  useEffect(() => {
    const el = trackContainerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(entries => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        if (w > 0) setTrackWidth(w);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const [isDrumOn] = useState(true);
  const [drumPatternName, setDrumPatternName] = useState<string>('ROCK');
  const [drumPattern, setDrumPattern] = useState<DrumPattern>(DrumPatterns.ROCK);
  const [drumVelocity] = useState<number>(0.8);
  const [drumPatternNames, setDrumPatternNames] = useState<string[]>(Object.keys(DrumPatterns));

  // 🎲 Состояния для рандома
  const [isRandomizing, setIsRandomizing] = useState(false);
  const [randomHistory, setRandomHistory] = useState<DrumPattern[]>([]);

  // 🎯 НОВЫЕ СОСТОЯНИЯ ДЛЯ SOLO ТРЕКА
  const [currentPlayBar, setCurrentPlayBar] = useState<number>(-1);
  const tabContainerRef = useRef<HTMLDivElement | null>(null);

  // 🎸 Состояния баса
  const [isBassOn] = useState(true);
  const [bassNotes, setBassNotes] = useState<{ note: string; time: number; duration: number }[]>([]);
  const [genre, setGenre] = useState<FretLabGenre>('Rock');
  const [variationSeed, setVariationSeed] = useState(createVariationSeed);
  /**
   * Номер вариации, введённый игроком.
   *
   * Пока он не введён, каждая генерация бросает новый случайный номер. Введённый
   * номер применяется один раз — следующей генерацией, по кнопке или по Enter.
   */
  const [requestedSeed, setRequestedSeed] = useState<number | null>(null);
  /** Дорожки, которые попадут в MIDI-файл. */
  const [exportTracks, setExportTracks] = useState<Record<MidiTrackName, boolean>>({
    melody: true,
    chords: true,
    bass: true,
    drums: true,
  });
  const [melodyRhythm, setMelodyRhythm] = useState<MelodyRhythm>('random');
  const [guitarSoundMode, setGuitarSoundMode] = useState<GuitarSoundMode>(() =>
    localStorage.getItem('fretlab_guitar_sound_mode') === 'synth' ? 'synth' : 'samples',
  );
  const [arrangement, setArrangement] = useState<FretLabArrangement | null>(null);
  /** Мягкое предупреждение: часть нот не поместилась на грифе и была пропущена. */
  const [fingeringWarning, setFingeringWarning] = useState<string | null>(null);

  useEffect(() => {
    localStorage.setItem('fretlab_guitar_sound_mode', guitarSoundMode);
  }, [guitarSoundMode]);

  const sequencePartRef = useRef<Tone.Part | null>(null);
  const playheadAnimRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const getChordNotesLocal = (chordName: string, key: string): string[] => {
    const parsed = parseChord(chordName);
    if (parsed) {
      return [...new Set(parsed.intervals.map(interval => ALL_NOTES[(parsed.root + interval) % 12]))];
    }

    let normalizedName = chordName;
    if (chordName.includes('mm')) {
      normalizedName = chordName.replace(/mm/g, 'm');
    }
    
    const rootMatch = normalizedName.match(/^[A-G][b#]?/);
    const root = rootMatch ? rootMatch[0] : key;
    const quality = normalizedName.substring(root.length);
    
    const map: Record<string, string> = { 'Db': 'C#', 'Eb': 'D#', 'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#' };
    const normalizedRoot = map[root] || root;
    const rootIdx = ALL_NOTES.indexOf(normalizedRoot);
    
    if (rootIdx === -1) {
      const idx = ALL_NOTES.indexOf(key);
      return [key, ALL_NOTES[(idx + 4) % 12], ALL_NOTES[(idx + 7) % 12]];
    }

    let intervals: number[] = [0, 4, 7];
    
    if (quality === '' || quality === 'M' || quality === 'maj' || quality === 'maj7' || quality === 'M7') {
      intervals = [0, 4, 7, 11];
    } else if (quality === 'm' || quality === 'min' || quality === 'm7' || quality === 'min7') {
      intervals = [0, 3, 7, 10];
    } else if (quality === '7' || quality === 'dom7') {
      intervals = [0, 4, 7, 10];
    } else if (quality === 'maj9') {
      intervals = [0, 4, 7, 11, 14];
    } else if (quality === 'm9') {
      intervals = [0, 3, 7, 10, 14];
    } else if (quality === '9') {
      intervals = [0, 4, 7, 10, 14];
    } else if (quality === 'm7b5' || quality === 'ø') {
      intervals = [0, 3, 6, 10];
    } else if (quality === 'dim' || quality === 'o') {
      intervals = [0, 3, 6];
    } else if (quality === 'dim7' || quality === 'o7') {
      intervals = [0, 3, 6, 9];
    } else if (quality === 'aug' || quality === '+') {
      intervals = [0, 4, 8];
    } else if (quality === '7#9') {
      intervals = [0, 4, 7, 10, 15];
    } else if (quality === '7b9') {
      intervals = [0, 4, 7, 10, 13];
    } else if (quality === 'sus4') {
      intervals = [0, 5, 7];
    } else if (quality === 'sus2') {
      intervals = [0, 2, 7];
    } else if (quality === '6') {
      intervals = [0, 4, 7, 9];
    } else if (quality === 'm6') {
      intervals = [0, 3, 7, 9];
    } else {
      intervals = [0, 4, 7];
    }

    return intervals.map(i => ALL_NOTES[(rootIdx + i) % 12]);
  };

  // ============================================
  // 📊 НОВАЯ ФУНКЦИЯ - ПОЛУЧЕНИЕ НОТ ДЛЯ ТАКТА
  // ============================================
  const getNotesForBar = (barIndex: number) => {
    if (!soloData || !soloData.notes) return [];
    const beatsPerBar = timeSignature?.beats || 4;
    const barStart = barIndex * beatsPerBar;
    const barEnd = (barIndex + 1) * beatsPerBar;
    return soloData.notes.filter((n: any) => 
      n.beatStart >= barStart && n.beatStart < barEnd
    );
  };

  // ============================================
  // ГЕНЕРАЦИЯ ПРОГРЕССИИ С ПОДДЕРЖКОЙ АРПЕДЖИО
  // ============================================
  const generateProgression = (seed = variationSeed) => {
    const chords = getDiatonicChords();

    // 🔥 Fallback: для arpeggio/altered/pentatonic/blues getDiatonicChords() может вернуть [] (scale.length < 7)
    const isShortScaleMode = [
      'maj7_arp', 'min7_arp', 'dom7_arp', 'dom9_arp',
      'altered', 'pentatonic', 'blues',
    ].includes(mode);

    const root = keyNote || 'C';

    // Рекомендуемая гармония лада — тот же набор, что показывает панель
    // «Диатоническая гармония» (для блюза: E7 → A7 → B7).
    const harmony = getModeHarmony(root, mode);
    const isArpeggioMode = ['maj7_arp', 'min7_arp', 'dom7_arp', 'dom9_arp'].includes(mode);
    const useHarmony = harmony.length > 0 && !isArpeggioMode;

    const harmonyChords = harmony.map(h => ({
      baseRoman: h.roman,
      triad: h.chord,
      seventhChord: h.chord,
      ninthChord: h.chord,
      eleventhChord: h.chord,
    }));

    setDiatonicChords(useHarmony ? harmonyChords : chords);

    const fallbackTriadRoots: string[] = (() => {
      const scaleNotes = getScaleNotes();
      const scaleRoot = scaleNotes.length > 0 ? scaleNotes : ['C','D','E','G','A'];
      // Гарантируем 4 аккорда для любого количества нот в гамме
      const result: string[] = [];
      const indices = [0, 1, 2, 3];
      for (const idx of indices) {
        const safeIdx = idx % scaleRoot.length;
        result.push(scaleRoot[safeIdx]);
      }
      return result;
    })();

    const effectiveChords = useHarmony
      ? harmonyChords
      : (chords.length > 0
        ? chords
        : (isShortScaleMode ? fallbackTriadRoots.map((r, i) => ({ baseRoman: String(i), triad: r + '', seventhChord: r + '', ninthChord: r + '', eleventhChord: r + '' })) : []));

    // 🔥 FIX: Даже если effectiveChords пустой — создаём фоллбэк на основе keyNote
    if (effectiveChords.length === 0) {
      const rootNote = keyNote || 'C';
      const rootIdx = ALL_NOTES.indexOf(rootNote);
      const triadNotes = rootIdx !== -1 
        ? [ALL_NOTES[rootIdx], ALL_NOTES[(rootIdx + 4) % 12], ALL_NOTES[(rootIdx + 7) % 12]]
        : [rootNote];
      
      const fallback = [
        { name: rootNote, notes: triadNotes },
        { name: rootNote, notes: triadNotes },
        { name: rootNote, notes: triadNotes },
        { name: rootNote, notes: triadNotes },
      ];
      setProgression(fallback);
      stopPlayback();
      executeGeneration(fallback, seed);
      return;
    }

    if (effectiveChords.length > 0) {
      
      // Тип аккорда тоники и его суффикс берём из общего источника
      // (src/music/tonic.ts) — так квинтовый круг, диатоника и генератор
      // показывают одну и ту же тонику.
      const tonic = getModeTonic(mode);
      const chordSuffix = tonic.chordSuffix;
      const useChordType = tonic.chordType;
      
      const getChordName = (chord: any, index: number): string => {
        // Для ладов с явной гармонией (блюз, пентатоника, altered) название
        // аккорда уже готово — берём его как есть.
        if (useHarmony) return chord?.triad || root;

        const rootNote = chord?.triad?.replace(/[^A-G#b]/g, '') || root;
        
        if (useChordType === 'altered') {
          if (index === 2) {
            return rootNote + '7#9';
          }
          return rootNote + '7';
        }
        
        if (useChordType === 'triad') {
          return chord?.triad || root;
        }
        
        if (useChordType === 'seventh' || useChordType === 'ninth') {
          return rootNote + chordSuffix;
        }
        
        return chord?.triad || root;
      };
      
      const chordIndexes = generateProgressionIndices(seed, effectiveChords.length, mode);
      
      const newProg = chordIndexes.map((idx, pos) => {
        const chord = effectiveChords[idx % effectiveChords.length];
        const name = getChordName(chord, pos);
        
        return {
          name: name,
          notes: getChordNotesLocal(name, root)
        };
      });
      
      setProgression(newProg);
      stopPlayback();
      executeGeneration(newProg, seed);
    }
  };

  useEffect(() => {
    // Тональность или лад поменялись — берём новый номер вариации. Показанный
    // номер должен совпадать с той музыкой, что звучит, поэтому генерируем
    // именно тем сидом, который показываем.
    const seed = createVariationSeed(variationSeed);
    setVariationSeed(seed);
    setRequestedSeed(null);
    generateProgression(seed);
  }, [keyNote, mode]);

  // ============================================
  // 🎲 ГЕНЕРАЦИЯ СЛУЧАЙНОГО ПАТТЕРНА
  // ============================================
  const generateRandomPattern = () => {
    setIsRandomizing(true);
    
    try {
      const styles: ('rock' | 'funk' | 'jazz' | 'electronic' | 'experimental')[] = 
        ['rock', 'funk', 'jazz', 'electronic', 'experimental'];
      const densities: ('sparse' | 'medium' | 'dense')[] = ['sparse', 'medium', 'dense'];
      
      const options = {
        length: Math.random() > 0.5 ? 16 : 8 as 8 | 16,
        density: densities[Math.floor(Math.random() * densities.length)],
        style: styles[Math.floor(Math.random() * styles.length)],
        swing: Math.random() * 0.3,
        complexity: Math.floor(Math.random() * 5) + 1 as 1 | 2 | 3 | 4 | 5
      };

      const newPattern = getRandomPattern(options);
      
      setRandomHistory(prev => [...prev, newPattern].slice(-10));
      
      const randomName = `RANDOM_${Date.now()}`;
      (DrumPatterns as any)[randomName] = newPattern;
      
      const newNames = Object.keys(DrumPatterns);
      setDrumPatternNames(newNames);
      
      setDrumPatternName(randomName);
      setDrumPattern(newPattern);
      
    } catch (error) {
      console.error('Error generating random pattern:', error);
    } finally {
      setIsRandomizing(false);
    }
  };

  // ============================================
  // 🔄 МУТАЦИЯ ТЕКУЩЕГО ПАТТЕРНА
  // ============================================
  const mutateCurrentPattern = () => {
    if (!drumPattern) return;
    
    try {
      const mutated = mutatePattern(drumPattern, 0.15);
      const randomName = `MUTATED_${Date.now()}`;
      (DrumPatterns as any)[randomName] = mutated;
      
      const newNames = Object.keys(DrumPatterns);
      setDrumPatternNames(newNames);
      
      setDrumPatternName(randomName);
      setDrumPattern(mutated);
      
      setRandomHistory(prev => [...prev, mutated].slice(-10));
      
    } catch (error) {
      console.error('Error mutating pattern:', error);
    }
  };

  // ============================================
  // 🎲 ГЕНЕРАЦИЯ НЕСКОЛЬКИХ ПАТТЕРНОВ
  // ============================================
  const generateMultiplePatterns = (count: number = 5) => {
    setIsRandomizing(true);
    
    try {
      const patterns: DrumPattern[] = PatternGenerator.generateMultiple(count);
      
      setRandomHistory(prev => [...prev, ...patterns].slice(-20));
      
      patterns.forEach((pattern, index) => {
        const name = `RANDOM_${Date.now()}_${index}`;
        (DrumPatterns as any)[name] = pattern;
      });
      
      const newNames = Object.keys(DrumPatterns);
      setDrumPatternNames(newNames);
      
      const selected = patterns[Math.floor(Math.random() * patterns.length)];
      const selectedName = Object.keys(DrumPatterns).find(
        name => DrumPatterns[name] === selected
      );
      
      if (selectedName) {
        setDrumPatternName(selectedName);
        setDrumPattern(selected);
      }
      
    } catch (error) {
      console.error('Error generating multiple patterns:', error);
    } finally {
      setIsRandomizing(false);
    }
  };

  // ============================================
  // ↩️ ВОССТАНОВЛЕНИЕ ИЗ ИСТОРИИ
  // ============================================
  const restoreFromHistory = (index: number) => {
    if (index >= randomHistory.length) return;
    const pattern = randomHistory[index];
    const name = `HISTORY_${Date.now()}`;
    (DrumPatterns as any)[name] = pattern;
    
    const newNames = Object.keys(DrumPatterns);
    setDrumPatternNames(newNames);
    
    setDrumPatternName(name);
    setDrumPattern(pattern);
  };

  const handleLoopToggle = useCallback(() => {
    setIsLoopOn(prev => {
      const next = !prev;
      // 🐛 FIX: Apply loop to running Part in real-time
      if (sequencePartRef.current && isPlaying) {
        sequencePartRef.current.loop = next;
        // If turning loop OFF while playing, we need to restart to apply non-loop playback
        // If turning loop ON, just set the flag and let it loop
        if (!next && isPlaying) {
          // Restart playback without loop
          if (soloData) {
            stopPlayback();
            setTimeout(() => {
              setIsPlaying(true);
              playScore(soloData);
            }, 50);
          }
        }
      }
      return next;
    });
  }, [isPlaying, soloData]);

  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;
        e.preventDefault();
        
        if (isPlaying) {
          stopPlayback();
        } else {
          if (soloData) {
            await audioManager.init();
            triggerEasterEgg(soloData);
            setIsPlaying(true);
            playScore(soloData);
          }
        }
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [soloData, isChordsOn, isSoloOn, bpm, isLoopOn, isDrumOn, drumPattern, isPlaying, triggerEasterEgg]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setEditingBarIndex(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // ⚠️ FIX: без этого эффекта Tone.Transport и rAF-цикл drawPlayhead переживают
  // размонтирование компонента при переключении вкладки, если плейбек не был
  // остановлен вручную. Это создаёт "зомби"-процесс, который держит в замыкании
  // весь soloData и detached DOM-ноду tabContainerRef, и продолжает планировать
  // ноты в Tone.Transport бесконечно (особенно при isLoopOn).
  useEffect(() => {
    return () => {
      if (sequencePartRef.current) {
        sequencePartRef.current.stop();
        sequencePartRef.current.dispose();
        sequencePartRef.current = null;
      }
      Tone.Transport.stop();
      Tone.Transport.cancel(0);
      audioManager.stopAll();
      cancelAnimationFrame(playheadAnimRef.current);
      if (generationTimerRef.current !== null) {
        window.clearTimeout(generationTimerRef.current);
        generationTimerRef.current = null;
      }
    };
  }, []);

  const stopPlayback = () => {
    if (sequencePartRef.current) {
      sequencePartRef.current.stop();
      sequencePartRef.current.dispose();
      sequencePartRef.current = null;
    }

    Tone.Transport.stop();
    Tone.Transport.cancel(0);
    
    audioManager.stopAll();

    cancelAnimationFrame(playheadAnimRef.current);
    setIsPlaying(false);
    setPlaybackProgress(0);
    setCurrentPlayBar(-1);
  };

  /**
   * Пересчитывает аппликатуру нот фингеринг-солвером.
   *
   * Если больше 10% нот не поместилось на грифе — показываем мягкое
   * предупреждение. Сами ноты при этом не теряются: солвер подбирает
   * играбельную аппликатуру для всех остальных.
   */
  const fingerNotes = <T extends LickNote>(notes: T[]): T[] => {
    const fingered = applyFingeringToLickNotes(notes);
    setFingeringWarning(
      fingered.length < notes.length * 0.9 ? t.soloGenerator.fingeringWarning : null,
    );
    return fingered;
  };

  const executeGeneration = (
    targetProgression: { name: string; notes: string[] }[],
    seed = variationSeed,
    genreOverride?: FretLabGenre,
    rhythmOverride?: MelodyRhythm,
  ) => {
    if (generationTimerRef.current !== null) {
      window.clearTimeout(generationTimerRef.current);
    }

    setIsGenerating(true);
    // Предыдущий результат намеренно оставляем на месте: если убрать
    // табулатуру, блок под ней схлопнется (микшер и подсказки тоже
    // исчезнут) — и страница «прыгнет» под курсором. Пока идёт генерация,
    // старый результат просто приглушён.
    setPlaybackProgress(0);
    setCurrentPlayBar(-1);

    // Let React paint the status before synchronous generation blocks the main thread.
    generationTimerRef.current = window.setTimeout(() => {
      generationTimerRef.current = null;
      try {
        const activeGenre = genreOverride ?? genre;
        const activeRhythm = rhythmOverride ?? melodyRhythm;
        const scale = getScaleNotes();
        const safeScale = scale && scale.length > 0 ? scale : ['C', 'D', 'E', 'G', 'A'];

        const chordsForGeneration = targetProgression.map(chord => {
          if (!chord.notes || chord.notes.length === 0) {
            const notes = getChordNotesLocal(chord.name, keyNote || 'C');
            return { ...chord, notes };
          }
          return chord;
        });

        // Keep the existing chord scheduling; the seeded melody is generated below.
        const newSolo = generateSynchronizedSolo(
          safeScale,
          keyNote || 'C',
          mode || 'major',
          timeSignature || { beats: 4, noteValue: 4 },
          chordsForGeneration,
          false,
          false,
          chordsForGeneration.length,
        );

        const style = getStyleRule(activeGenre);
        const effectiveBpm = Math.max(style.bpmRange.min, Math.min(style.bpmRange.max, bpm));
        if (effectiveBpm !== bpm) setBpm(effectiveBpm);

        const nextArrangement: FretLabArrangement = {
          title: `${keyNote} ${activeGenre} Arrangement`,
          genre: activeGenre,
          key: keyNote,
          mode,
          bpm: effectiveBpm,
          timeSignature: timeSignature || { beats: 4, noteValue: 4 },
          bars: newSolo.bars,
          seed,
          sections: [{ name: 'Verse', startBar: 0, bars: newSolo.bars }],
          chords: newSolo.chords.map(chord => ({
            track: 'chords',
            chord: chord.name,
            notes: chord.notes,
            beatStart: chord.beatStart,
            durationBeats: chord.durationBeats,
            velocity: 0.82,
          })),
          melody: [],
          bass: [],
          drums: [],
        };

        const coordinated = generateArrangement(nextArrangement, activeRhythm, safeScale);
        nextArrangement.bass = coordinated.bass;
        nextArrangement.drums = coordinated.drums;
        const generatedDrumPatternName = 'GENERATED_ARRANGEMENT';
        const generatedDrumPattern = createArrangementDrumPattern(
          nextArrangement.drums,
          nextArrangement.timeSignature.beats,
          activeGenre,
        );
        DrumPatterns[generatedDrumPatternName] = generatedDrumPattern;
        setDrumPatternNames(Object.keys(DrumPatterns));
        setDrumPatternName(generatedDrumPatternName);
        setDrumPattern(generatedDrumPattern);

        const melody = coordinated.melody;
        nextArrangement.melody = melody;
        newSolo.notes = fingerNotes(melody.map(note => ({
          string: note.string,
          fret: note.fret,
          isRest: note.isRest,
          beatStart: note.beatStart,
          beatDuration: note.durationBeats,
          duration: note.duration,
          pitch: note.pitch,
          position: note.position,
          accent: note.accent,
          velocity: note.velocity,
        })));
        setSoloData(newSolo);
        setArrangement(nextArrangement);
        setBassNotes(nextArrangement.bass.map(event => ({
          note: event.pitch,
          time: event.beatStart,
          duration: event.durationBeats,
        })));

        try {
          const chordNames = newSolo.chords.map(c => c.name);
          setTips(generateTips(newSolo as any, keyNote || 'C', mode || 'major', chordNames, bpm || 120));
        } catch (err) {}
      } finally {
        setIsGenerating(false);
      }
    }, 40);
  };

  const handleRegenerateBar = (barIndex: number) => {
    if (!arrangement || !soloData) return;

    stopPlayback();
    const seed = createVariationSeed(variationSeed);
    setVariationSeed(seed);

    const nextArrangement = regenerateBar(
      arrangement,
      barIndex,
      seed,
      melodyRhythm,
      getScaleNotes(),
    );

    const generatedDrumPatternName = `GENERATED_ARRANGEMENT_BAR_${barIndex}`;
    const generatedDrumPattern = createArrangementDrumPattern(
      nextArrangement.drums,
      nextArrangement.timeSignature.beats,
      genre,
    );
    DrumPatterns[generatedDrumPatternName] = generatedDrumPattern;
    setDrumPatternNames(Object.keys(DrumPatterns));
    setDrumPatternName(generatedDrumPatternName);
    setDrumPattern(generatedDrumPattern);

    setArrangement(nextArrangement);
    setBassNotes(nextArrangement.bass.map(event => ({
      note: event.pitch,
      time: event.beatStart,
      duration: event.durationBeats,
    })));
    setSoloData({
      ...soloData,
      notes: fingerNotes(nextArrangement.melody.map(note => ({
        string: note.string,
        fret: note.fret,
        isRest: note.isRest,
        beatStart: note.beatStart,
        beatDuration: note.durationBeats,
        duration: note.duration ?? '8n',
        pitch: note.pitch,
        position: note.position,
        accent: note.accent,
        velocity: note.velocity,
      }))),
    });
    setEditingBarIndex(null);
  };

  const handleRegeneratePhrase = (barIndex: number) => {
    if (!arrangement || !soloData) return;

    stopPlayback();
    const seed = createVariationSeed(variationSeed);
    setVariationSeed(seed);
    const style = getStyleRule(genre);
    const nextArrangement = regeneratePhrase(
      arrangement,
      barIndex,
      seed,
      melodyRhythm,
      getScaleNotes(),
      style.phraseLengthBars,
    );

    setArrangement(nextArrangement);
    setBassNotes(nextArrangement.bass.map(event => ({
      note: event.pitch,
      time: event.beatStart,
      duration: event.durationBeats,
    })));
    setSoloData({
      ...soloData,
      notes: fingerNotes(nextArrangement.melody.map(note => ({
        string: note.string,
        fret: note.fret,
        isRest: note.isRest,
        beatStart: note.beatStart,
        beatDuration: note.durationBeats,
        duration: note.duration ?? '8n',
        pitch: note.pitch,
        position: note.position,
        accent: note.accent,
        velocity: note.velocity,
      }))),
    });
    setEditingBarIndex(null);
  };

  const handleGenerateClick = () => {
    // Введённый номер вариации применяется один раз; дальше — снова случайный.
    const seed = requestedSeed ?? createVariationSeed(variationSeed);
    setVariationSeed(seed);
    setRequestedSeed(null);
    stopPlayback();
    generateProgression(seed);
  };

  const playScore = async (data: SyncSoloData) => {
    if (!data.notes || data.notes.length === 0) {
      console.warn('⚠️ Нет нот для воспроизведения!');
      return;
    }
    
    await audioManager.init();
    await Tone.start();
    
    Tone.Transport.bpm.value = bpm;
    
    const quarterDuration = 60 / bpm;
    const totalDurationSec = data.totalBeats * quarterDuration;
    // 🐛 FIX: Conversion factor from beats → seconds for Tone.js triggerAttackRelease
    // Tone.js interprets numeric duration as seconds, but our note durations are in beats
    const beatToSec = quarterDuration; // 1 beat = 60/bpm seconds
    
    const events: any[] = [];
    const beatsPerBar = timeSignature?.beats || 4;

    if (isChordsOn) {
      data.chords.forEach(chord => {
        // 🐛 FIX: time тоже в битах — конвертируем в секунды, иначе Tone.js
        // считает это число секундами напрямую (аккорд оказывается в 2 раза
        // "дальше", чем нужно, и не успевает прозвучать до конца трека)
        const time = chord.beatStart * beatToSec;
        const notes = (chord.notes && chord.notes.length > 0 ? chord.notes : [keyNote])
          .map(n => `${n.replace(/[0-9]/g, '')}3`);
        events.push({ 
          time, 
          type: 'chord', 
          notes, 
          // Convert beats → seconds: multiply by beatToSec
          duration: chord.durationBeats * 0.95 * beatToSec,
          barIndex: Math.floor(chord.beatStart / beatsPerBar)
        });
      });
    }

    if (isSoloOn) {
      const stringToFreq = [329.63, 246.94, 196.00, 146.83, 110.00, 82.41];

      data.notes.forEach(note => {
        if (note.isRest) return;
        if (note.fret === null) return;

        // 🐛 FIX: time тоже в битах — конвертируем в секунды (та же причина,
        // что и у аккордов: иначе ноты солиста разъезжаются с темпом)
        const time = note.beatStart * beatToSec;
        const freq = stringToFreq[note.string] * Math.pow(2, note.fret / 12);
        // 🐛 FIX: Convert beatDuration from beats → seconds
        const duration = note.beatDuration * beatToSec;
        const velocity = note.velocity ?? (note.accent ? 0.9 : 0.6);

        events.push({ 
          time, 
          type: 'solo_web_audio',
          freq,
          duration,
          velocity,
          soundMode: guitarSoundMode,
          barIndex: Math.floor(note.beatStart / beatsPerBar)
        });
      });
    }

    if (isBassOn && bassNotes.length > 0) {
      bassNotes.forEach(bn => {
        events.push({
          // 🐛 FIX: время баса тоже в битах — конвертируем в секунды
          time: bn.time * beatToSec,
          type: 'bass',
          note: bn.note,
          // 🐛 FIX: Convert bass note duration from beats → seconds
          duration: bn.duration * beatToSec,
          velocity: 0.8,
          barIndex: Math.floor(bn.time / beatsPerBar)
        });
      });
    }

    if (isDrumOn && drumPattern) {
      const pattern = drumPattern;
      const patternLength = pattern.kick.length;
      // 🐛 FIX: Tone.Part всегда трактует числовой time как СЕКУНДЫ, а не как
      // биты, независимо от темпа Transport — предыдущее "исправление" здесь
      // было ошибочным и как раз ломало барабаны на 3-м/4-м такте. Считаем
      // шаг в битах, а в events кладём уже переведённое в секунды значение.
      const beatsPerBar = timeSignature?.beats || 4;
      const beatsPerStep = beatsPerBar / patternLength;
      const totalSteps = Math.ceil(data.totalBeats / beatsPerStep);
      
      for (let i = 0; i < totalSteps; i++) {
        const stepBeat = i * beatsPerStep; // в битах
        const time = stepBeat * beatToSec; // переводим в секунды для Tone.Part
        const patternIndex = i % patternLength;
        const humanize = () => 0.85 + Math.random() * 0.3;
        const barIdx = Math.floor(stepBeat / beatsPerBar);
        
        if (pattern.kick[patternIndex]) {
          events.push({ time, type: 'drum', drum: 'kick', velocity: drumVelocity * 0.9 * humanize(), barIndex: barIdx });
        }
        if (pattern.snare[patternIndex]) {
          events.push({ time, type: 'drum', drum: 'snare', velocity: drumVelocity * 0.95 * humanize(), barIndex: barIdx });
        }
        if (pattern.hihat[patternIndex]) {
          events.push({ time, type: 'drum', drum: 'hihat', velocity: drumVelocity * 0.6 * humanize(), barIndex: barIdx });
        }
        if (pattern.ride && pattern.ride[patternIndex]) {
          events.push({ time, type: 'drum', drum: 'ride', velocity: drumVelocity * 0.7 * humanize(), barIndex: barIdx });
        }
        if (pattern.crash && pattern.crash[patternIndex]) {
          events.push({ time, type: 'drum', drum: 'crash', velocity: drumVelocity * 0.8 * humanize(), barIndex: barIdx });
        }
        if (pattern.tom && pattern.tom[patternIndex]) {
          events.push({ time, type: 'drum', drum: 'tom', velocity: drumVelocity * 0.75 * humanize(), barIndex: barIdx });
        }
      }
    }

    sequencePartRef.current = new Tone.Part((time, value) => {
      if (value.type === 'chord') {
        audioManager.playGuitarChord(value.notes, value.duration, time);
      } else if (value.type === 'solo_web_audio') {
        audioManager.playGuitarNoteAt(
          value.freq,
          value.duration,
          time + 0.05,
          value.velocity,
          value.soundMode,
        );
      } else if (value.type === 'drum') {
        audioManager.playDrumHit(value.drum, time, value.velocity);
      } else if (value.type === 'bass') {
        const noteName = value.note;
        try {
          audioManager.playBassNote(noteName, value.duration, time, value.velocity || 0.8);
        } catch (e) {
          // fallback
        }
      }
      
      if (value.barIndex !== undefined && value.barIndex !== currentPlayBarRef.current) {
        currentPlayBarRef.current = value.barIndex;
        setCurrentPlayBar(value.barIndex);
      }
    }, events).start(0);

    sequencePartRef.current.loop = isLoopOn;
    // 🐛 FIX: loopEnd — тоже Tone.Time, ждёт секунды, а не число битов
    sequencePartRef.current.loopEnd = totalDurationSec;

    Tone.Transport.start();
    startTimeRef.current = Tone.now();

    const drawPlayhead = () => {
      if (Tone.Transport.state !== 'started') return;
      
      const elapsed = Tone.now() - startTimeRef.current;
      let progress = elapsed / totalDurationSec;
      
      if (isLoopOn) {
        progress = progress % 1;
      } else if (progress >= 1) {
        stopPlayback();
        return;
      }

      if (tabContainerRef.current && isSoloOn) {
        const activeIndex = findActiveNoteIndex(data, progress * data.totalBeats);
        const activeNote = data.notes[activeIndex];
        if (activeNote && !activeNote.isRest) {
          const target = activeNote.string * 26;
          tabContainerRef.current.scrollTop = Math.max(0, target - 80);
        }
      }

      setPlaybackProgress(progress);
      playheadAnimRef.current = requestAnimationFrame(drawPlayhead);
    };

    playheadAnimRef.current = requestAnimationFrame(drawPlayhead);
  };

const togglePlayBtn = async (e: React.MouseEvent) => {
    (e.currentTarget as HTMLButtonElement).blur();
    if (!soloData) return;
    
    if (isPlaying) {
      stopPlayback();
    } else {
      await audioManager.init();
      triggerEasterEgg(soloData);
      setIsPlaying(true);
      playScore(soloData);
    }
  };

  /**
   * Скачивание аранжировки в MIDI.
   *
   * В файле выбранные дорожки идут отдельными треками — так его и понимает
   * DAW: можно открыть и разложить по дорожкам, а можно взять только бас.
   */
  const downloadArrangement = () => {
    if (!soloData) return;

    downloadMidiFile(
      exportArrangementToMidi(
        soloData as any,
        {
          bass: (arrangement?.bass ?? []).map(event => ({
            pitch: event.pitch,
            beatStart: event.beatStart,
            durationBeats: event.durationBeats,
            velocity: event.velocity,
          })),
          drums: (arrangement?.drums ?? []).map(event => ({
            hit: event.hit,
            beatStart: event.beatStart,
            velocity: event.velocity,
          })),
        },
        exportTracks,
        bpm,
      ),
      `fretlab-${genre.toLowerCase().replace(/\s+/g, '-')}-${variationSeed}`,
    );
  };

  const SVG_WIDTH = trackWidth;
  const SVG_HEIGHT = 520;
  const TRACK_MARGIN_X = 20;
const totalBars = progression.length || 4;
  const BAR_WIDTH = Math.max(80, (SVG_WIDTH - TRACK_MARGIN_X * 2) / Math.max(totalBars, 4));
  const BEAT_WIDTH = BAR_WIDTH / (timeSignature?.beats || 4);
  const CHORD_Y = 25;
  const SOLO_Y = 90;
  const TAB_Y = 160;

  const getNoteSpacing = () => {
    if (!soloData) return 85;
    const totalNotes = soloData.notes.filter(n => !n.isRest).length;
    const totalBeats = soloData.totalBeats;
    const idealNotes = totalBeats * 2;
    const baseSpacing = 85;
    const minSpacing = 30;
    const maxSpacing = 120;
    if (totalNotes === 0) return baseSpacing;
    const ratio = totalNotes / idealNotes;
    let spacing = baseSpacing / ratio;
    return Math.max(minSpacing, Math.min(maxSpacing, spacing));
  };

  const noteSpacing = getNoteSpacing();

  const getSuggestedChords = (currentChord: string): string[] => {
    const rootMatch = currentChord.match(/^[A-G][b#]?/);
    const root = rootMatch ? rootMatch[0] : keyNote;
    const suggestions: string[] = [];
    
    const types = ['', 'm', '7', 'maj7', '9', 'maj9', 'm7', 'm9', 'm7b5', 'dim', 'dim7', 'aug', 'sus2', 'sus4', '6', 'm6', '7b9', '7#9'];
    types.forEach(type => {
      const name = root + type;
      if (name !== currentChord) {
        suggestions.push(name);
      }
    });
    
    diatonicChords.forEach(chord => {
      const name = chord?.triad || '';
      if (name && name !== currentChord && !suggestions.includes(name)) {
        suggestions.push(name);
      }
    });
    
    return suggestions.slice(0, 8);
  };

  return (
    <div className="studio-workspace" style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '20px', padding: '12px 0' }}>
      
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px', width: '100%' }}>
        <div>
<h2 style={{ margin: '0 0 8px 0', fontSize: isMobile ? '20px' : '26px', fontWeight: 800, lineHeight: 1.2, color: 'var(--text-primary)' }}>{t.soloGenerator.studio}</h2>
          <div style={{ display: 'flex', gap: isMobile ? '6px' : '12px', fontSize: isMobile ? '10px' : '12px', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
            <span>{t.soloGenerator.key}: <strong style={{ color: 'var(--accent)' }}>{getTonicChordName(keyNote, mode)} ({mode.replace(/_/g, ' ')})</strong></span>
            <span>{t.soloGenerator.time}: <strong>{timeSignature.beats}/{timeSignature.noteValue}</strong></span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800 }}>
            GENRE
            <select
              className="fl-select"
              value={genre}
              onChange={event => {
                const nextGenre = event.target.value as FretLabGenre;
                setGenre(nextGenre);
                if (progression.length > 0) {
                  const seed = createVariationSeed(variationSeed);
                  setVariationSeed(seed);
                  stopPlayback();
                  setTimeout(() => executeGeneration(progression, seed, nextGenre), 20);
                }
              }}
              aria-label="Arrangement genre"
            >
              {getGenreNames().map(name =>
                <option key={name} value={name}>{name}</option>
              )}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800 }}>
            {t.soloGenerator.melodySound}
            <select
              className="fl-select"
              value={guitarSoundMode}
              onChange={event => setGuitarSoundMode(event.target.value as GuitarSoundMode)}
              aria-label={t.soloGenerator.melodySound}
              disabled={isPlaying}
            >
              <option value="samples">{t.soloGenerator.liveGuitarSamples}</option>
              <option value="synth">{t.soloGenerator.electroLeadSynth}</option>
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800 }}>
            {t.soloGenerator.melodyRhythm}
            <select
              className="fl-select"
              value={melodyRhythm}
              onChange={event => {
                const nextRhythm = event.target.value as MelodyRhythm;
                setMelodyRhythm(nextRhythm);
                if (progression.length > 0) {
                  const seed = createVariationSeed(variationSeed);
                  setVariationSeed(seed);
                  stopPlayback();
                  setTimeout(() => executeGeneration(progression, seed, undefined, nextRhythm), 20);
                }
              }}
              aria-label={t.soloGenerator.melodyRhythm}
            >
              <option value="random">{t.soloGenerator.rhythmRandom}</option>
              <option value="style">{t.soloGenerator.rhythmStyle}</option>
              <option value="eighths">{t.soloGenerator.rhythmEighths}</option>
              <option value="syncopated">{t.soloGenerator.rhythmSyncopated}</option>
              <option value="triplets">{t.soloGenerator.rhythmTriplets}</option>
              <option value="dotted">{t.soloGenerator.rhythmDotted}</option>
              <option value="long">{t.soloGenerator.rhythmLong}</option>
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800 }}>
            VARIATION
            <input
              className="fl-input"
              type="number"
              min="1"
              max={MAX_VARIATION}
              value={variationSeed}
              onChange={event => {
                const value = Math.max(1, Math.min(MAX_VARIATION, Number(event.target.value) || 1));
                setVariationSeed(value);
                setRequestedSeed(value);
              }}
              onKeyDown={event => {
                // Enter — применить введённый номер: сразу новая мелодия.
                if (event.key !== 'Enter') return;
                event.preventDefault();
                handleGenerateClick();
              }}
              aria-label="Arrangement variation seed"
              title={t.soloGenerator.variationHint}
              style={{ width: '104px', minWidth: '104px', borderRadius: '6px' }}
            />
          </label>
          <select value={keyNote} onChange={e => setKeyNote(e.target.value)} style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '6px 12px', borderRadius: '6px', fontWeight: 700 }}>
            {ALL_NOTES.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          <select value={mode} onChange={e => setMode(e.target.value as any)} style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', padding: '6px 12px', borderRadius: '6px', fontWeight: 700, textTransform: 'capitalize' }}>
            <option value="major">Major (Ionian)</option>
            <option value="minor">Minor (Aeolian)</option>
            <option value="harmonic_minor">Harmonic Minor</option>
            <option value="melodic_minor">Melodic Minor</option>
            <option value="pentatonic">Pentatonic</option>
            <option value="blues">Blues</option>
            <option value="dorian">Dorian</option>
            <option value="phrygian">Phrygian</option>
            <option value="lydian">Lydian</option>
            <option value="mixolydian">Mixolydian</option>
            <option value="locrian">Locrian</option>
            <option value="maj7_arp">Maj7 Arpeggio</option>
            <option value="min7_arp">Min7 Arpeggio</option>
            <option value="dom7_arp">Dom7 Arpeggio</option>
            <option value="dom9_arp">Dom9 Arpeggio</option>
            <option value="altered">Altered</option>
          </select>

<div style={{ display: 'flex', gap: '6px' }}>
            <Button
              variant={isPlaying ? 'danger' : 'primary'}
              size="md"
              onClick={togglePlayBtn}
              disabled={!soloData || isGenerating}
            >
              {isPlaying ? `⏹ ${t.soloGenerator.stop}` : `▶ ${t.soloGenerator.play}`}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              active={isLoopOn}
              onClick={handleLoopToggle}
            >
              🔁 {t.soloGenerator.loop}: {isLoopOn ? t.soloGenerator.loopOn : t.soloGenerator.loopOff}
            </Button>
          </div>

          <Button
            variant="primary"
            size="md"
            onClick={handleGenerateClick}
            disabled={isPlaying}
            loading={isGenerating}
            // Фиксированная ширина: смена подписи («СГЕНЕРИРОВАТЬ» →
            // «ГЕНЕРАЦИЯ») не должна сдвигать соседние кнопки.
            style={{ minWidth: '190px' }}
            aria-label={isGenerating ? t.soloGenerator.generateSolo : t.soloGenerator.generateSolo}
          >
            {isGenerating ? t.soloGenerator.rendering : t.soloGenerator.generate}
          </Button>
          {soloData && (
            <details style={{ position: 'relative' }}>
              <summary
                aria-label="Export arrangement MIDI tracks"
                style={{
                  minHeight: '40px',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '8px 12px',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 800,
                }}
              >
                Export MIDI
              </summary>
              <div style={{
                position: 'absolute',
                right: 0,
                top: '48px',
                width: '220px',
                zIndex: 'var(--z-dropdown)',
                display: 'grid',
                gap: '8px',
                padding: '10px',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                background: 'var(--bg-panel)',
                boxShadow: 'var(--shadow-lg)',
              }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  {t.soloGenerator.exportTracks}
                </div>
                {(['melody', 'chords', 'bass', 'drums'] as const).map(track => (
                  <label
                    key={track}
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-primary)', cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={exportTracks[track]}
                      onChange={event => setExportTracks(current => ({ ...current, [track]: event.target.checked }))}
                      style={{ accentColor: 'var(--accent)', cursor: 'pointer' }}
                    />
                    {t.soloGenerator[`track_${track}` as 'track_melody']}
                  </label>
                ))}
                <Button
                  variant="primary"
                  size="sm"
                  fullWidth
                  onClick={downloadArrangement}
                  disabled={!Object.values(exportTracks).some(Boolean)}
                >
                  {t.soloGenerator.exportDownload}
                </Button>
              </div>
            </details>
          )}
        </div>
      </div>

      {fingeringWarning && (
        <div
          role="status"
          style={{
            // Показываем всплывающим сообщением, а не строкой в потоке:
            // иначе появление и исчезновение предупреждения сдвигает
            // всю вёрстку под ним.
            position: 'fixed',
            right: '16px',
            bottom: '16px',
            zIndex: 'var(--z-toast)',
            maxWidth: '360px',
            padding: '10px 14px',
            borderRadius: '8px',
            border: '1px solid var(--accent)',
            background: 'var(--bg-secondary)',
            color: 'var(--text-primary)',
            fontSize: '13px',
            fontWeight: 600,
            lineHeight: 1.4,
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          {fingeringWarning}
        </div>
      )}

      <div style={{ 
        display: 'flex', 
        gap: '12px', 
        alignItems: 'center', 
        background: 'var(--bg-root)', 
        padding: '10px 16px', 
        borderRadius: '8px', 
        flexWrap: 'wrap', 
        width: '100%',
        border: '1px solid var(--border-color)'
      }}>
        
        <select 
          value={drumPatternName} 
          onChange={e => {
            const name = e.target.value;
            setDrumPatternName(name);
            setDrumPattern(DrumPatterns[name]);
          }}
          style={{ 
            background: 'var(--bg-primary)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)', 
            padding: '4px 12px', 
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 600,
            minWidth: '140px',
            maxWidth: '200px'
          }}
        >
          {drumPatternNames.map(name => {
            const pattern = DrumPatterns[name];
            if (!pattern) return null;
            const stars = pattern.complexity ? '★'.repeat(Math.min(pattern.complexity, 5)) : '';
            const isRandom = pattern.isRandom ? '🎲' : '';
            return (
              <option key={name} value={name}>
                {isRandom} {pattern.name} {stars ? `⭐${stars}` : ''}
              </option>
            );
          })}
        </select>

        <Button
          variant="secondary"
          size="sm"
          onClick={generateRandomPattern}
          loading={isRandomizing}
          title={t.soloGenerator.generateRandomPattern}
        >
          🎲 {t.soloGenerator.random}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={mutateCurrentPattern}
          disabled={!drumPattern || isRandomizing}
          title={t.soloGenerator.mutateCurrent}
        >
          🔄 {t.soloGenerator.mutate}
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => generateMultiplePatterns(5)}
          disabled={isRandomizing}
          title={t.soloGenerator.generateFivePick}
        >
          🎲 {t.soloGenerator.fiveX}
        </Button>

        {randomHistory.length > 0 && (
          <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
            <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 600 }}>↺</span>
            {randomHistory.slice(-5).map((_, index) => (
              <Button
                key={index}
                variant="ghost"
                size="sm"
                onClick={() => restoreFromHistory(randomHistory.length - 1 - index)}
                aria-label={`Restore pattern ${randomHistory.length - index}`}
                style={{ width: '40px', minWidth: '40px', padding: 0, borderRadius: '50%' }}
                title={`Restore pattern #${randomHistory.length - index}`}
              >
                {index + 1}
              </Button>
            ))}
          </div>
        )}

        <div style={{ fontSize: '10px', color: 'var(--text-muted)', maxWidth: '200px', textAlign: 'right' }}>
          {drumPattern.isRandom ? '🎲 Random' : drumPattern.description?.substring(0, 30) + (drumPattern.description?.length > 30 ? '...' : '')}
        </div>

<div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800 }}>{t.soloGenerator.tempo}</span>
          <input type="number" value={bpm} onChange={e => setBpm(Number(e.target.value))} style={{ width: '60px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '4px', color: 'var(--text-primary)', textAlign: 'center', fontWeight: 900 }} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 800 }}>{t.soloGenerator.takt}</span>
          <select
            value={timeSignature.beats}
            onChange={(e) => setTimeSignature({ ...timeSignature, beats: Number(e.target.value) })}
            style={{
              background: 'var(--bg-primary)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              padding: '6px 8px',
              borderRadius: '6px',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            {[2, 3, 4, 6].map(v => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
          <span style={{ color: 'var(--text-muted)', fontWeight: 900 }}>/</span>
          <select
            value={timeSignature.noteValue}
            onChange={(e) => setTimeSignature({ ...timeSignature, noteValue: Number(e.target.value) })}
            style={{
              background: 'var(--bg-primary)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              padding: '6px 8px',
              borderRadius: '6px',
              fontWeight: 800,
              cursor: 'pointer'
            }}
          >
            {[2, 4, 8].map(v => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
</div>
      </div>

<div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'stretch' }}>
        
        <div ref={trackContainerRef} style={{ flex: 1, background: 'var(--bg-panel)', borderRadius: '12px', border: '1px solid var(--border-color)', overflowX: 'auto', position: 'relative', minHeight: `${SVG_HEIGHT}px` }}>
          {soloData ? (
            <>
              <svg width={SVG_WIDTH} height={SVG_HEIGHT} style={{ display: 'block', minWidth: '100%' }}>
                
                {progression.map((chord, idx) => {
                  const x = TRACK_MARGIN_X + idx * BAR_WIDTH;
                  // 🎯 РЕАЛЬНОЕ ВРЕМЯ: вычисляем активный бар из playbackProgress (без привязки к событиям Part)
                  const activeBar = isPlaying && soloData
                    ? Math.min(
                        Math.floor((playbackProgress * soloData.totalBeats) / (timeSignature?.beats || 4)),
                        (soloData.bars || 4) - 1
                      )
                    : -1;
                  const isChordActive = activeBar === idx;
                  return (
                    <g key={`bg-${idx}`}>
                      <rect x={x} y={CHORD_Y} width={BAR_WIDTH} height="40" fill={isChordActive ? "rgba(0,255,157,0.18)" : idx % 2 === 0 ? "rgba(0,0,0,0.02)" : "rgba(0,0,0,0.05)"} />
                      
                      {isChordActive && (
                        <>
                          {/* Glow-фон для активного аккорда */}
                          <rect 
                            x={x - 4} y={CHORD_Y - 4} 
                            width={BAR_WIDTH + 8} height="48" 
                            fill="rgba(0,255,157,0.06)" 
                            rx="6"
                          />
                          {/* Треугольный индикатор сверху */}
                          <polygon 
                            points={`${x + BAR_WIDTH / 2 - 8},${CHORD_Y - 16} ${x + BAR_WIDTH / 2 + 8},${CHORD_Y - 16} ${x + BAR_WIDTH / 2},${CHORD_Y - 4}`}
                            fill="var(--accent)"
                            style={{ filter: 'drop-shadow(0 0 6px var(--accent))' }}
                          />
                        </>
                      )}

                      <rect 
                        x={x} y={CHORD_Y} 
                        width={BAR_WIDTH} height="40" 
                        fill="transparent" 
                        stroke={isChordActive ? "var(--accent)" : editingBarIndex === idx ? "var(--accent)" : "rgba(0,255,157,0.2)"} 
                        strokeWidth={isChordActive ? 2 : editingBarIndex === idx ? 2 : 0}
                        style={{ cursor: 'pointer' }}
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          setEditingBarIndex(editingBarIndex === idx ? null : idx);
                        }}
                      />
                      <text 
                        x={x + BAR_WIDTH / 2} y={CHORD_Y + 26} 
                        fill={isChordActive ? "var(--text-primary)" : "var(--accent)"}
                        fontSize="22" fontWeight="900" textAnchor="middle"
                        style={{ 
                          cursor: 'pointer', 
                          pointerEvents: 'none',
                          textShadow: isChordActive ? '0 0 20px var(--accent), 0 0 40px rgba(0,255,157,0.5)' : 'none'
                        }}
                      >
                        {chord.name} ▾
                      </text>

                      <line x1={x} y1={CHORD_Y} x2={x} y2={SVG_HEIGHT} stroke={isChordActive ? "rgba(0,255,157,0.4)" : "var(--border-color)"} strokeWidth={isChordActive ? 3 : 2} />
                      
                      {Array.from({ length: timeSignature?.beats || 4 }).map((__, beatIdx) => {
                        if (beatIdx === 0) return null;
                        const beatX = x + beatIdx * BEAT_WIDTH;
                        return <line key={`beat-${idx}-${beatIdx}`} x1={beatX} y1={CHORD_Y + 40} x2={beatX} y2={SVG_HEIGHT} stroke="var(--border-color)" opacity="0.45" strokeWidth="1" strokeDasharray="4 4" />;
                      })}
                    </g>
                  );
                })}
                
                <line x1={SVG_WIDTH - TRACK_MARGIN_X} y1={CHORD_Y} x2={SVG_WIDTH - TRACK_MARGIN_X} y2={SVG_HEIGHT} stroke="var(--border-color)" strokeWidth="2" />

                <rect x={TRACK_MARGIN_X} y={SOLO_Y - 10} width={SVG_WIDTH - TRACK_MARGIN_X * 2} height="65" fill="var(--bg-primary)" rx="4" />
                <text x={TRACK_MARGIN_X + 8} y={SOLO_Y + 22} fill="var(--text-muted)" fontSize="10" fontWeight="700" opacity="0.5">SOLO</text>

                {progression.map((_, barIdx) => {
                  const x = TRACK_MARGIN_X + barIdx * BAR_WIDTH;
                  const barNotes = getNotesForBar(barIdx);
                  const isActive = currentPlayBar === barIdx;
                  
                  return (
                    <g key={`solo-bar-${barIdx}`}>
                      <rect 
                        x={x + 4} y={SOLO_Y} 
                        width={BAR_WIDTH - 8} height="55" 
                        fill={isActive ? 'rgba(0,255,157,0.06)' : 'rgba(0,0,0,0.02)'}
                        rx="4"
                        stroke={isActive ? 'rgba(0,255,157,0.2)' : 'var(--border-color)'}
                        strokeWidth={1}
                      />
                      
                      {[0, 1, 2, 3, 4, 5].map(strIdx => {
                        const strY = SOLO_Y + 8 + strIdx * 8;
                        return (
                          <line
                            key={`str-${barIdx}-${strIdx}`}
                            x1={x + 8}
                            y1={strY}
                            x2={x + BAR_WIDTH - 8}
                            y2={strY}
                            stroke="var(--border-color)"
                            strokeWidth={0.5}
                          />
                        );
                      })}
                      
                      {['e', 'B', 'G', 'D', 'A', 'E'].map((note, strIdx) => {
                        const strY = SOLO_Y + 8 + strIdx * 8;
                        return (
                          <text
                            key={`tune-${barIdx}-${strIdx}`}
                            x={x + 10}
                            y={strY + 3}
                            fill="var(--text-muted)"
                            fontSize="6"
                            fontWeight="600"
                            fontFamily="monospace"
                          >
                            {note}
                          </text>
                        );
                      })}
                      
                      {barNotes.filter((n: any) => !n.isRest && n.fret !== null).slice(0, 12).map((note: any, noteIdx: number) => {
                        // 🐛 FIX: Position notes proportionally by beatStart within the bar
                        const beatsPerBar = timeSignature?.beats || 4;
                        const barInnerBeat = note.beatStart - barIdx * beatsPerBar;
                        const beatFraction = barInnerBeat / beatsPerBar;
                        const noteX = x + 18 + beatFraction * (BAR_WIDTH - 16);
                        const noteY = SOLO_Y + 8 + (note.string * 8) + 4;
                        const totalBeats = soloData?.totalBeats || 16;
                        const isNoteActive = isPlaying && isSoloOn && 
                          playbackProgress >= note.beatStart / totalBeats && 
                          playbackProgress < (note.beatStart + note.beatDuration) / totalBeats;
                        
                        const duration = note.beatDuration || 1;
                        let flagCount = 0;
                        if (duration === 0.5) flagCount = 1;
                        else if (duration === 0.25) flagCount = 2;
                        else if (duration === 0.125) flagCount = 3;
                        
                        const stemDirection = note.string <= 2 ? 'up' : 'down';
                        const stemLength = 30;
                        const stemX = noteX + (stemDirection === 'up' ? 7 : -7);
                        const stemEndY = noteY - stemLength;
                        
                        let stemColor = 'rgba(255,255,255,0.5)';
                        if (isNoteActive) stemColor = 'var(--accent)';
                        else if (duration <= 0.25) stemColor = '#ff6b6b';
                        else if (duration <= 0.5) stemColor = '#ffd93d';
                        else if (duration <= 1) stemColor = '#6bcb77';
                        else if (duration <= 2) stemColor = '#4d96ff';
                        else stemColor = '#9b59b6';
                        
                        return (
                          <g key={`note-${barIdx}-${noteIdx}`}>
                            {duration < 2 && (
                              <line
                                x1={stemX}
                                y1={noteY - 2}
                                x2={stemX}
                                y2={stemEndY}
                                stroke={stemColor}
                                strokeWidth={2}
                                strokeLinecap="round"
                              />
                            )}
                            
                            {flagCount === 1 && (
                              <path
                                d={`M ${stemX + 2} ${stemEndY} Q ${stemX + 12} ${stemEndY - 5} ${stemX + 10} ${stemEndY + 6}`}
                                fill="none"
                                stroke={stemColor}
                                strokeWidth={2}
                                strokeLinecap="round"
                              />
                            )}
                            {flagCount === 2 && (
                              <>
                                <path
                                  d={`M ${stemX + 2} ${stemEndY} Q ${stemX + 12} ${stemEndY - 5} ${stemX + 10} ${stemEndY + 6}`}
                                  fill="none"
                                  stroke={stemColor}
                                  strokeWidth={2}
                                  strokeLinecap="round"
                                />
                                <path
                                  d={`M ${stemX + 3} ${stemEndY + 10} Q ${stemX + 13} ${stemEndY + 5} ${stemX + 11} ${stemEndY + 16}`}
                                  fill="none"
                                  stroke={stemColor}
                                  strokeWidth={2}
                                  strokeLinecap="round"
                                />
                              </>
                            )}
                            
                            <text
                              x={noteX}
                              y={noteY + 4}
                              fill="var(--text-primary)"
                              fontSize={isNoteActive ? 14 : 12}
                              fontWeight={900}
                              fontFamily="monospace"
                              textAnchor="middle"
                              style={{
                                textShadow: isNoteActive 
                                  ? '0 0 20px var(--accent)' 
                                  : '0 0 8px rgba(0,0,0,0.9)',
                                pointerEvents: 'none',
                                userSelect: 'none'
                              }}
                            >
                              {note.fret}
                            </text>
                            
                            {isNoteActive && (
                              <circle
                                cx={noteX}
                                cy={noteY + 2}
                                r={18}
                                fill="var(--accent)"
                                opacity={0.08}
                                style={{ filter: 'drop-shadow(0 0 20px var(--accent))' }}
                              />
                            )}
                          </g>
                        );
                      })}
                      
                      {barNotes.filter((n: any) => !n.isRest && n.fret !== null).length === 0 && (
                        <text x={x + BAR_WIDTH / 2} y={SOLO_Y + 32} fill="var(--text-muted)" fontSize="10" opacity="0.3" textAnchor="middle">—</text>
                      )}
                    </g>
                  );
                })}

                <foreignObject x={TRACK_MARGIN_X} y={TAB_Y} width={SVG_WIDTH - TRACK_MARGIN_X * 2} height={300}>
                  <div 
                    ref={tabContainerRef}
                    style={{
                      width: '100%',
                      height: '100%',
                      overflowX: 'auto',
                      overflowY: 'auto',
                      scrollBehavior: 'smooth',
                      msOverflowStyle: 'none',
                      scrollbarWidth: 'thin',
                      scrollbarColor: 'var(--accent) var(--bg-secondary)',
                      // Пока идёт генерация, старая табулатура остаётся
                      // на месте, но приглушается — так видно, что
                      // обновление в процессе, и страница не прыгает.
                      opacity: isGenerating ? 0.5 : 1,
                      transition: 'opacity 0.2s ease',
                      pointerEvents: isGenerating ? 'none' : 'auto',
                    }}
                  >
                    <style>{`
                      div::-webkit-scrollbar {
                        height: 6px;
                      }
                      div::-webkit-scrollbar-track {
                        background: var(--bg-secondary);
                        border-radius: 3px;
                      }
                      div::-webkit-scrollbar-thumb {
                        background: var(--accent);
                        border-radius: 3px;
                      }
                      div::-webkit-scrollbar-thumb:hover {
                        background: var(--accent-hover);
                      }
                    `}</style>
                    <TablatureDisplay 
                      notes={soloData.notes} 
                      activeStep={isPlaying && isSoloOn ? findActiveNoteIndex(soloData, playbackProgress * soloData.totalBeats) : -1}
                      height={280} 
                      noteSpacing={noteSpacing}
                      compact={false}
                    />
                  </div>
                </foreignObject>

                {isPlaying && (
                  <line x1={TRACK_MARGIN_X + playbackProgress * (SVG_WIDTH - TRACK_MARGIN_X * 2)} y1={CHORD_Y} x2={TRACK_MARGIN_X + playbackProgress * (SVG_WIDTH - TRACK_MARGIN_X * 2)} y2={SVG_HEIGHT} stroke="var(--accent)" strokeWidth="3" style={{ filter: 'drop-shadow(0 0 8px var(--accent))' }} />
                )}
              </svg>

              {editingBarIndex !== null && (
                <div 
                  ref={menuRef}
                  style={{ 
                    position: 'absolute', 
                    top: `${CHORD_Y + 42}px`, 
                    left: `${Math.min(SVG_WIDTH - Math.max(BAR_WIDTH, 240) - TRACK_MARGIN_X, Math.max(TRACK_MARGIN_X, TRACK_MARGIN_X + editingBarIndex * BAR_WIDTH))}px`,
                    width: `${Math.max(BAR_WIDTH, 240)}px`,
                    background: 'var(--bg-panel)', 
                    border: '1px solid var(--accent)', 
                    borderRadius: '0 0 8px 8px', 
                    zIndex: 999, 
                    overflow: 'hidden', 
                    boxShadow: '0 12px 32px rgba(0,0,0,0.9)',
                    maxHeight: '260px', 
                    overflowY: 'auto'
                  }}
                >
                  <div style={{ 
                    padding: '8px 12px', 
                    background: 'var(--bg-secondary)', 
                    borderBottom: '1px solid var(--border-color)',
                    fontSize: '10px',
                    fontWeight: 800,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
}}>
                    🎸 {t.soloGenerator.chooseChord}
                  </div>

<Button
  variant="secondary"
  size="sm"
  fullWidth
  onClick={() => handleRegenerateBar(editingBarIndex)}
  style={{
    justifyContent: 'center',
    borderRadius: 0,
    borderBottom: '1px solid var(--color-surface-3)',
    padding: '10px 14px',
  }}
>
  🎲 Перегенерировать такт
</Button>
<Button
  variant="secondary"
  size="sm"
  fullWidth
  onClick={() => handleRegeneratePhrase(editingBarIndex)}
  style={{
    justifyContent: 'center',
    borderRadius: 0,
    borderBottom: '1px solid var(--color-surface-3)',
    padding: '10px 14px',
  }}
>
  🎭 Перегенерировать фразу
</Button>

                  <div style={{
                    padding: '8px',
                    borderBottom: '1px solid var(--border-color)',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '6px',
                  }}>
                    <select
                      value={customChordRoot}
                      onChange={event => setCustomChordRoot(event.target.value)}
                      aria-label="Chord root"
                      style={{ width: '100%', minHeight: '36px', background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: '6px' }}
                    >
                      {ALL_NOTES.map(note => <option key={note} value={note}>{note}</option>)}
                    </select>
                    <select
                      value={customChordQuality}
                      onChange={event => setCustomChordQuality(event.target.value)}
                      aria-label="Chord quality"
                      style={{ width: '100%', minHeight: '36px', background: 'var(--bg-primary)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', borderRadius: '6px' }}
                    >
                      <option value="">Major</option>
                      <option value="m">Minor</option>
                      <option value="7">Dominant 7</option>
                      <option value="maj7">Major 7</option>
                      <option value="9">Dominant 9</option>
                      <option value="maj9">Major 9</option>
                      <option value="m7">Minor 7</option>
                      <option value="m9">Minor 9</option>
                      <option value="m7b5">Half-diminished</option>
                      <option value="dim">Diminished</option>
                      <option value="dim7">Diminished 7</option>
                      <option value="aug">Augmented</option>
                      <option value="sus2">Sus2</option>
                      <option value="sus4">Sus4</option>
                      <option value="6">Major 6</option>
                      <option value="m6">Minor 6</option>
                      <option value="7b9">7 b9</option>
                      <option value="7#9">7 #9</option>
                    </select>
                    <Button
                      variant="primary"
                      size="sm"
                      fullWidth
                      style={{ gridColumn: '1 / -1', justifyContent: 'center' }}
                      onClick={() => {
                        const name = `${customChordRoot}${customChordQuality}`;
                        notifyChordSelected(name);
                        const nextProg = [...progression];
                        nextProg[editingBarIndex] = {
                          name,
                          notes: getChordNotesLocal(name, keyNote || 'C'),
                        };
                        setProgression(nextProg);
                        setEditingBarIndex(null);
                        setTimeout(() => executeGeneration(nextProg), 40);
                      }}
                    >
                      Применить {customChordRoot}{customChordQuality || ''}
                    </Button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', padding: '8px', borderBottom: '1px solid var(--border-color)' }}>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={progression.length >= 16}
                      onClick={() => {
                        const nextProg = [
                          ...progression,
                          { name: `${keyNote}`, notes: getChordNotesLocal(`${keyNote}`, keyNote || 'C') },
                        ];
                        setProgression(nextProg);
                        setEditingBarIndex(null);
                        setTimeout(() => executeGeneration(nextProg), 40);
                      }}
                    >
                      ＋ Такт
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={progression.length <= 2}
                      onClick={() => {
                        const nextProg = progression.filter((_, index) => index !== editingBarIndex);
                        setProgression(nextProg);
                        setEditingBarIndex(null);
                        setTimeout(() => executeGeneration(nextProg), 40);
                      }}
                    >
                      − Такт
                    </Button>
                  </div>
                  
                  {diatonicChords.map((opt, oIdx) => {
                    const name = opt.triad || keyNote;
                    const isActive = progression[editingBarIndex]?.name === name;
                    return (
                      <Button
                        key={`diatonic-${oIdx}`} 
                        variant="ghost"
                        size="sm"
                        fullWidth
                        active={isActive}
                        style={{
                          justifyContent: 'space-between',
                          borderRadius: 0,
                          borderBottom: '1px solid var(--color-surface-3)',
                          padding: '8px 14px',
                          fontWeight: isActive ? 900 : 600,
                        }}
                        onClick={() => {
                          notifyChordSelected(name);
                          const nextProg = [...progression];
                          nextProg[editingBarIndex] = { 
                            name: name, 
                            notes: getChordNotesLocal(name, keyNote || 'C') 
                          };
                          setProgression(nextProg);
                          setEditingBarIndex(null);
                          setTimeout(() => executeGeneration(nextProg), 40);
                        }}
                      >
                        <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                          <span>{opt.baseRoman}</span>
                          <span style={{ fontSize: '12px', color: isActive ? 'var(--text-on-accent)' : 'var(--text-muted)' }}>{name}</span>
                        </span>
                      </Button>
                    );
                  })}
                  
                  <div style={{ 
                    padding: '4px 12px', 
                    background: 'var(--bg-secondary)', 
                    borderTop: '1px solid var(--border-color)',
                    borderBottom: '1px solid var(--border-color)',
                    fontSize: '9px',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
}}>
                    ✨ {t.soloGenerator.suggested}
                  </div>
                  
                  {getSuggestedChords(progression[editingBarIndex]?.name || '').map((suggestion, sIdx) => {
                    const isActive = progression[editingBarIndex]?.name === suggestion;
                    return (
                      <Button
                        key={`suggested-${sIdx}`} 
                        variant="ghost"
                        size="sm"
                        fullWidth
                        active={isActive}
                        style={{
                          justifyContent: 'space-between',
                          borderRadius: 0,
                          borderBottom: '1px solid var(--color-surface-3)',
                          padding: '8px 14px',
                          fontWeight: isActive ? 900 : 600,
                        }}
                        onClick={() => {
                          notifyChordSelected(suggestion);
                          const nextProg = [...progression];
                          nextProg[editingBarIndex] = { 
                            name: suggestion, 
                            notes: getChordNotesLocal(suggestion, keyNote || 'C') 
                          };
                          setProgression(nextProg);
                          setEditingBarIndex(null);
                          setTimeout(() => executeGeneration(nextProg), 40);
                        }}
                      >
                        <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                          <span style={{ fontSize: '11px', color: isActive ? 'var(--text-on-accent)' : 'var(--text-muted)' }}>→</span>
                          <span>{suggestion}</span>
                        </span>
                      </Button>
                    );
                  })}
                  
                  <Button
                    variant="ghost"
                    size="sm"
                    fullWidth
                    onClick={() => setEditingBarIndex(null)}
                    style={{
                      justifyContent: 'center',
                      borderRadius: 0,
                      borderTop: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary)',
                      fontWeight: 600,
                    }}
                  >
                    ✕ {t.soloGenerator.close}
                  </Button>
                </div>
              )}
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '320px', color: 'var(--text-muted)', fontWeight: 800, fontSize: '13px' }}>
              {isGenerating ? null : `🎸 ${t.soloGenerator.emptyGrid}`}
            </div>
          )}
        </div>

        {/* Микшер — вертикально под треком, на всю ширину */}
        {soloData && (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <StudioMixer />
          </div>
        )}
      </div>

      {tips.length > 0 && (
        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '16px', width: '100%' }}>
<div style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px' }}>💡 {t.soloGenerator.tips}:</div>
          <AnimatedTipBlock tips={tips} />
        </div>
      )}

    </div>
  );
};

export default SoloGenerator;

