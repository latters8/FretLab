/**
 * Общий источник аккордов для фраз.
 *
 * Главная страница и соло-генератор должны звучать одинаково: одна тема, один
 * номер вариации — одна и та же музыка. Поэтому сборка прогрессии живёт здесь,
 * а оба места берут её отсюда, а не строят каждый свою.
 *
 * Логика перенесена из соло-генератора без изменений:
 *  - набор аккордов лада — диатоника для семинотных ладов, явная гармония
 *    (блюз, пентатоника, арпеджио) для остальных;
 *  - ступени аккордов выбирает сид — по готовым музыкальным шаблонам;
 *  - название и ноты аккорда — по типу лада (трезвучие, септаккорд, нона).
 */

import { getModeHarmony, getModeTonic } from './tonic';
import { generateProgressionIndices } from './generators';
import { parseChord } from '../utils/chordMath';

const ALL_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Аккорд прогрессии: название и ноты. */
export interface ProgressionChord {
  name: string;
  notes: string[];
}

/**
 * Аккорд-источник: диатоническая таблица лада.
 *
 * Структурно совместим с `DiatonicChord` из контекста — общий модуль не
 * зависит от React.
 */
export interface ProgressionChordSource {
  baseRoman: string;
  triad: string;
  seventhChord: string;
  ninthChord: string;
  eleventhChord: string;
}

/** Лады без диатоники: гармония задана явно. */
const HARMONY_MODES = ['maj7_arp', 'min7_arp', 'dom7_arp', 'dom9_arp'];

/** Лады, у которых диатоники нет вовсе — нужен фоллбэк. */
const SHORT_SCALE_MODES = [
  'maj7_arp', 'min7_arp', 'dom7_arp', 'dom9_arp',
  'altered', 'pentatonic', 'blues',
];

/**
 * Ноты аккорда по названию.
 *
 * Для разбираемых названий работает общий словарь (`B7` — это B D# F# A).
 * Если название не разобралось, берётся трезвучие от тоники.
 */
export function chordNotesForName(chordName: string, key: string): string[] {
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
}

/**
 * Прогрессия аккордов для лада.
 *
 * Ступени выбирает сид, поэтому одна и та же тема с одним и тем же номером
 * вариации всегда даёт одну и ту же прогрессию — и на главной, и в
 * соло-генераторе.
 */
export function buildModeProgression(options: {
  keyNote: string;
  mode: string;
  diatonicChords: ProgressionChordSource[];
  scaleNotes: string[];
  seed: number;
}): { progression: ProgressionChord[]; source: ProgressionChordSource[] } {
  const { keyNote, mode, diatonicChords, scaleNotes, seed } = options;
  const root = keyNote || 'C';

  const harmony = getModeHarmony(root, mode);
  const isArpeggioMode = HARMONY_MODES.includes(mode);
  const useHarmony = harmony.length > 0 && !isArpeggioMode;

  const harmonyChords: ProgressionChordSource[] = harmony.map(h => ({
    baseRoman: h.roman,
    triad: h.chord,
    seventhChord: h.chord,
    ninthChord: h.chord,
    eleventhChord: h.chord,
  }));

  // Фоллбэк для ладов без диатоники: четыре корня гаммы — чтобы аккорды были.
  const fallbackTriadRoots = ((): string[] => {
    const scale = scaleNotes.length > 0 ? scaleNotes : ['C', 'D', 'E', 'G', 'A'];
    const result: string[] = [];
    for (const idx of [0, 1, 2, 3]) {
      result.push(scale[idx % scale.length]);
    }
    return result;
  })();

  const effectiveChords: ProgressionChordSource[] = useHarmony
    ? harmonyChords
    : (diatonicChords.length > 0
      ? diatonicChords
      : (SHORT_SCALE_MODES.includes(mode)
        ? fallbackTriadRoots.map((r, i) => ({
          baseRoman: String(i),
          triad: r,
          seventhChord: r,
          ninthChord: r,
          eleventhChord: r,
        }))
        : []));

  // Аккордов нет — тоника четырьмя разами: пустой такт хуже тоники.
  if (effectiveChords.length === 0) {
    const rootIdx = ALL_NOTES.indexOf(root);
    const triadNotes = rootIdx !== -1
      ? [ALL_NOTES[rootIdx], ALL_NOTES[(rootIdx + 4) % 12], ALL_NOTES[(rootIdx + 7) % 12]]
      : [root];
    return {
      progression: [
        { name: root, notes: triadNotes },
        { name: root, notes: triadNotes },
        { name: root, notes: triadNotes },
        { name: root, notes: triadNotes },
      ],
      source: diatonicChords,
    };
  }

  const tonic = getModeTonic(mode);
  const chordSuffix = tonic.chordSuffix;
  const useChordType = tonic.chordType;

  const chordName = (chord: ProgressionChordSource | undefined, index: number): string => {
    // Для ладов с явной гармонией название аккорда уже готово.
    if (useHarmony) return chord?.triad || root;

    const rootNote = chord?.triad?.replace(/[^A-G#b]/g, '') || root;

    if (useChordType === 'altered') {
      if (index === 2) return rootNote + '7#9';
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

  const progression = chordIndexes.map((idx, pos) => {
    const chord = effectiveChords[idx % effectiveChords.length];
    const name = chordName(chord, pos);
    return { name, notes: chordNotesForName(name, root) };
  });

  return {
    progression,
    source: useHarmony ? harmonyChords : diatonicChords,
  };
}
