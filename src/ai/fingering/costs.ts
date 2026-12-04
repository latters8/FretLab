import {
  DEFAULT_FINGERING_OPTIONS,
  resolveFingeringOptions,
  type FingeringOptions,
  type ResolvedFingeringOptions,
} from '../../config/fingering';
import type { FretboardPosition, TransitionContext } from './types';

/**
 * Веса стоимости переходов.
 *
 * Значения по умолчанию — из ТЗ. `initialPosition` и `octaveShift` —
 * расширения: первое задаёт стартовое состояние Витерби (без него
 * первая нота выбиралась бы произвольно), второе штрафует скачки
 * на соседнюю октаву, когда они разрешены опцией `allowOctaveShift`.
 */
export interface FingeringWeights {
  /** Штраф за растяжку сверх `maxFretSpan` (растёт квадратично). */
  handSpan: number;
  /** Штраф за скачок позиции сверх `maxPositionJump`. */
  positionJump: number;
  /** Штраф за скачок через 2+ струны при игре легато. */
  stringJump: number;
  /** Штраф за перенос на другую струну вне легато (новая щипка). */
  stringChange: number;
  /** Бонус за бойкую позицию на той же струне (отрицательная стоимость). */
  sameString: number;
  /** Бонус за открытую струну в удобном контексте (отрицательная стоимость). */
  openString: number;
  /** Бонус за лад из `preferredPositions` (отрицательная стоимость). */
  preferredPosition: number;
  /** Вес стартовой стоимости (первая нота пути). */
  initialPosition: number;
  /** Штраф за переход на соседнюю октаву. */
  octaveShift: number;
  /** Штраф за позицию выше «комфортного» лада. */
  highFret: number;
}

export const FINGERING_WEIGHTS: FingeringWeights = {
  handSpan: 2.0,
  positionJump: 2.5,
  stringJump: 1.2,
  stringChange: 0.8,
  openString: -0.3,
  preferredPosition: -0.2,
  sameString: -0.8,
  initialPosition: 1.0,
  octaveShift: 1.2,
  highFret: 0.6,
};

/** Лад, вокруг которого рука чувствует себя «дома» — база для стартовой стоимости. */
const ANCHOR_FRET = 5;

/**
 * Штраф за растяжку: насколько расстояние между ладами превышает
 * `maxFretSpan`. Растёт квадратично — 5 ладов штрафуются сильнее, чем 4.
 *
 * Открытая струна не требует растяжки — кисть на ней не удерживается,
 * поэтому переход с/на открытую струну штрафуется за растяжку нулем.
 * Скачок позиции при этом всё равно учитывается (см. {@link positionJumpCost}).
 */
export function handSpanCost(
  a: FretboardPosition,
  b: FretboardPosition,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): number {
  if (a.fret === 0 || b.fret === 0) return 0;

  const resolved = resolveFingeringOptions(options);
  const span = Math.abs(a.fret - b.fret);
  const excess = Math.max(0, span - resolved.maxFretSpan);
  return FINGERING_WEIGHTS.handSpan * excess * excess;
}

/** Штраф за скачок позиции: `max(0, |fretA − fretB| − maxPositionJump)`. */
export function positionJumpCost(
  a: FretboardPosition,
  b: FretboardPosition,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): number {
  const resolved = resolveFingeringOptions(options);
  const distance = Math.abs(a.fret - b.fret);
  return FINGERING_WEIGHTS.positionJump * Math.max(0, distance - resolved.maxPositionJump);
}

/**
 * Штраф за смену струны.
 *
 * Если переход звучит как легато, смена струны рвёт фразу: ноту тянут
 * одним движением, а перенос на другую струну — это новая щипка и разрыв
 * интонации. Поэтому в легато штрафуем **любой** перенос.
 *
 * Вне легато перенос — обычное дело, но он всё равно стоит чего-то:
 * игрок отрывает палец и бьёт по другой струне. Без этого штрафа солвер
 * раскидывает фразу по грифу: стоимость переноса равна нулю, и связная
 * линия превращается в набор отдельных нот.
 */
export function stringChangeCost(
  a: FretboardPosition,
  b: FretboardPosition,
  context: TransitionContext = {},
): number {
  const jump = Math.abs(a.string - b.string);
  if (jump === 0) return 0;
  if (context.legato) return FINGERING_WEIGHTS.stringJump * jump;
  return FINGERING_WEIGHTS.stringChange * jump;
}

