/**
 * Разбор фрагмента соло.
 *
 * Смысл модуля — показать, **как** устроена игра мастера, а не что она
 * изображает: в какой позиции стоит рука, по какой гамме идёт фраза, какими
 * приёмами она дышит, какой ритмический ход в ней узнаётся.
 *
 * Все расчёты чистые: тот же фрагмент всегда даёт один и тот же разбор, и
 * его можно проверить тестами.
 */

import { SCALES } from '../../data/scales.ts';
import { PHRASE_LIBRARY } from '../phraseLibrary.ts';
import { derivePositions, type GuitarPosition } from './positions.ts';
import type { ArticulationKind, LegendaryNote } from './types.ts';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Позиция, в которой играет большинство нот. */
export interface PositionStat {
  /** Струна, 1 = самая тонкая. */
  string: number;
  /** Лад. */
  fret: number;
  /** Сколько нот сыграно в этой позиции. */
  count: number;
}

/** Гамма, в которую укладывается фрагмент. */
export interface ScaleFit {
  /** Идентификатор гаммы из `SCALES`. */
  id: string;
  /** Название гаммы. */
  name: string;
  /** Тоника: 0 = C. */
  root: number;
  /** Доля нот, попавших в гамму, 0..1. */
  coverage: number;
}

/** Длительность, которую играют чаще всего. */
export interface RhythmStat {
  /** Длительность в долях. */
  beats: number;
  /** Подпись вроде «1/16». */
  label: string;
  /** Сколько нот такой длительности. */
  count: number;
}

/** Ближайший ход из базы фигур. */
export interface FigureFit {
  id: string;
  name: string;
  /** Среднее совпадение ритма и контура по найденным вхождениям, 0..1. */
  similarity: number;
  /** Сколько раз ход встречается в фрагменте. */
  occurrences: number;
}

export interface FragmentAnalysis {
  /** Сколько нот в фрагменте. */
  noteCount: number;
  /** Сколько тактов. */
  barCount: number;
  /** Длина в долях. */
  durationBeats: number;
  /** Самая низкая и самая высокая нота (MIDI). */
  pitchLow: number;
  pitchHigh: number;
  /** Диапазон ладов. */
  fretLow: number | null;
  fretHigh: number | null;
  /** «Домашний» лад фрагмента — медиана ладов. */
  position: number | null;
  /** Струны, которые звучат в фрагменте, по порядку. */
  strings: number[];
  /** Самые частые позиции. */
  topPositions: PositionStat[];
  /** Гаммы, в которые укладывается фрагмент. */
  scales: ScaleFit[];
  /** Приёмы, которые встречаются в фрагменте. */
  techniques: ArticulationKind[];
  /** Длительности по убыванию частоты. */
  rhythms: RhythmStat[];
  /** Ближайший ход из базы фигур. */
  figure: FigureFit | null;
}

export interface AnalysisOptions {
  /** Долей в такте — для счёта тактов. */
  beatsPerBar?: number;
  /** Порог совпадения для хода из базы. */
  figureThreshold?: number;
}

const DEFAULT_BEATS_PER_BAR = 4;
const DEFAULT_FIGURE_THRESHOLD = 0.8;

/**
 * Минимальное число нот в ходе.
 *
 * Два интервала — это ещё не ход: таким куском совпадает половина любой фразы
 * и разбор перестаёт что-то объяснять.
 */
const MIN_FIGURE_NOTES = 3;

/**
 * Допуск по длительности ноты, доля.
 *
 * Чуть больше шестнадцатой: ноты в транскрипциях иногда отличаются
 * длительностью на пол-такта, и это не делает ход чужим.
 */
const RHYTHM_TOLERANCE = 0.3;

/**
 * Склеить связанные ноты в одну.
 *
 * В исходных файлах связанная нота разбита на две: первая держит звук, вторая
 * его продолжает. Для разбора это две отдельные ноты одинаковой высоты, и ритм
 * фразы от этого ломается. Склейка возвращает фразе её настоящий ритм.
 */
