/**
 * Единый источник правды по тонике, ладам и квинтовому кругу.
 *
 * Раньше эти знания были размазаны по четырём местам (MusicContext,
 * CircleOfFifths, SoloGenerator, AIEngine), и они друг другу противоречили:
 * круг показывал «E» там, где генератор строил «Em7».
 *
 * Здесь описано, что значит каждый лад:
 *  - `MODE_INTERVALS`  — интервалы гаммы (что именно играем);
 *  - `MODE_TONICS`     — качество тоники (какое кольцо круга подсвечивать,
 *                        как подписать тонику, как называется аккорд тоники);
 *  - `getCircleOfFifthsState()` — готовое состояние круга (кольцо, сегмент,
 *                        поворот, подпись) для отрисовки и для тестов;
 *  - `getModeProgression()` — аккорды лада: из явной гармонии или из ступеней
 *                        гаммы.
 */

import { parseChord } from '../utils/chordMath';

export type Mode =
  | 'major'
  | 'minor'
  | 'harmonic_minor'
  | 'melodic_minor'
  | 'pentatonic'
  | 'blues'
  | 'aeolian'
  | 'dorian'
  | 'phrygian'
  | 'lydian'
  | 'mixolydian'
  | 'locrian'
  | 'maj7_arp'
  | 'min7_arp'
  | 'dom7_arp'
  | 'dom9_arp'
  | 'altered';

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

/** Интервалы гаммы для каждого лада (0 = тоника). */
export const MODE_INTERVALS: Record<Mode, number[]> = {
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
  pentatonic: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
  maj7_arp: [0, 4, 7, 11],
  min7_arp: [0, 3, 7, 10],
  dom7_arp: [0, 4, 7, 10],
  dom9_arp: [0, 4, 7, 10, 2],
  // Альтеред-гамма: 1, b9, #9, 3, #5, b13, b7 — как в библиотеке гамм
  // (раньше здесь не хватало полутона #5, из-за чего гамма отличалась от
  // общепринятой и от библиотеки data/scales.ts).
  altered: [0, 1, 3, 4, 6, 8, 10],
};

/** Тип аккорда тоники, который строят генераторы. */
export type TonicChordType = 'triad' | 'seventh' | 'ninth' | 'altered';

/** Какое кольцо квинтового круга соответствует тонике. */
export type TonicRing = 'major' | 'minor';

export interface ModeTonic {
  /** Кольцо квинтового круга: мажорное (внешнее) или минорное (внутреннее). */
  ring: TonicRing;
  /** Суффикс подписи тоники в центре круга: '' или 'm'. */
  label: string;
  /**
   * Суффикс аккорда тоники для генераторов.
   * Заполняется только в режимах арпеджио — для гамм названия аккордов
   * берутся из диатонических аккордов (там качество уже учтено).
   */
  chordSuffix: string;
  /** Тип аккорда тоники для генераторов. */
  chordType: TonicChordType;
}

/**
 * Тоника каждого лада.
 *
 * `ring` решает, какое кольцо круга подсвечивать: минорные типы тоники
 * (dorian, phrygian, aeolian, locrian, гармонический/мелодический минор,
 * пентатоника, блюз, min7-арпеджио) относятся к внутреннему минорному
 * кольцу, остальные — к внешнему мажорному.
 */
export const MODE_TONICS: Record<Mode, ModeTonic> = {
  major: { ring: 'major', label: '', chordSuffix: '', chordType: 'triad' },
  lydian: { ring: 'major', label: '', chordSuffix: '', chordType: 'triad' },
  mixolydian: { ring: 'major', label: '', chordSuffix: '', chordType: 'triad' },
  maj7_arp: { ring: 'major', label: '', chordSuffix: 'maj7', chordType: 'seventh' },
  dom7_arp: { ring: 'major', label: '', chordSuffix: '7', chordType: 'seventh' },
  dom9_arp: { ring: 'major', label: '', chordSuffix: '9', chordType: 'ninth' },
  altered: { ring: 'major', label: '', chordSuffix: '7#9', chordType: 'altered' },

  minor: { ring: 'minor', label: 'm', chordSuffix: '', chordType: 'triad' },
  aeolian: { ring: 'minor', label: 'm', chordSuffix: '', chordType: 'triad' },
  dorian: { ring: 'minor', label: 'm', chordSuffix: '', chordType: 'triad' },
  phrygian: { ring: 'minor', label: 'm', chordSuffix: '', chordType: 'triad' },
  locrian: { ring: 'minor', label: 'm', chordSuffix: '', chordType: 'triad' },
  harmonic_minor: { ring: 'minor', label: 'm', chordSuffix: '', chordType: 'triad' },
  melodic_minor: { ring: 'minor', label: 'm', chordSuffix: '', chordType: 'triad' },
  pentatonic: { ring: 'minor', label: 'm', chordSuffix: '', chordType: 'triad' },
  blues: { ring: 'minor', label: 'm', chordSuffix: '', chordType: 'triad' },
  min7_arp: { ring: 'minor', label: 'm', chordSuffix: 'm7', chordType: 'seventh' },
};

