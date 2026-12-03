import { describe, expect, it } from 'vitest';
import { isFretLabEasterEggSequence, isGsusChordName } from './easterEggs';

describe('easter egg triggers', () => {
  it('recognizes the solo-generator progression in either case', () => {
    expect(isFretLabEasterEggSequence(['Am', 'Dm', 'Em', 'Am'])).toBe(true);
    expect(isFretLabEasterEggSequence(['Am', 'Dm', 'Em'])).toBe(false);
    expect(isFretLabEasterEggSequence(['Am', 'Dm', 'Gm', 'Am'])).toBe(false);
  });

  it('recognizes Gsus, Gsus2, and Gsus4 without matching other suspended chords', () => {
    expect(isGsusChordName('Gsus')).toBe(true);
    expect(isGsusChordName('Gsus2')).toBe(true);
    expect(isGsusChordName('Gsus4')).toBe(true);
    expect(isGsusChordName(' Gsus4 ')).toBe(true);
    expect(isGsusChordName('Csus4')).toBe(false);
  });
});
