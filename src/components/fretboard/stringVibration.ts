// src/components/fretboard/stringVibration.ts
//
// Вибрация струн на грифе.
//
// Модуль разделен на две части, и обе — чистые:
//
// 1) Арифметика: где на грифе находится сыгранная нота.  Аудиослой знает
//    только высоту («E2»), а гриф — открытые струны («E», «A», «D»…).
//    Нужно перевести одно в другое: номер струны и лад.
//
// 2) Параметры дрожи: насколько сильно дрожит струна и как долго.
//
// Сам рисунок делает CSS: анимация compositor'а, поэтому гриф не
// перерисовывается ни одного кадра и React-стейт в анимации не участвует.

/** Питч-классы: индекс — полутоны внутри октавы. */
const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Бемоли пишутся иначе, чем на грифе, — приводим к тем же питч-классам. */
const FLAT_ALIASES: Record<string, string> = {
  Bb: 'A#',
  Db: 'C#',
  Eb: 'D#',
  Gb: 'F#',
  Ab: 'G#',
};

/**
 * Октавы открытых струн сверху вниз: 1-я (e) → 6-я (E).
 *
 * У всех строев сайта одинаково — E4, B3, G3, D3, A2, E2: сдвиг шестой
 * струны вниз меняет её высоту, но не октавы остальных.
 */
export const STRING_OCTAVES = [4, 3, 3, 3, 2, 2];
export interface ParsedNote {
  /** Питч-класс: «C», «F#». */
  pitchClass: string;
  /** Октава: 2, 4. */
  octave: number;
  /** MIDI-номер. */
  midi: number;
}

export interface StringPosition {
  /** Номер струны сверху вниз: 0 — 1-я (e), 5 — 6-я (E). */
  stringIndex: number;
  /** Лад. */
  fret: number;
}

/** Разобрать название ноты: «E2», «F#3», «Bb4». */
export function parseNote(note: string): ParsedNote | null {
  const match = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(note.trim());
  if (!match) return null;

  const letter = match[1].toUpperCase();
  const accidental = match[2];
  const octave = Number(match[3]);
  if (!Number.isFinite(octave)) return null;

  const raw = accidental === '#' ? `${letter}#` : accidental === 'b' ? `${letter}b` : letter;
  const pitchClass = FLAT_ALIASES[raw] ?? raw;
  const index = PITCH_CLASSES.indexOf(pitchClass);
  if (index < 0) return null;

  return { pitchClass, octave, midi: (octave + 1) * 12 + index };
}

/**
 * Имя ноты по MIDI-номеру: 40 → «E2», 61 → «C#4».
 *
 * Обратная к parseNote: так гриф считает ноту на ладу, зная настоящую
 * высоту открытой струны.
 */
export function midiToNote(midi: number): string {
  const rounded = Math.round(midi);
  const pitchClass = PITCH_CLASSES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${pitchClass}${octave}`;
}

/**
 * Где на грифе сыграна нота.
 *
 * Ищем самую высокую позицию (наименьший лад): так нота окажется там, где
 * её удобнее всего взять.  Если нота ниже открытой струны или выше грифа —
 * позиции нет.
 *
 * Открытая струна может быть с октавой («E2») — тогда берётся её
 * настоящая высота, а без октавы («E») — из `octaves`.
 */
export function findStringPosition(
  note: string,
  openNotes: string[],
  octaves: number[] = STRING_OCTAVES,
  maxFret = 24,
): StringPosition | null {
  const parsed = parseNote(note);
  if (!parsed) return null;

  let best: StringPosition | null = null;
  openNotes.forEach((openNote, index) => {
    const withOctave = /-?\d+$/.test(openNote) ? openNote : `${openNote}${octaves[index] ?? 4}`;
    const open = parseNote(withOctave);
    if (!open) return;
    const fret = parsed.midi - open.midi;
    if (fret < 0 || fret > maxFret) return;
    if (!best || fret < best.fret) best = { stringIndex: index, fret };
  });
  return best;
}

/** Границы амплитуды дрожи, px. */
const MIN_AMPLITUDE = 0.9;
const MAX_AMPLITUDE = 3.4;

/**
 * Насколько сильно дрожит струна.
 *
 * Сила удара 0…1: чем сильнее нота, тем больше размах.  Нижняя граница
 * нужна, чтобы тихая нота всё равно была видна.
 */
export function vibrationAmplitude(velocity: number): number {
  const strength = Math.min(1, Math.max(0, velocity));
  return MIN_AMPLITUDE + strength * (MAX_AMPLITUDE - MIN_AMPLITUDE);
}

/** Границы длительности дрожи, с. */
const MIN_VIBRATION = 0.22;
const MAX_VIBRATION = 2.5;

/** Класс, который включает дрожь струны на большом грифе. */
export const STRING_VIBRATING_CLASS = 'fretboard__string--vibrating';

/**
 * Сколько дрожит струна.
 *
 * Нота звучит — струна дрожит.  Границы: короткая нота всё равно ощутимо
 * дрожит, длинная не превращается в бесконечное дрожание.
 */
export function vibrationDuration(duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return MIN_VIBRATION;
  return Math.min(MAX_VIBRATION, Math.max(MIN_VIBRATION, duration));
}

export interface VibrationOptions {
  /** Класс, который включает анимацию. */
  className: string;
  /** Размах дрожи, px. */
  amplitude: number;
  /** Длительность дрожи, с. */
  durationSeconds: number;
}

/**
 * Запустить дрожь струны.
 *
 * Класс снимается и ставится заново: иначе повторная нота на той же
 * струне не перезапустит анимацию — браузер не заметит изменений.
 */
export function startVibration(element: HTMLElement, options: VibrationOptions): void {
  element.style.setProperty('--vibration-amplitude', `${options.amplitude.toFixed(2)}px`);
  element.style.setProperty('--vibration-duration', `${Math.round(options.durationSeconds * 1000)}ms`);
  element.classList.remove(options.className);
  // Пересчёт стилей: без него анимация не начнётся заново.
  element.getBoundingClientRect();
  element.classList.add(options.className);
}

/** Остановить дрожь струны. */
export function stopVibration(element: HTMLElement, className: string): void {
  element.classList.remove(className);
}