/** Тоника для лада (для неизвестного лада — мажорная тоника). */
export const getModeTonic = (mode: Mode | string): ModeTonic =>
  MODE_TONICS[mode as Mode] ?? MODE_TONICS.major;

/** Тоника минорного типа? */
export const isMinorTonicMode = (mode: Mode | string): boolean =>
  getModeTonic(mode).ring === 'minor';

/** Подпись тоники в центре квинтового круга: 'E' или 'Em'. */
export const getTonicLabel = (keyNote: string, mode: Mode | string): string =>
  `${keyNote}${getModeTonic(mode).label}`;

/**
 * Название аккорда тоники: 'Em7' для min7-арпеджио, 'Em' для минорных
 * ладов, 'E' для мажорных. Используется в шапках инструментов, чтобы
 * тоника выглядела одинаково в круге, диатонике и генераторе.
 */
export const getTonicChordName = (keyNote: string, mode: Mode | string): string => {
  const tonic = getModeTonic(mode);
  return `${keyNote}${tonic.chordSuffix || tonic.label}`;
};

// ============================================================
// 🎹 РЕКОМЕНДУЕМАЯ ГАРМОНИЯ
// ============================================================

/** Ноты в диезной записи — та же система, что и в остальном приложении. */
const SHARP_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Один аккорд рекомендуемой гармонии: ступень + смещение + суффикс. */
export interface ModeHarmonyStep {
  /** Римская ступень: 'I', 'IV', 'V', 'i', 'iv' … */
  roman: string;
  /** Смещение от тоники в полутонах. */
  offset: number;
  /** Суффикс аккорда: '7', 'm7', 'maj9' … */
  suffix: string;
}

/** Аккорд рекомендуемой гармонии в готовом виде. */
export interface HarmonyChord {
  /** Римская ступень. */
  roman: string;
  /** Название аккорда: 'E7', 'A7', 'B7'. */
  chord: string;
}

/**
 * Рекомендуемая гармония для ладов, у которых нет диатонических аккордов.
 *
 * У семинотных ладов аккорды считаются из гаммы (`getDiatonicChords`), а у
 * пентатоники, блюза и режимов арпеджио гамма слишком короткая — диатоники
 * не существует. Для них набор аккордов задаётся явно:
 *
 *  - **blues** — классическая блюзовая форма I–IV–V с доминантсептами
 *    (E7 → A7 → B7). Та же схема, что и в пресете «Блюз · I–IV–V»
 *    (`src/components/fretboard/PracticeMode.tsx`).
 *  - **pentatonic** — гармонизация родительского минора: i–iv–V
 *    (Em7 → Am7 → B7). Соответствует `recommendedChords: ['m7', '7']`
 *    в библиотеке гамм.
 *  - режимы арпеджио и `altered` — варианты аккорда на тонике
 *    (i7 / i9 / i11 / i13 и т. д.).
 */
