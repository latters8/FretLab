import type { GuitarTechnique } from '../types/song';

export interface GuitarPitchMotion {
  startFrequency: number;
  targetFrequency: number;
}

export function getGuitarPitchMotion(
  frequency: number,
  techniques: GuitarTechnique[],
): GuitarPitchMotion {
  const slide = techniques.find((item): item is Extract<GuitarTechnique, { type: 'slide' }> =>
    item.type === 'slide',
  );
  if (slide) {
    return {
      startFrequency: 440 * Math.pow(2, (slide.fromMidi - 69) / 12),
      targetFrequency: 440 * Math.pow(2, (slide.toMidi - 69) / 12),
    };
  }

  const bend = techniques.find((item): item is Extract<GuitarTechnique, { type: 'bend' }> =>
    item.type === 'bend',
  );
  return {
    startFrequency: frequency,
    targetFrequency: bend
      ? frequency * Math.pow(2, (bend.direction === 'up' ? bend.amount : -bend.amount) / 12)
      : frequency,
  };
}