export function mergeTiedNotes(notes: LegendaryNote[]): LegendaryNote[] {
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const result: LegendaryNote[] = [];

  for (const note of sorted) {
    const previous = result[result.length - 1];
    const continues =
      previous !== undefined &&
      previous.pitch === note.pitch &&
      note.techniques.includes('legato') &&
      Math.abs(previous.start + previous.duration - note.start) < 0.05;

    if (continues && previous) {
      previous.duration += note.duration;
      previous.gate += note.gate;
      // Связь сама по себе — приём: показываем его вместе с остальными.
      for (const technique of note.techniques) {
        if (!previous.techniques.includes(technique)) previous.techniques.push(technique);
      }
      continue;
    }
    result.push({ ...note, techniques: [...note.techniques] });
  }

  return result;
}

/**
 * Подпись длительности в долях: 0.25 → «1/16».
 *
 * Доля — это четверть, поэтому доля в 0.25 длительности это 1/16 целой.
 */
export function rhythmLabel(beats: number): string {
  if (beats >= 4) return '1';
  const denominator = Math.round(4 / beats);
  return denominator <= 1 ? '1' : `1/${denominator}`;
}

/**
 * Разобрать фрагмент соло.
 *
 * @param notes   Ноты фрагмента в порядке игры.
 * @param options Такт и порог для хода из базы.
 */