export const MODE_HARMONIES: Partial<Record<Mode, ModeHarmonyStep[]>> = {
  blues: [
    { roman: 'I', offset: 0, suffix: '7' },
    { roman: 'IV', offset: 5, suffix: '7' },
    { roman: 'V', offset: 7, suffix: '7' },
  ],
  pentatonic: [
    { roman: 'i', offset: 0, suffix: 'm7' },
    { roman: 'iv', offset: 5, suffix: 'm7' },
    { roman: 'V', offset: 7, suffix: '7' },
  ],
  maj7_arp: [
    { roman: 'Imaj7', offset: 0, suffix: 'maj7' },
    { roman: 'Imaj9', offset: 0, suffix: 'maj9' },
    { roman: 'I6', offset: 0, suffix: '6' },
    { roman: 'I6/9', offset: 0, suffix: '6/9' },
  ],
  min7_arp: [
    { roman: 'i7', offset: 0, suffix: 'm7' },
    { roman: 'i9', offset: 0, suffix: 'm9' },
    { roman: 'i11', offset: 0, suffix: 'm11' },
    { roman: 'i13', offset: 0, suffix: 'm13' },
  ],
  dom7_arp: [
    { roman: 'V7', offset: 0, suffix: '7' },
    { roman: 'V9', offset: 0, suffix: '9' },
    { roman: 'V13', offset: 0, suffix: '13' },
    { roman: 'V7b9', offset: 0, suffix: '7b9' },
  ],
  dom9_arp: [
    { roman: 'V9', offset: 0, suffix: '9' },
    { roman: 'V13', offset: 0, suffix: '13' },
    { roman: 'V7#9', offset: 0, suffix: '7#9' },
    { roman: 'V7b9', offset: 0, suffix: '7b9' },
  ],
  altered: [
    { roman: 'Valt', offset: 0, suffix: '7#9' },
    { roman: 'Valt', offset: 0, suffix: '7b9' },
    { roman: 'Valt', offset: 0, suffix: '7b13' },
    { roman: 'Valt', offset: 0, suffix: '7#5' },
  ],
};

/** Есть ли у лада явный набор рекомендуемой гармонии. */
export const hasModeHarmony = (mode: Mode | string): boolean =>
  Boolean(MODE_HARMONIES[mode as Mode]);

/**
 * Рекомендуемая гармония лада по тональности.
 *
 * Для `E` + `blues` вернёт `E7 → A7 → B7`, для `E` + `pentatonic` —
 * `Em7 → Am7 → B7`. Для семинотных ладов возвращает пустой массив:
 * у них аккорды считаются из гаммы.
 */
export const getModeHarmony = (keyNote: string, mode: Mode | string): HarmonyChord[] => {
  const steps = MODE_HARMONIES[mode as Mode];
  if (!steps) return [];

  const rootIndex = SHARP_NOTES.indexOf(keyNote);
  if (rootIndex === -1) return [];

  return steps.map(step => ({
    roman: step.roman,
    chord: SHARP_NOTES[(rootIndex + step.offset) % 12] + step.suffix,
  }));
};

/**
 * Аккорд, собранный из ступеней лада.
 *
 * Ступени складываются в терции — получается аккорд, который действительно
 * принадлежит ладу: в до мажоре третья ступень даёт ми-трезвучие, в до
 * миноре — большую терцию. Название аккорда выводится из интервалов, а не
 * гадается: аккорд не может называться «Em7», если в нём большая терция.
 */
export function chordFromScaleDegree(
  scaleNotes: string[],
  degree: number,
): { name: string; notes: string[] } {
  const size = Math.max(3, scaleNotes.length);
  const root = scaleNotes[degree % size];
  const notes = [root, scaleNotes[(degree + 2) % size], scaleNotes[(degree + 4) % size]];
  if (scaleNotes.length >= 7) notes.push(scaleNotes[(degree + 6) % size]);

  const rootIndex = SHARP_NOTES.indexOf(root);
  const intervals = notes.map(note => {
    const noteIndex = SHARP_NOTES.indexOf(note);
    return noteIndex === -1 || rootIndex === -1
      ? 0
      : (noteIndex - rootIndex + 12) % 12;
  });

  return {
    name: root + (CHORD_SUFFIX_BY_INTERVALS[intervals.join(',')] ?? ''),
    notes,
  };
}

/** Суффикс названия аккорда по интервалам от корня. */
const CHORD_SUFFIX_BY_INTERVALS: Record<string, string> = {
  '0,4,7': '',
  '0,3,7': 'm',
  '0,3,6': 'dim',
  '0,4,7,11': 'maj7',
  '0,3,7,10': 'm7',
  '0,3,6,10': 'm7b5',
  '0,4,7,10': '7',
};

