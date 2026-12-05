/**
 * Подписи техник для разборов и практики.
 *
 * Вынесены отдельно, потому что нужны и разделу соло, и блоку практики.
 */

import type { ArticulationKind } from '../../music/legendary/types.ts';

export const TECHNIQUE_LABELS: Record<ArticulationKind, { ru: string; en: string }> = {
  bend: { ru: 'Бенд', en: 'Bend' },
  release: { ru: 'Отпускание', en: 'Release' },
  vibrato: { ru: 'Вибрато', en: 'Vibrato' },
  slide: { ru: 'Слайд', en: 'Slide' },
  'hammer-on': { ru: 'Хаммер-он', en: 'Hammer-on' },
  'pull-off': { ru: 'Пул-офф', en: 'Pull-off' },
  legato: { ru: 'Легато', en: 'Legato' },
  tap: { ru: 'Тап', en: 'Tap' },
  harmonic: { ru: 'Гармоника', en: 'Harmonic' },
  'palm-mute': { ru: 'Палм-мьют', en: 'Palm mute' },
  staccato: { ru: 'Стаккато', en: 'Staccato' },
  accent: { ru: 'Акцент', en: 'Accent' },
  'let-ring': { ru: 'Ле-ринг', en: 'Let ring' },
};

/** Человекочитаемое название позиции: «7 лад, струна 1». */
export function positionLabel(string: number, fret: number): string {
  return `${fret}:${string}`;
}
