import { describe, expect, it } from 'vitest';
import { getGuitarPitchMotion } from './guitarPitchMotion';

describe('guitar pitch motion', () => {
  it('bends up from the written pitch', () => {
    const motion = getGuitarPitchMotion(440, [{ type: 'bend', amount: 2, direction: 'up' }]);

    expect(motion.startFrequency).toBe(440);
    expect(motion.targetFrequency).toBeCloseTo(493.88, 1);
  });

  it('bends down from the written pitch', () => {
    const motion = getGuitarPitchMotion(440, [{ type: 'bend', amount: 2, direction: 'down' }]);

    expect(motion.startFrequency).toBe(440);
    expect(motion.targetFrequency).toBeCloseTo(392, 0);
  });

  it('slides between the fretted pitches', () => {
    const motion = getGuitarPitchMotion(440, [{ type: 'slide', fromMidi: 60, toMidi: 64 }]);

    expect(motion.startFrequency).toBeCloseTo(261.63, 1);
    expect(motion.targetFrequency).toBeCloseTo(329.63, 1);
  });
});
