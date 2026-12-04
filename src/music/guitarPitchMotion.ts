import type { GuitarTechnique } from '../types/song';

export interface GuitarPitchMotion {
  startFrequency: number;
  targetFrequency: number;
  /**
   * Длительность подъёма высоты в секундах.
   *
   * Бенд тянут медленно (≈0.2–0.3 с), слайд — быстрее (≈0.1–0.15 с).
   * Раньше подъём занимал не больше 80 мс, и бенд звучал как мгновенный
   * «скок» вверх, а не как тянутая нота.
   */
  riseDuration: number;
  /**
   * Возвращать ли высоту к исходной к концу ноты.
   *
   * Так работает bend-and-release (`7b9r7` в табулатуре): тянем вверх,
   * держим и отпускаем обратно.
   */
  release: boolean;
}

const DEFAULT_RISE = 0.05;

/**
 * План движения высоты для ноты.
 *
 * @param frequency исходная высота ноты
 * @param techniques приёмы ноты
 * @param duration длительность ноты в секундах — по ней масштабируется подъём
 */
export function getGuitarPitchMotion(
  frequency: number,
  techniques: GuitarTechnique[],
  duration = 1,
): GuitarPitchMotion {
  const slide = techniques.find((item): item is Extract<GuitarTechnique, { type: 'slide' }> =>
    item.type === 'slide',
  );
  if (slide) {
    return {
      startFrequency: 440 * Math.pow(2, (slide.fromMidi - 69) / 12),
      targetFrequency: 440 * Math.pow(2, (slide.toMidi - 69) / 12),
      riseDuration: Math.min(0.14, Math.max(0.04, duration * 0.5)),
      release: false,
    };
  }

  const bend = techniques.find((item): item is Extract<GuitarTechnique, { type: 'bend' }> =>
    item.type === 'bend',
  );
  if (bend) {
    return {
      startFrequency: frequency,
      targetFrequency: frequency * Math.pow(2, (bend.direction === 'up' ? bend.amount : -bend.amount) / 12),
      // Тянуть bend-and-release нужно так, чтобы тяга успела прозвучать,
      // но нота не должна «зависнуть» на верхней ноте.
      riseDuration: Math.min(0.3, Math.max(0.12, duration * 0.55)),
      release: true,
    };
  }

  return {
    startFrequency: frequency,
    targetFrequency: frequency,
    riseDuration: Math.min(DEFAULT_RISE, Math.max(0.01, duration * 0.3)),
    release: false,
  };
}
