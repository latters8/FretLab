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
  /**
   * Лад, выше которого позиция считается неудобной.
   *
   * Игроки чаще всего сидят в нижней половине грифа: в пределах
   * 2–12 ладов растяжка и смена позиции даются легко. Лады выше — это
   * уже «верхняя позиция», её берут осознанно, а не по умолчанию.
   */
  comfortFret?: number;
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
 * `maxPositionJump: 3` — рука редко уезжает дальше трёх ладов: живой
 * игрок держит позицию и сдвигает её осознанно, а не прыгает по грифу;
 * `preferredPositions: [2, 5, 7, 9]` — «родные» позиции для соло.
 *
 * `allowOpenStrings: false` — открытые струны по умолчанию **запрещены**
 * в мелодических линиях. Причина: у открытой струны другой тембр, на ней
 * нельзя взять вибрато, она рвёт легато и звучит тонко — так играют
 * «пальцами по струнам», а не солируют. Открытая струна в инструментале
 * это осознанный акцент, а не способ заполнить гриф, поэтому по умолчанию
 * солвер ищет только зажатые ноты. Вернуть открытые струны можно
 * опцией `allowOpenStrings: true` (например, для «арпеджио-подобного»
 * звука или басовых линий).
 */
const DEFAULT_RESOLVED: ResolvedFingeringOptions = {
  tuning: STANDARD_TUNING,
  maxFretSpan: 4,
  maxPositionJump: 3,
  preferredPositions: [2, 5, 7, 9],
  comfortFret: 12,
  allowOpenStrings: false,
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
 * `maxPositionJump: 3` — рука редко уезжает дальше трёх ладов: живой
 * игрок держит позицию и сдвигает её осознанно, а не прыгает по грифу;
 * `preferredPositions: [2, 5, 7, 9]` — «родные» позиции для соло;
 * `allowOpenStrings: false` — в мелодии играем только зажатыми нотами.
 */
export const DEFAULT_FINGERING_OPTIONS: FingeringOptions = { ...DEFAULT_RESOLVED };

/**
 * Опции солвера для мелодической линии.
 *
 * Отличаются от общих настройок диапазоном ладов: мелодия играется
 * в пределах 18-го лада. Оба прохода (генератор и повторная
 * переаппликатура в соло-генераторе) используют эти опции, поэтому
 * результат не «уезжает» на верхние лады на втором проходе.
 */
export const MELODY_FINGERING_OPTIONS: FingeringOptions = {
  ...DEFAULT_FINGERING_OPTIONS,
  maxFret: 18,
};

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