/**
 * Бонус за открытую струну.
 *
 * Полный бонус даётся, когда смена струны рядом (та же или соседняя) —
 * открытая струна в «родном» контексте. Переход через одну струну
 * даёт половину бонуса, далёкий скачок — ничего: там открытая струна
 * уже неудобна.
 */
export function openStringBonus(
  a: FretboardPosition,
  b: FretboardPosition,
): number {
  if (b.fret !== 0) return 0;

  const stringDistance = Math.abs(a.string - b.string);
  if (stringDistance <= 1) return FINGERING_WEIGHTS.openString;
  if (stringDistance === 2) return FINGERING_WEIGHTS.openString / 2;
  return 0;
}

/** Бонус, если лад новой ноты попадает в `preferredPositions`. */
export function preferredPositionBonus(
  a: FretboardPosition,
  b: FretboardPosition,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): number {
  const resolved = resolveFingeringOptions(options);
  if (!resolved.preferredPositions.includes(b.fret)) return 0;
  return FINGERING_WEIGHTS.preferredPosition;
}

/**
 * Бонус за ту же струну при естественном шаге.
 *
 * Музыкант держит руку на позиции и берёт следующую ноту на той же
 * струне — так линия остаётся связной, а из неё рождаются хаммер-он и
 * пул-офф. Шаг в 1–4 лада — это собственно легато, шаг до 7 ладов —
 * сдвиг позиции. Шаг больше — уже не «та же струна», а рывок, и бонуса
 * он не получает.
 */
export function sameStringBonus(
  a: FretboardPosition,
  b: FretboardPosition,
): number {
  if (a.string !== b.string) return 0;
  const step = Math.abs(a.fret - b.fret);
  if (step === 0 || step > 7) return 0;
  return FINGERING_WEIGHTS.sameString;
}

/** Штраф за переход на соседнюю октаву (активен при `allowOctaveShift`). */
export function octaveShiftCost(
  a: FretboardPosition,
  b: FretboardPosition,
): number {
  const distance = Math.abs(a.midi - b.midi);
  if (distance < 12) return 0;
  return FINGERING_WEIGHTS.octaveShift * (distance / 12);
}

/**
 * Штраф за высокую позицию.
 *
 * Играть на 15–20 ладах можно, но это верхняя позиция: её берут
 * осознанно, а не «чтобы дотянуться до ноты». Без этого штрафа солвер
 * охотно уводит руку вверх по грифу — нота звучит той же высоты,
 * а табулатура выглядит нелепо.
 */
export function highFretCost(
  position: FretboardPosition,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): number {
  const resolved = resolveFingeringOptions(options);
  if (position.fret <= resolved.comfortFret) return 0;
  return FINGERING_WEIGHTS.highFret * (position.fret - resolved.comfortFret);
}

/**
 * Стартовая стоимость первой ноты пути.
 *
 * Открытая струна и «родные» позиции получают бонус, лата в середине
 * грифа — небольшое притяжение. Без этой функции Витерби выбирал бы
 * первую ноту произвольно среди всех кандидатов.
 */
export function initialPositionCost(
  position: FretboardPosition,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): number {
  const resolved = resolveFingeringOptions(options);
  const openBonus = position.fret === 0 ? FINGERING_WEIGHTS.openString : 0;
  const preferredBonus = resolved.preferredPositions.includes(position.fret)
    ? FINGERING_WEIGHTS.preferredPosition
    : 0;
  const anchorPull = Math.abs(position.fret - ANCHOR_FRET) * 0.02;
  const highFret = highFretCost(position, options);
  return FINGERING_WEIGHTS.initialPosition * (openBonus + preferredBonus + anchorPull)
    + highFret;
}

/** Полная стоимость перехода между двумя позициями. */
export function transitionCost(
  a: FretboardPosition,
  b: FretboardPosition,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
  context: TransitionContext = {},
): number {
  return (
    handSpanCost(a, b, options)
    + positionJumpCost(a, b, options)
    + stringChangeCost(a, b, context)
    + openStringBonus(a, b)
    + preferredPositionBonus(a, b, options)
    + sameStringBonus(a, b)
    + octaveShiftCost(a, b)
    + highFretCost(b, options)
  );
}

/** Резолвит опции один раз для пачки вызовов. */
export function resolveCosts(options: FingeringOptions = DEFAULT_FINGERING_OPTIONS): ResolvedFingeringOptions {
  return resolveFingeringOptions(options);
}
