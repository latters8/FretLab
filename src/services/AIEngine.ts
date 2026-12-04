// src/services/AIEngine.ts
import type { FretLabArrangement, FretLabGenre } from '../types/song';
import {
  ENABLE_FINGERING_SOLVER,
  applyFingeringToNotes,
  detectLegatoFromPositions,
} from '../ai/fingering';
import { MELODY_FINGERING_OPTIONS } from '../config/fingering';
import { MODE_INTERVALS, getModeProgression, type Mode } from '../music/tonic';
import { getStyleForMode, getStyleRule } from '../music/styleRules';
import { generateMelodyEvents, MAX_VARIATION } from '../music/generators';
import type { ProgressionChord } from '../music/progression';

export type VideoPlatform = 'youtube' | 'rutube' | 'vk';

export interface AIActionPayload {
  key?: string;
  mode?: string;
  bpm?: number;
  query?: string;
  chord?: string;
  [key: string]: unknown;
}

export interface AIAction {
  type: string;
  payload?: AIActionPayload;
}

export interface TrackOption {
  id: string;
  title: string;
  icon?: string;
  action?: AIAction;
  key?: string;
  mode?: string;
  bpm?: number;
}

export interface AIResponse {
  text: string;
  action?: AIAction;
  options?: TrackOption[];
  platformOptions?: { platform: VideoPlatform; label: string; icon: string }[];
  searchQuery?: string;
}