export function analyzeFragment(
  notes: LegendaryNote[],
  options: AnalysisOptions = {},
): FragmentAnalysis {
  const beatsPerBar = options.beatsPerBar ?? DEFAULT_BEATS_PER_BAR;
  const figureThreshold = options.figureThreshold ?? DEFAULT_FIGURE_THRESHOLD;

  if (notes.length === 0) {
    return {
      noteCount: 0,
      barCount: 0,
      durationBeats: 0,
      pitchLow: 0,
      pitchHigh: 0,
      fretLow: null,
      fretHigh: null,
      position: null,
      strings: [],
      topPositions: [],
      scales: [],
      techniques: [],
      rhythms: [],
      figure: null,
    };
  }

  const sorted = mergeTiedNotes(notes);
  const pitches = sorted.map((note) => note.pitch);
  const pitchLow = Math.min(...pitches);
  const pitchHigh = Math.max(...pitches);
  const durationBeats =
    sorted.reduce((max, note) => Math.max(max, note.start + note.duration), 0) -
    sorted[0].start;

  // --- позиция ------------------------------------------------------------
  const positions = derivePositions(sorted);
  const frets = positions
    .filter((position): position is GuitarPosition => position !== null)
    .map((position) => position.fret);
  const fretLow = frets.length > 0 ? Math.min(...frets) : null;
  const fretHigh = frets.length > 0 ? Math.max(...frets) : null;
  const position = median(frets);

  const strings = [...new Set(positions.filter(Boolean).map((p) => p!.string))].sort((a, b) => a - b);

  const positionCounts = new Map<string, PositionStat>();
  for (const item of positions) {
    if (!item) continue;
    const key = `${item.string}:${item.fret}`;
    const current = positionCounts.get(key);
    if (current) current.count += 1;
    else positionCounts.set(key, { string: item.string, fret: item.fret, count: 1 });
  }
  const topPositions = [...positionCounts.values()]
    .sort((a, b) => b.count - a.count || a.fret - b.fret)
    .slice(0, 4);

  // --- гамма --------------------------------------------------------------
  const scales = detectScales(pitches);

  // --- приёмы -------------------------------------------------------------
  const techniques = new Set<ArticulationKind>();
  for (const note of sorted) for (const technique of note.techniques) techniques.add(technique);

  // --- ритм ---------------------------------------------------------------
  const durationCounts = new Map<number, number>();
  for (const note of sorted) {
    const beats = Math.max(0.0625, Math.round(note.duration * 16) / 16);
    durationCounts.set(beats, (durationCounts.get(beats) ?? 0) + 1);
  }
  const rhythms: RhythmStat[] = [...durationCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 4)
    .map(([beats, count]) => ({ beats, label: rhythmLabel(beats), count }));

  // --- ход из базы --------------------------------------------------------
  const figure = matchFigure(sorted, figureThreshold);

  return {
    noteCount: sorted.length,
    barCount: Math.max(1, Math.round(durationBeats / beatsPerBar)),
    durationBeats,
    pitchLow,
    pitchHigh,
    fretLow,
    fretHigh,
    position,
    strings,
    topPositions,
    scales,
    techniques: [...techniques],
    rhythms,
    figure,
  };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

/**
 * Гаммы, в которые укладывается набор высот.
 *
 * Перебираются все гаммы базы и все двенадцать тоник: гамма подходит, если
 * в неё попадает подавляющее большинство нот. Одни и те же звуки описываются
 * несколькими гаммами (минорная пентатоника с тоники A и мажорная с тоники
 * C — один и тот же набор), поэтому первой показывается та, у которой тоника
 * совпадает с самой низкой нотой фрагмента: так она объясняет фразу лучше.
 */
export function detectScales(pitches: number[]): ScaleFit[] {
  if (pitches.length === 0) return [];
  const fits: ScaleFit[] = [];
  const tonic = ((Math.min(...pitches) % 12) + 12) % 12;

  for (const scale of SCALES) {
    for (let root = 0; root < 12; root++) {
      const allowed = new Set(scale.intervals.map((interval) => (root + interval) % 12));
      let inside = 0;
      for (const pitch of pitches) if (allowed.has(((pitch % 12) + 12) % 12)) inside += 1;
      const coverage = inside / pitches.length;
      if (coverage < 0.85) continue;
      fits.push({ id: scale.id, name: scale.name, root, coverage });
    }
  }

  // Одна и та же гамма с разных тоник — это разные тональности, но
  // показывать все не нужно: оставляем лучшую тонику каждой гаммы.
  const best = new Map<string, ScaleFit>();
  for (const fit of fits) {
    const current = best.get(fit.id);
    if (!current || fit.coverage > current.coverage) best.set(fit.id, fit);
  }

  const scaleIndex = new Map(SCALES.map((scale, index) => [scale.id, index]));
  return [...best.values()]
    .sort((a, b) => {
      // 1. Тоника совпадает с самой низкой нотой.
      const tonicA = a.root === tonic ? 0 : 1;
      const tonicB = b.root === tonic ? 0 : 1;
      if (tonicA !== tonicB) return tonicA - tonicB;
      // 2. Чем проще гамма, тем лучше она объясняет фразу.
      const scaleA = SCALES.find((scale) => scale.id === a.id);
      const scaleB = SCALES.find((scale) => scale.id === b.id);
      const notesA = scaleA?.intervals.length ?? 7;
      const notesB = scaleB?.intervals.length ?? 7;
      if (notesA !== notesB) return notesA - notesB;
      // 3. Покрытие нот.
      if (Math.abs((a.coverage ?? 0) - (b.coverage ?? 0)) > 0.001) return b.coverage - a.coverage;
      return (scaleIndex.get(a.id) ?? 0) - (scaleIndex.get(b.id) ?? 0);
    })
    .slice(0, 3);
}

/**
 * Найти в базе ход, характерный для фрагмента.
 *
 * Сравниваются и ритм, и контур: у хода из базы есть и длительности, и
 * шаги между нотами. Ищется не отдельное похожее место, а ход, который
 * повторяется — именно повторяющийся ход и есть характер фразы.
 *
 * Ход выбирается не по одному-единственному совпадению, а по тому, как часто
 * он встречается и насколько хорошо совпадает: один случайный кусок из трёх
 * нот ничего не объясняет.
 */
export function matchFigure(notes: LegendaryNote[], threshold: number): FigureFit | null {
  if (notes.length < MIN_FIGURE_NOTES) return null;
  const sorted = mergeTiedNotes(notes);

  let best: FigureFit | null = null;
  let bestRank = 0;

  for (const figure of PHRASE_LIBRARY) {
    const length = Math.min(figure.offsets.length, figure.rhythm.length);
    if (length < MIN_FIGURE_NOTES || length > sorted.length) continue;

    const durations = figure.rhythm.slice(0, length);
    const figureSteps = intervalSteps(figure.offsets.slice(0, length));

    let occurrences = 0;
    let total = 0;
    for (let start = 0; start + length <= sorted.length; start++) {
      const window = sorted.slice(start, start + length);
      const score = figureSimilarity(window, durations, figureSteps);
      if (!Number.isFinite(score) || score < threshold) continue;
      occurrences += 1;
      total += score;
    }
    if (occurrences === 0) continue;

    const similarity = total / occurrences;
    const rank = occurrences * similarity;
    if (rank > bestRank) {
      bestRank = rank;
      best = { id: figure.id, name: figure.name, similarity, occurrences };
    }
  }

  return best;
}

/**
 * Совпадение окна нот с ходом из базы: ритм и контур.
 *
 * Ритм сравнивается по длительностям нот — так видна и последняя нота хода
 * (четверть в «четырёх шестнадцатых и четверти»), а не только промежутки между
 * нотами. Контур сравнивается по форме шагов, поэтому ход, взятый в другой
 * тональности, всё равно узнаётся.
 */
function figureSimilarity(
  window: LegendaryNote[],
  durations: number[],
  figureSteps: number[],
): number {
  const windowDurations = window.map((note) => note.duration);
  const windowSteps = intervalSteps(window.map((note) => note.pitch));
  return rhythmScore(windowDurations, durations) * 0.45 + contourScore(windowSteps, figureSteps) * 0.55;
}

/** Шаги между соседними нотами в полутонах. */
function intervalSteps(pitches: number[]): number[] {
  const steps: number[] = [];
  for (let i = 0; i < pitches.length - 1; i++) steps.push(pitches[i + 1] - pitches[i]);
  return steps;
}

/**
 * Совпадение по длительностям нот.
 *
 * Длительности сравниваются как есть: шестнадцатые и восьмые — это разный
 * ритм. Расхождение больше допуска считается полным промахом.
 */
function rhythmScore(window: number[], figure: number[]): number {
  if (window.length === 0 || window.length !== figure.length) return 0;
  let diff = 0;
  for (let i = 0; i < window.length; i++) {
    diff += Math.min(Math.abs(window[i] - figure[i]), RHYTHM_TOLERANCE);
  }
  return Math.max(0, 1 - diff / (window.length * RHYTHM_TOLERANCE));
}

/**
 * Совпадение по контуру: форма шагов между нотами.
 *
 * Шаги сравниваются по форме, а не по величине: ход, взятый на две ступени
 * выше, остаётся тем же ходом. Полное совпадение формы — 1, полное расхождение
 * — 0.
 */
function contourScore(window: number[], figure: number[]): number {
  if (window.length === 0 || window.length !== figure.length) return 0;
  const sumWindow = window.reduce((sum, value) => sum + Math.abs(value), 0);
  const sumFigure = figure.reduce((sum, value) => sum + Math.abs(value), 0);
  if (sumWindow === 0 || sumFigure === 0) return sumWindow === sumFigure ? 1 : 0;

  let total = 0;
  for (let i = 0; i < window.length; i++) {
    total += Math.abs(window[i] / sumWindow - figure[i] / sumFigure);
  }
  return Math.max(0, 1 - total);
}

/** Тоника гаммы в виде названия ноты. */
export function rootName(root: number): string {
  return NOTE_NAMES[((root % 12) + 12) % 12];
}
