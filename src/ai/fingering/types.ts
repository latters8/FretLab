import type { GuitarTechnique } from '../../types/song';

/**
 * Физическая позиция ноты на грифе.
 *
 * ⚠️ Конвенция репозитория: `string` 0 = высокая E, 5 = низкая E.
 */
export interface FretboardPosition {
  /** Индекс струны: 0 = высокая E, 5 = низкая E. */
  string: number;
  /** Абсолютный лад (с учётом капо). */
  fret: number;
  /** MIDI-нота, которая звучит в этой позиции. */
  midi: number;
}

/**
 * Нота на входе фингеринг-солвера.
 *
 * Соответствует `NoteEvent` из ТЗ: pitch — MIDI-нота, остальные поля
 * опициональны, чтобы солвер можно было применять к нотам любых
 * репозиторных типов (`LickNote`, `MelodyBeatEvent`).
 */
export interface FingeringNote {
  /** MIDI-нота (например, 60 = C4). */
  pitch: number;
  /** Начало в долях (опционально — используется только для контекста). */
  start?: number;
  /** Длительность в долях (опционально). */
  duration?: number;
  /** Сила удара 0..1 (опционально). */
  velocity?: number;
  /** Техники исполнения (опционально). */
  techniques?: GuitarTechnique[];
  /** Струна — заполняется солвером. */
  string?: number;
  /** Лад — заполняется солвером. */
  fret?: number;
  /** Позиция левой руки — заполняется солвером. */
  position?: number;
}

/** Контекст перехода между двумя соседними нотами. */
export interface TransitionContext {
  /** Переход звучит как легато (хаммер-он / пул-офф / слайд). */
  legato?: boolean;
}
