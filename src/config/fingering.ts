/**
 * Конфигурация фингеринг-солвера.
 *
 * Солвер переводит последовательность нот в физически удобные пары
 * «струна + лад», оптимизируя путь алгоритмом Витерби.
 *
 * ⚠️ Конвенция репозитория: индекс струны 0 = высокая E (thin E),
 * 5 = низкая E. Она совпадает с порядком `tuning` и используется
 * в TablatureDisplay / browserMidi / audioEngine — менять её нельзя.
 */

/** MIDI-ноты открытых струн стандартного строя EADGBE, от 1-й струны к 6-й. */
export const STANDARD_TUNING: number[] = [64, 59, 55, 50, 45, 40];

/**
 * Опции фингеринг-солвера. Все поля опциональны — недостающие берутся
 * из {@link DEFAULT_FINGERING_OPTIONS}.
 */
export interface FingeringOptions {
  /** MIDI-ноты открытых струн, индекс 0 = высокая E. */
  tuning?: number[];
  /** Максимальная растяжка между ладами двух соседних нот. */
  maxFretSpan?: number;
  /** Максимальный скачок позиции (лада) между соседними нотами. */
  maxPositionJump?: number;
  /** Лады, в которых рука стоит «удобно» (дают бонус). */
  preferredPositions?: number[];
  /** Разрешено ли брать открытые струны. */
  allowOpenStrings?: boolean;
  /** Лад капо: сдвигает звучание открытых струн вверх. */
  capoFret?: number;
  /** Максимальный абсолютный лад (с учётом капо). */
  maxFret?: number;
  /** Минимальный абсолютный лад. */
  minFret?: number;
  /** Разрешён ли переход на соседнюю октаву. */
  allowOctaveShift?: boolean;
  /** Ограничение количества кандидатов на ноту (для скорости). */
  maxCandidates?: number;
}

/** Обязательные (resolved) опции — с уже подставленными значениями по умолчанию. */
export type ResolvedFingeringOptions = Required<FingeringOptions>;

/**
 * Значения по умолчанию (все поля обязательны).
 *
 * `maxFretSpan: 4` — комфортная растяжка четырёх ладов;
 * `maxPositionJump: 5` — скачок позиции на 5 ладов ещё терпим;
 * `preferredPositions: [0, 2, 5, 7, 9]` — «родные» позиции для соло.
 */
const DEFAULT_RESOLVED: ResolvedFingeringOptions = {
  tuning: STANDARD_TUNING,
  maxFretSpan: 4,
  maxPositionJump: 5,
  preferredPositions: [0, 2, 5, 7, 9],
  allowOpenStrings: true,
  capoFret: 0,
  maxFret: 24,
  minFret: 0,
  allowOctaveShift: false,
  maxCandidates: 12,
};

/**
 * Значения по умолчанию.
 *
 * `maxFretSpan: 4` — комфортная растяжка четырёх ладов;
 * `maxPositionJump: 5` — скачок позиции на 5 ладов ещё терпим;
 * `preferredPositions: [0, 2, 5, 7, 9]` — «родные» позиции для соло.
 */
export const DEFAULT_FINGERING_OPTIONS: FingeringOptions = { ...DEFAULT_RESOLVED };

/**
 * Главный переключатель солвера.
 *
 * `false` — генераторы работают в прежнем режиме (как до появления солвера),
 * что позволяет делать A/B-сравнение «до/после».
 */
export const ENABLE_FINGERING_SOLVER = true;

/** Подставляет значения по умолчанию в частично заданные опции. */
export function resolveFingeringOptions(options: FingeringOptions = {}): ResolvedFingeringOptions {
  return {
    ...DEFAULT_RESOLVED,
    ...options,
    tuning: options.tuning?.length ? [...options.tuning] : [...STANDARD_TUNING],
    preferredPositions: options.preferredPositions
      ? [...options.preferredPositions]
      : [...DEFAULT_RESOLVED.preferredPositions],
  };
}