/**
 * Прогрессия аккордов для лада.
 *
 * Если у лада есть явная гармония (блюз, пентатоника, арпеджио) —
 * берётся она. Семинотные лады считаются из гаммы: I → IV → V → I.
 */
export function getModeProgression(
  keyNote: string,
  mode: Mode | string,
  scaleNotes: string[],
): { name: string; notes: string[] }[] {
  const harmony = getModeHarmony(keyNote, mode);
  if (harmony.length > 0) {
    return harmony.map(item => ({
      name: item.chord,
      notes: chordNotesFromName(item.chord),
    }));
  }

  const scale = scaleNotes.length >= 5 ? scaleNotes : [];
  if (scale.length < 3) {
    const rootIndex = SHARP_NOTES.indexOf(keyNote);
    const root = rootIndex === -1 ? 'C' : SHARP_NOTES[rootIndex];
    const triad = [root, SHARP_NOTES[(rootIndex + 4 + 12) % 12], SHARP_NOTES[(rootIndex + 7 + 12) % 12]];
    return [triad, triad, triad, triad].map(notes => ({ name: root, notes }));
  }

  return [0, 3, 4, 0].map(degree => chordFromScaleDegree(scale, degree));
}

/**
 * Ноты аккорда по названию.
 *
 * Используется общий словарь аккордов приложения: `B7` — это B D# F# A,
 * а не «что-то похожее на B».
 */
export function chordNotesFromName(chordName: string): string[] {
  const parsed = parseChord(chordName);
  if (!parsed) return [chordName];
  return [...new Set(parsed.intervals.map(interval => SHARP_NOTES[(parsed.root + interval) % 12]))];
}

// ============================================================
// 🎡 КВИНТОВЫЙ КРУГ
// ============================================================

/** Внешнее кольцо: мажорные тоники по квинтам. */
export const CIRCLE_MAJOR_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];

/**
 * Внутреннее кольцо: минорные тоники, каждая — напротив своей
 * относительной мажорной (Am напротив C, Em напротив G, …).
 */
export const CIRCLE_MINOR_KEYS = ['Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm'];

const ENHARMONIC_MAP: Record<string, string> = {
  Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#',
};

/** Имя ноты → каноническое имя (бемоли → диезы). */
export const normalizeNote = (note: string): string => ENHARMONIC_MAP[note] ?? note;

/** Одинаковые ли по звучанию ноты (C# и Db — одна тональность). */
export const isEnharmonicNote = (left: string, right: string): boolean =>
  normalizeNote(left) === normalizeNote(right);

/** Состояние квинтового круга для отрисовки. */
export interface CircleOfFifthsState {
  /** Какое кольцо подсвечивать. */
  ring: TonicRing;
  /** Индекс подсвеченного сегмента в своём кольце (-1, если тоника не найдена). */
  activeIndex: number;
  /** Поворот круга в градусах: подсвеченный сегмент оказывается сверху. */
  rotation: number;
  /** Подпись тоники в центре: 'E' или 'Em'. */
  label: string;
  /** Название подсвеченного сегмента ('E', 'Em', …) либо null. */
  activeKey: string | null;
}

/**
 * Собирает состояние квинтового круга по тональности и ладу.
 *
 * Поворот всегда считается по индексу подсвеченного сегмента в его кольце:
 * иначе для минорных тоник круг оставался бы повёрнутым к мажорной
 * позиции, а подсвеченный минорный сегмент уезжал бы в сторону.
 */
export function getCircleOfFifthsState(
  keyNote: string,
  mode: Mode | string,
): CircleOfFifthsState {
  const tonic = getModeTonic(mode);
  const isMinor = tonic.ring === 'minor';

  const activeIndex = isMinor
    ? CIRCLE_MINOR_KEYS.findIndex(key => isEnharmonicNote(key.replace('m', ''), keyNote))
    : CIRCLE_MAJOR_KEYS.findIndex(key => isEnharmonicNote(key, keyNote));

  return {
    ring: tonic.ring,
    activeIndex,
    rotation: activeIndex === -1 ? 0 : -activeIndex * 30,
    label: `${keyNote}${tonic.label}`,
    activeKey: activeIndex === -1
      ? null
      : (isMinor ? CIRCLE_MINOR_KEYS[activeIndex] : CIRCLE_MAJOR_KEYS[activeIndex]),
  };
}