export const processAIQuery = async (query: string): Promise<AIResponse> => {
  await new Promise(resolve => setTimeout(resolve, 600));

  const lowerQuery = query.toLowerCase();

  const playOverMatch = query.match(/(?:обыграть|обыгрывание|соло (?:под|на|в)|play over|scale for|arpeggio|арпеджио)\s+([A-G][b#]?(?:m|maj|dim|aug)?(?:2|4|5|6|7|9|11|13)?(?:alt)?)/i);
  if (playOverMatch) {
    const chordStr = playOverMatch[1];
    const keyMatch = chordStr.match(/[A-G][b#]?/i);
    let key = keyMatch ? keyMatch[0].toUpperCase() : 'C';
    let targetMode = 'major';
    const cLower = chordStr.toLowerCase();

    if (cLower.includes('alt')) targetMode = 'altered';
    else if (cLower.includes('maj7')) targetMode = 'maj7_arp';
    else if (cLower.includes('m7') || cLower.includes('min7')) targetMode = 'min7_arp';
    else if (cLower.includes('9')) targetMode = 'dom9_arp';
    else if (cLower.includes('7')) targetMode = 'dom7_arp';
    else if (cLower.includes('m')) targetMode = 'pentatonic';

    return {
      text: `🎸 Отличный выбор! Подсвечиваю аппликатуры для обыгрывания ${chordStr} на грифе.`,
      action: { type: 'SET_CONTEXT', payload: { key, mode: targetMode } }
    };
  }

  const isLookingForTrack = lowerQuery.includes('track') || lowerQuery.includes('jam') || 
                            lowerQuery.includes('find') || lowerQuery.includes('backing') ||
                            lowerQuery.includes('минус') || lowerQuery.includes('джем') ||
                            lowerQuery.includes('найди') || lowerQuery.includes('поищи') ||
                            lowerQuery.includes('подбери');
  
  if (isLookingForTrack) {
    const hasSpotify = lowerQuery.includes('spotify');
    const hasApple = lowerQuery.includes('apple') || lowerQuery.includes('apple music');
    const hasYoutube = lowerQuery.includes('youtube') || lowerQuery.includes('yt');
    const hasRutube = lowerQuery.includes('rutube');
    const hasVk = lowerQuery.includes('vk') || lowerQuery.includes('vkontakte');

    if (hasSpotify) return { text: "Открываю Spotify! 🎧", action: { type: 'SEARCH_SPOTIFY', payload: { query } } };
    if (hasApple) return { text: "Открываю Apple Music! 🎵", action: { type: 'SEARCH_APPLE', payload: { query } } };
    if (hasYoutube) return { text: "Открываю YouTube! 📺", action: { type: 'SEARCH_YOUTUBE', payload: { query } } };
    if (hasRutube) return { text: "Открываю RUTUBE! 📺", action: { type: 'SEARCH_RUTUBE', payload: { query } } };
    if (hasVk) return { text: "Открываю VK Видео! 📱", action: { type: 'SEARCH_VK', payload: { query } } };

    let searchQuery = query
      .replace(/backing|track|jam|минус|джем|найди|поищи|подбери|search|play|for|in|на|в|найди мне|подбери мне|пожалуйста/gi, '')
      .trim();
    
    if (!searchQuery || searchQuery.length < 2) {
      searchQuery = 'guitar backing track';
    } else {
      const lowerSearch = searchQuery.toLowerCase();
      const hasGuitar = lowerSearch.includes('guitar') || lowerSearch.includes('гитара');
      const hasBacking = lowerSearch.includes('backing') || lowerSearch.includes('минус') || lowerSearch.includes('джем');
      const hasIn = lowerSearch.includes('in') || lowerSearch.includes('в');
      
      if (searchQuery.match(/^[A-G][b#]?(?:m|maj|dim|aug|sus|7|9|11|13)?\d*$/i)) {
        searchQuery = `guitar backing track in ${searchQuery}`;
      }
      else if (!hasGuitar && !hasBacking && searchQuery.length < 30) {
        searchQuery = `guitar backing track ${searchQuery}`;
      }
      else if (!hasGuitar && (hasBacking || hasIn)) {
        searchQuery = `guitar ${searchQuery}`;
      }
      else if (hasBacking && !searchQuery.toLowerCase().includes('track')) {
        searchQuery = `${searchQuery} backing track`;
      }
    }

    return {
      text: `🎵 Где будем искать "${searchQuery}"? Выбери платформу:`,
      platformOptions: [
        { platform: 'youtube', label: 'YouTube', icon: '▶️' },
        { platform: 'rutube', label: 'RUTUBE', icon: '📺' },
        { platform: 'vk', label: 'VK Видео', icon: '📱' }
      ],
      searchQuery: searchQuery
    };
  }

  const chordMatch = query.match(/\b([A-G][b#]?(?:maj7|m7|m9|m11|maj9|7|9|11|13|m|dim|aug|sus4|sus2)?)\b/i);
  
  if (chordMatch && (lowerQuery.includes('chord') || lowerQuery.includes('show') || lowerQuery.includes('покажи') || lowerQuery.includes('аккорд'))) {
    const chordName = chordMatch[1];
    return {
      text: `📖 Нашел! Открываю подробный разбор аккорда ${chordName} в словаре.`,
      action: { type: 'OPEN_CHORD', payload: { chord: chordName } }
    };
  }

  const isTabIntent = lowerQuery.includes('соло') || lowerQuery.includes('таб') || 
                      lowerQuery.includes('tab') || lowerQuery.includes('lick') || 
                      lowerQuery.includes('фраза') || lowerQuery.includes('рифф') ||
                      lowerQuery.includes('riff') || lowerQuery.includes('generate');

  if (isTabIntent) {
    return { 
      text: "🎸 Открываю генератор соло-фраз! В какой тональности будем играть?", 
      action: { type: 'OPEN_TAB_GEN' } 
    };
  }

  const simpleChordMatch = query.match(/^[A-G][b#]?(?:m|maj|dim|aug|sus|7|9|11|13)?\d*$/i);
  
  if (simpleChordMatch && !lowerQuery.includes('chord') && !lowerQuery.includes('show') && 
      !lowerQuery.includes('покажи') && !lowerQuery.includes('аккорд') &&
      !lowerQuery.includes('обыграть') && !lowerQuery.includes('арпеджио') &&
      !lowerQuery.includes('минус') && !lowerQuery.includes('джем') &&
      !lowerQuery.includes('соло') && !lowerQuery.includes('таб') &&
      !lowerQuery.includes('найди') && !lowerQuery.includes('поищи')) {
    
    const chord = simpleChordMatch[0];
    const cleanKey = chord.replace(/[^A-G#b]/g, '');
    const isMinor = chord.includes('m');
    
    return {
      text: `🎸 Я нашел аккорд **${chord}**! Выбери действие:`,
      options: [
        { 
          id: 'show', 
          title: `📖 Показать аппликатуру ${chord}`, 
          action: { type: 'OPEN_CHORD', payload: { chord } }
        },
        { 
          id: 'backing', 
          title: `🎧 Найти минусовку ${chord}`, 
          action: { type: 'SEARCH_BACKING', payload: { query: `${chord} guitar backing track` } }
        },
        { 
          id: 'playover', 
          title: `🎯 Обыграть ${chord} (арпеджио)`, 
          action: { type: 'SET_CONTEXT', payload: { key: cleanKey, mode: isMinor ? 'pentatonic' : 'major' } }
        },
        { 
          id: 'lick', 
          title: `⚡ Сгенерировать фразу в ${chord}`, 
          action: { type: 'OPEN_TAB_GEN' } 
        }
      ]
    };
  }

  return {
    text: "🤖 Привет! Я TouchGrass AI — ваш музыкальный ассистент!\n\n" +
          "🎸 Что я умею:\n" +
          "• Находить минусовки: *«Найди блюз минус в Am»*\n" +
          "• Показывать аккорды: *«Покажи Cmaj7»*\n" +
          "• Подсвечивать лады: *«Как обыграть E7?»*\n" +
          "• Генерировать табы: *«Придумай фразу в Dorian»*"
  };
};

export interface LickNote {
  string: number;
  fret: number | null;
  duration?: string;
  isRest?: boolean;
  velocity?: number;
  accent?: boolean;
  durationFactor?: number;
  /** Имя ноты (например, 'C#') — источник истины о высоте для фингеринг-солвера. */
  pitch?: string;
  /** Позиция левой руки (лад), рассчитанная фингеринг-солвером. */
  position?: number;
}

export interface Lick {
  id: string;
  name: string;
  notes: LickNote[];
  tempo?: number;
  swing?: number;
  feel?: 'straight' | 'shuffle' | 'half_time';
}

const ALL_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const STANDARD_TUNING = ['E', 'B', 'G', 'D', 'A', 'E'];
const ENHARMONIC_MAP: Record<string, string> = { 'Db': 'C#', 'Eb': 'D#', 'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#' };

export const findFretForNote = (targetNote: string, targetStringIdx: number, minFret: number = 0, maxFret: number = 21): number => {
  const cleanNote = targetNote.replace(/[0-9]/g, '');
  const normalizedTarget = ENHARMONIC_MAP[cleanNote] || cleanNote;
  
  const openNote = STANDARD_TUNING[targetStringIdx];
  const targetIdx = ALL_NOTES.indexOf(normalizedTarget);
  if (targetIdx === -1) return 0;

  let baseDistance = (targetIdx - ALL_NOTES.indexOf(openNote) + 12) % 12;
  
  let bestFret = baseDistance;
  let bestDistance = Math.abs(baseDistance - 5);
  
  for (let octave = -1; octave <= 2; octave++) {
    const candidate = baseDistance + octave * 12;
    if (candidate >= minFret && candidate <= maxFret) {
      const dist = Math.abs(candidate - 5);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestFret = candidate;
      }
    }
  }
  return bestFret;
};

/**
 * Пересчитывает аппликатуру фразы так, чтобы её было физически удобно играть.
 *
 * Высота ноты берётся из поля `pitch`, а `string`/`fret` подбираются
 * солвером (Витерби). Если солвер выключен (ENABLE_FINGERING_SOLVER = false)
 * фраза остаётся в прежнем виде — это режим A/B-сравнения.
 *
 * Используются мелодические настройки солвера (`MELODY_FINGERING_OPTIONS`):
 * диапазон до 18-го лада и запрет открытых струн. Иначе повторный проход
 * (а он идёт по уже аппликатурированной мелодии) уводил бы ноты на
 * верхние лады и ломал позицию, рассчитанную генератором.
 */
export const applyFingeringToLickNotes = <T extends LickNote>(notes: T[]): T[] => {
  if (!ENABLE_FINGERING_SOLVER) return notes;
  return applyFingeringToNotes(
    notes,
    MELODY_FINGERING_OPTIONS,
    detectLegatoFromPositions,
  ).notes;
};

// ============================================================
// 🎸 ЛИК ДЛЯ ГЛАВНОЙ СТРАНИЦЫ («ГРИФ ГИТАРЫ»)
// ============================================================

/**
 * Случайный сид для новой фразы.
 *
 * Каждое нажатие «Заново» должно давать новую музыку, а не ту же самую:
 * сид идёт в ядро генерации, поэтому от него зависит и контур, и ритм.
 *
 * Диапазон — тот же, что у номера вариации в соло-генераторе: номер, который
 * виден в соло-генераторе, должен работать и на главной.
 */
export function createPhraseSeed(): number {
  return Math.floor(Math.random() * MAX_VARIATION) + 1;
}

/**
 * Фраза для главной страницы.
 *
 * Собирается **тем же ядром**, что и в соло-генераторе: база мелодических
 * фигур (`phraseLibrary`), теория (`melodyTheory`) и планировщик фраз
 * (`phrasePlanner`). Стиль выводится из лада: блюзовый лад играется
 * по-блюзовому, лидийский — по-джазовому.
 *
 * Так фраза на грифе и фраза в соло-генераторе звучат одинаково — это
 * один генератор, а не два похожих.
 *
 * Фраза короткая: по умолчанию **один такт** — это «идея» для разбора, а не
 * целое соло. Взять можно и больше — до четырёх тактов, это те же первые
 * такты мелодии, что и в соло-генераторе.
 * Сид по умолчанию случайный, поэтому «Заново» всегда даёт новую фразу.
 */
export const generateSmartLick = (
  scaleNotes: string[],
  keyNote: string,
  mode: string,
  bpm: number = 120,
  timeSignature: { beats: number; noteValue: number } = { beats: 4, noteValue: 4 },
  seed: number = createPhraseSeed(),
  bars: number = 1,
  chords?: ProgressionChord[],
): Lick => {
  const safeScale = (scaleNotes && scaleNotes.length > 0) ? scaleNotes : ['C', 'D', 'E', 'G', 'A'];
  const safeKey = keyNote || 'C';
  const genre = getStyleForMode(mode);
  const style = getStyleRule(genre);
  const beatsPerBar = Math.max(1, Math.min(8, timeSignature?.beats || 4));
  const barCount = Math.max(1, Math.min(4, Math.round(bars) || 1));

  // Аккорды — общий источник с соло-генератором: те же номера вариации дают
  // ту же гармонию, а значит и ту же мелодию в обоих местах.
  const progression = (chords && chords.length > 0)
    ? chords.slice(0, barCount)
    : getModeProgression(safeKey, mode, safeScale).slice(0, barCount);
  const arrangement: FretLabArrangement = {
    title: `${safeKey} ${mode} Lick`,
    genre,
    key: safeKey,
    mode,
    bpm,
    timeSignature: { beats: beatsPerBar, noteValue: timeSignature?.noteValue ?? 4 },
    bars: barCount,
    seed,
    sections: [{ name: 'Verse', startBar: 0, bars: barCount }],
    chords: progression.map((chord, index) => ({
      track: 'chords' as const,
      chord: chord.name,
      notes: chord.notes,
      beatStart: index * beatsPerBar,
      durationBeats: beatsPerBar,
      velocity: 0.8,
    })),
    melody: [],
    bass: [],
    drums: [],
  };

  // Фраза импровизируется: ноты выбираются на ходу в рамках стиля лада,
  // поэтому каждое «Заново» даёт новую музыку, а не новую раскладку
  // одного и того же рисунка.
  const melody = generateMelodyEvents(arrangement, safeScale, 'random');
  const notes: LickNote[] = melody.map(event => ({
    string: event.string,
    fret: event.fret,
    isRest: event.isRest,
    duration: event.duration,
    velocity: event.velocity,
    accent: event.accent,
    pitch: event.pitch,
    position: event.position,
  }));

  return {
    id: `lick-${safeKey}-${mode}-${seed}`,
    name: `${mode.replace(/_/g, ' ')} ${safeKey}`,
    notes,
    tempo: bpm,
    feel: style.feel === 'straight' ? 'straight' : 'shuffle',
  };
};

// ============================================================
// 🔥 ОРИГИНАЛЬНЫЙ ГЕНЕРАТОР СОЛО (4 такта)
// ============================================================

export interface SyncChord {
  name: string;
  notes: string[];
  beatStart: number;
  durationBeats: number;
}

export interface SyncNote extends LickNote {
  beatStart: number;
  beatDuration: number;
}

export interface SyncSoloData {
  bars: number;
  totalBeats: number;
  chords: SyncChord[];
  notes: SyncNote[];
}

// ============================================================
// 🎯 ФАЗА 2: ИНТЕРАКТИВНЫЙ РЕЖИМ — ПОДСКАЗКИ НОТ И ФРАЗ
// ============================================================

export interface SuggestionNote {
  note: string;
  fret: number;
  string: number;
  degree: number;
  isChordTone: boolean;
  isTension: boolean;
  isApproach: boolean;
  label: string;
}

/**
 * Возвращает рекомендуемые ноты для обыгрывания текущего аккорда
 */
export const getSuggestedNotesForChord = (
  chord: { name: string; notes: string[] },
  scaleNotes: string[],
  keyNote: string
): SuggestionNote[] => {
  const suggestions: SuggestionNote[] = [];
  const chordNotes = chord.notes || [];
  const chordRoot = chord.name.replace(/[^A-G#b]/g, '');

  // Аккордовые тоны (безопасные, якоря)
  chordNotes.forEach((note, idx) => {
    const degree = idx === 0 ? 1 : idx === 1 ? 3 : idx === 2 ? 5 : 7;
    const fret = findFretForNote(note, 2, 0, 21);
    suggestions.push({
      note,
      fret,
      string: 2,
      degree,
      isChordTone: true,
      isTension: false,
      isApproach: false,
      label: degree === 1 ? 'Tonic' : degree === 3 ? '3rd' : degree === 5 ? '5th' : '7th'
    });
  });

  // tension ноты (9, 11, 13) из гаммы
  const tensionIntervals = [1, 3, 5]; // 9th, 11th, 13th
  const rootIdx = ALL_NOTES.indexOf(chordRoot);
  tensionIntervals.forEach(interval => {
    const noteIdx = (rootIdx + interval) % 12;
    const note = ALL_NOTES[noteIdx];
    if (scaleNotes.includes(note) && !chordNotes.includes(note)) {
      const fret = findFretForNote(note, 2, 0, 21);
      suggestions.push({
        note,
        fret,
        string: 2,
        degree: interval + 1 + 7, // 9, 11, 13
        isChordTone: false,
        isTension: true,
        isApproach: false,
        label: `${interval + 1 + 7}th`
      });
    }
  });

  // Проходные ноты (chromatic approach)
  chordNotes.forEach(note => {
    const noteIdx = ALL_NOTES.indexOf(note);
    if (noteIdx > 0) {
      const approachNote = ALL_NOTES[(noteIdx - 1 + 12) % 12];
      if (!chordNotes.includes(approachNote)) {
        const fret = findFretForNote(approachNote, 2, 0, 21);
        suggestions.push({
          note: approachNote,
          fret,
          string: 2,
          degree: -1,
          isChordTone: false,
          isTension: false,
          isApproach: true,
          label: 'Approach'
        });
      }
    }
  });

  return suggestions;
};

export interface PhraseSuggestion {
  id: string;
  name: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  notes: LickNote[];
  chordTarget: string;
  style: string;
}

/**
 * Возвращает фразы для обыгрывания текущей гармонии
 */
export const getPhraseSuggestions = (
  chord: { name: string; notes: string[] },
  keyNote: string,
  mode: string,
  difficulty: 'beginner' | 'intermediate' | 'advanced' = 'intermediate'
): PhraseSuggestion[] => {
  const suggestions: PhraseSuggestion[] = [];
  const chordRoot = chord.name.replace(/[^A-G#b]/g, '');
  const chordNotes = chord.notes || []; // 🔥 FIX: защита от undefined notes
  const scale = getScaleForChordInternal(chordRoot, mode);
  
  // Простая фраза 1: арпеджио вверх
  // Лады считаются от лада корня, а не подбираются для каждой ноты отдельно:
  // иначе аккордовые тона «проваливаются» на октаву вниз (например, G3 вместо G4).
  const arpeggioRoot = ENHARMONIC_MAP[chordRoot] ?? chordRoot;
  const arpeggioRootIndex = ALL_NOTES.indexOf(arpeggioRoot);
  const arpeggioBaseFret = findFretForNote(arpeggioRoot, 2, 0, 21);
  const arpeggioNotes = chordNotes.map((note, i) => {
    const noteIndex = ALL_NOTES.indexOf(ENHARMONIC_MAP[note] ?? note);
    const interval = arpeggioRootIndex !== -1 && noteIndex !== -1
      ? (noteIndex - arpeggioRootIndex + 12) % 12
      : 0;
    return {
      pitch: note,
      fret: Math.max(0, Math.min(21, arpeggioBaseFret + interval)),
      duration: i === chordNotes.length - 1 ? '2n' : '8n',
    };
  });

  suggestions.push({
    id: `phrase-${Date.now()}-1`,
    name: 'Arpeggio Up',
    description: 'Play chord tones ascending',
    difficulty: 'beginner',
    notes: applyFingeringToLickNotes(arpeggioNotes.map(note => ({
      string: 2,
      fret: note.fret,
      duration: note.duration,
      velocity: 0.8,
      pitch: note.pitch
    }))),
    chordTarget: chord.name,
    style: 'arpeggio'
  });

  // Фраза 2: пентатоника вниз
  if (scale.length >= 5) {
    const pentatonicIndices = [0, 2, 4, 7, 9];
    const pentatonicNotes = pentatonicIndices.map(i => scale[i % scale.length]).filter(Boolean);
    suggestions.push({
      id: `phrase-${Date.now()}-2`,
      name: 'Pentatonic Run',
      description: 'Descending pentatonic pattern',
      difficulty: 'intermediate',
      notes: applyFingeringToLickNotes(pentatonicNotes.reverse().map((note, i) => ({
        string: 2,
        fret: findFretForNote(note, 2, 0, 21),
        duration: i === 0 ? '2n' : '8n',
        velocity: 0.75,
        pitch: note
      }))),
      chordTarget: chord.name,
      style: 'pentatonic'
    });
  }

  // Фраза 3: 3-6-5-3 pattern (advanced)
  // Форма 3-6-5-3 (корень → +3 → +2 → корень) раньше была зашита под ноту C
  // на 3-й струне, поэтому для любого другого аккорда звучала неверно.
  // Теперь форма привязана к корню аккорда, а солвер подбирает аппликатуру.
  const shapeIntervals = [0, 3, 2, 0];
  const rootIndex = ALL_NOTES.indexOf(ENHARMONIC_MAP[chordRoot] ?? chordRoot);
  const shapeNotes = rootIndex === -1
    ? ['C', 'D#', 'D', 'C']
    : shapeIntervals.map(interval => ALL_NOTES[(rootIndex + interval) % 12]);
  const shapeBaseFret = findFretForNote(shapeNotes[0], 2, 0, 21);
  const shapeFrets = shapeIntervals.map(interval => Math.max(0, Math.min(21, shapeBaseFret + interval)));
  // Форма 3-6-5-3 — это четыре отдельные ноты, их берут щипком.
  const shapeDurations = ['16n', '16n', '8n', '4n'];
  const shapeVelocities = [0.9, 0.85, 0.95, 0.9];

  suggestions.push({
    id: `phrase-${Date.now()}-3`,
    name: '3-6-5-3 Pattern',
    description: 'Classic jazz/blues enclosure pattern',
    difficulty: 'advanced',
    notes: applyFingeringToLickNotes(shapeNotes.map((note, i) => ({
      string: 2,
      fret: shapeFrets[i],
      duration: shapeDurations[i],
      velocity: shapeVelocities[i],
      pitch: note
    }))),
    chordTarget: chord.name,
    style: 'jazz'
  });

  return suggestions;
};

/**
 * Внутренняя функция получения нот гаммы для аккорда
 *
 * Интервалы берутся из общего источника (src/music/tonic.ts), поэтому фразы
 * по аккорду используют ту же гамму, что и весь остальной приложение:
 * гармонический/мелодический минор и режимы арпеджио больше не
 * подменяются мажорной гаммой.
 */
function getScaleForChordInternal(root: string, mode: string): string[] {
  const normalizedRoot = ENHARMONIC_MAP[root] ?? root;
  const rootIdx = ALL_NOTES.indexOf(normalizedRoot);
  if (rootIdx === -1) return ['C', 'D', 'E', 'G', 'A'];

  const intervals = MODE_INTERVALS[mode as Mode] ?? MODE_INTERVALS.major;
  return intervals.map(i => ALL_NOTES[(rootIdx + i) % 12]);
}

/**
 * Прогнозирование следующей ноты на основе контекста
 */
export const predictNextNote = (
  currentNotes: LickNote[],
  scaleNotes: string[],
  keyNote: string,
  mode: string,
  lastFret: number
): SuggestionNote[] => {
  const predictions: SuggestionNote[] = [];
  const safeScale = scaleNotes.length > 0 ? scaleNotes : ['C', 'D', 'E', 'G', 'A'];
  
  // Ближайшие ноты по гамме (в пределах 4 ладов от последней)
  const stringToUse = 2;
  safeScale.forEach(note => {
    const fret = findFretForNote(note, stringToUse, 0, 21);
    if (Math.abs(fret - lastFret) <= 4) {
      const degree = safeScale.indexOf(note) + 1;
      predictions.push({
        note,
        fret,
        string: stringToUse,
        degree,
        isChordTone: degree === 1 || degree === 3 || degree === 5,
        isTension: degree === 2 || degree === 4 || degree === 6,
        isApproach: false,
        label: `${degree}${degree === 1 ? 'st' : degree === 2 ? 'nd' : degree === 3 ? 'rd' : 'th'}`
      });
    }
  });
  
  return predictions.sort((a, b) => Math.abs(a.fret - lastFret) - Math.abs(b.fret - lastFret)).slice(0, 5);
};

// ============================================================
// 🔥 ОРИГИНАЛЬНЫЙ КОД generateSynchronizedSolo
// ============================================================

export const generateSynchronizedSolo = (
  scaleNotes: string[],
  keyNote: string,
  mode: string,
  timeSignature: { beats: number; noteValue: number },
  progressionChords: { name: string; notes: string[] }[],
  _forceAllChords: boolean,
  includeMelody = true,
  requestedBars = 4,
  genre: FretLabGenre = 'Rock',
  seed: number = createPhraseSeed(),
): SyncSoloData => {
  const bars = Math.max(1, Math.min(16, Math.floor(requestedBars)));
  const beatsPerBar = timeSignature.beats;
  const totalBeats = bars * beatsPerBar;
  
  // 🔥 FIX: Не мутируем входной массив — работаем с локальной копией
  const localProgression = [...(progressionChords || [])];

  // 🔥 FIX: Если progressionChords пустой — создаём фоллбэк из 4 тактов на I
  if (localProgression.length === 0) {
    const rootNote = keyNote || 'C';
    const rootIdx = ALL_NOTES.indexOf(rootNote);
    const fallbackNotes = rootIdx !== -1
      ? [ALL_NOTES[rootIdx], ALL_NOTES[(rootIdx + 4) % 12], ALL_NOTES[(rootIdx + 7) % 12]]
      : [rootNote];
    
    for (let i = 0; i < bars; i++) {
      localProgression.push({
        name: rootNote,
        notes: fallbackNotes
      });
    }
  }
  
  // Формируем аккорды с проверкой нот
  const chords: SyncChord[] = [];
  
  for (let i = 0; i < bars; i++) {
    const safeIdx = i % localProgression.length;
    const chordObj = localProgression[safeIdx];
    if (!chordObj) {
      // Абсолютный фоллбэк если и это не сработало
      chords.push({
        name: keyNote || 'C',
        notes: [keyNote || 'C'],
        beatStart: i * beatsPerBar,
        durationBeats: beatsPerBar
      });
      continue;
    }
    let chordNotes = chordObj.notes;
    if (!chordNotes || chordNotes.length === 0) {
      const root = chordObj.name.replace(/[^A-G#b]/g, '');
      const rootIdx = ALL_NOTES.indexOf(root);
      if (rootIdx !== -1) {
        chordNotes = [
          ALL_NOTES[rootIdx],
          ALL_NOTES[(rootIdx + 4) % 12],
          ALL_NOTES[(rootIdx + 7) % 12]
        ];
      } else {
        chordNotes = [keyNote];
      }
    }
    chords.push({
      name: chordObj.name,
      notes: chordNotes,
      beatStart: i * beatsPerBar,
      durationBeats: beatsPerBar
    });
  }

  if (!includeMelody) {
    return { bars, totalBeats, chords, notes: [] };
  }

  // Мелодия считается тем же ядром, что и в аранжировке: база стилевых
  // фигур + теория + фразовая структура (фразы, паузы, разрешения).
  // Дублирующего «оригинального» генератора больше нет — иначе в проекте
  // снова окажется две разные правды о том, как звучит соло.
  const safeScale = scaleNotes && scaleNotes.length > 0 ? scaleNotes : ['C', 'D', 'E', 'G', 'A'];
  const arrangement: FretLabArrangement = {
    title: `${keyNote} ${mode} Arrangement`,
    genre,
    key: keyNote,
    mode,
    bpm: 100,
    timeSignature,
    bars,
    seed,
    sections: [{ name: 'Verse', startBar: 0, bars }],
    chords: chords.map(chord => ({
      track: 'chords' as const,
      chord: chord.name,
      notes: chord.notes,
      beatStart: chord.beatStart,
      durationBeats: chord.durationBeats,
      velocity: 0.8,
    })),
    melody: [],
    bass: [],
    drums: [],
  };

  const melody = generateMelodyEvents(arrangement, safeScale, 'style');
  const notes: SyncNote[] = melody.map(event => ({
    string: event.string,
    fret: event.fret,
    isRest: event.isRest,
    beatStart: event.beatStart,
    beatDuration: event.durationBeats,
    duration: event.duration,
    accent: event.accent ?? false,
    velocity: event.velocity,
    pitch: event.pitch,
    position: event.position,
  }));

  return { bars, totalBeats, chords, notes };
};
