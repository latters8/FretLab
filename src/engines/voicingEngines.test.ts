import { describe, expect, it } from 'vitest';
import { CANONICAL_CHORD_TYPES } from '../data/chordTypes';
import { assignFingering } from './FingeringEngine';
import { generateVoicings } from './VoicingGenerator';
import { getVoiceLeadingDistance, orderVoicingsByVoiceLeading } from './VoiceLeadingEngine';
import { validateTensions } from './TensionEngine';
import { getChordIntervals } from '../utils/chordMath';
import { CHORD_DB, deduplicateVoicings, generateMovableBarreVoicings } from '../services/ChordDatabase';

describe('chord voicing engines', () => {
  it('generates at least five canonical chord shapes in under 100 ms per type', () => {
    expect(CANONICAL_CHORD_TYPES).toHaveLength(43);
    const failures: string[] = [];

    CANONICAL_CHORD_TYPES.forEach(type => {
      const start = performance.now();
      const voicings = generateVoicings(`C${type.suffix}`);
      const elapsed = performance.now() - start;
      if (voicings.length < 5 || elapsed >= 100) {
        failures.push(`${type.id}: ${voicings.length} voicings in ${elapsed.toFixed(1)} ms`);
      }
    });

    expect(failures).toEqual([]);
  });

  it('finds four playable C major seventh inversions and drop voicings', () => {
    const voicings = generateVoicings('Cmaj7');
    const inversions = voicings.filter(voicing => voicing.label.startsWith('Inversion'));
    const drops = voicings.filter(voicing => voicing.family === 'drop');

    expect(inversions).toHaveLength(4);
    expect(inversions.map(voicing => voicing.bassNote).sort()).toEqual(['B', 'C', 'E', 'G']);
    expect(drops.length).toBeGreaterThan(0);
    expect(drops.every(voicing => voicing.notes.length <= 6 && voicing.fretSpan <= 5)).toBe(true);
  });

  it('creates alternative playable shapes on the requested string group and position', () => {
    const voicings = generateVoicings({ root: 'C', type: 'maj7' }, { stringGroup: '5-4-3-2', position: 5 });

    expect(voicings.length).toBeGreaterThan(0);
    expect(voicings.every(voicing => voicing.stringGroup === '5-4-3-2' && voicing.position === 5)).toBe(true);
  });

  it('does not assign a barre across non-adjacent strings', () => {
    const result = assignFingering([3, 3, 3, null, 3, null]);
    expect(result.barre?.strings).toEqual([0, 1, 2]);
  });

  it('uses finger 1 for barre and assigns remaining fingers 2-4 in fret order', () => {
    const openC = assignFingering(['x', 3, 2, 0, 1, 0]);
    expect(openC.fingers).toEqual([0, 3, 2, 0, 1, 0]);
    expect(openC.barre).toBeUndefined();

    const fMajor = assignFingering([1, 3, 3, 2, 1, 1]);
    expect(fMajor.barre?.strings).toEqual([0, 1, 2, 3, 4, 5]);
    expect(fMajor.fingers).toEqual([1, 3, 4, 2, 1, 1]);
  });

  it('creates distinct movable E- and A-shape barre voicings for C minor', () => {
    const voicings = generateMovableBarreVoicings('Cm');
    const eShape = voicings.find(voicing => voicing.name.startsWith('E-shape'));
    const aShape = voicings.find(voicing => voicing.name.startsWith('A-shape'));

    expect(eShape?.frets).toEqual([8, 10, 10, 8, 8, 8]);
    expect(aShape?.frets).toEqual(['x', 3, 5, 5, 4, 3]);
    expect(new Set(voicings.map(voicing => voicing.frets.join('-'))).size).toBe(voicings.length);

    const aShapeFingering = assignFingering(aShape!.frets);
    expect(aShapeFingering.barre?.strings).toEqual([1, 2, 3, 4, 5]);
    expect(aShapeFingering.playable).toBe(true);
  });

  it('does not repeat fret layouts across generated voicing families', () => {
    const deduplicated = deduplicateVoicings([
      { id: 'open', frets: ['x', 3, 5, 5, 4, 3] },
      { id: 'generated-duplicate', frets: ['x', 3, 5, 5, 4, 3] },
      { id: 'alternate', frets: [8, 10, 10, 8, 8, 8] },
    ]);

    expect(deduplicated.map(voicing => voicing.id)).toEqual(['open', 'alternate']);
  });

  it('rejects incompatible tensions and accepts root-qualified chord names', () => {
    expect(validateTensions('Cmaj7', ['11']).allowed).toEqual([]);
    expect(validateTensions('maj7', ['9']).allowed).toEqual(['9']);
  });

  it('keeps altered dominant chord intervals and voicings distinct', () => {
    const names = ['C7', 'C7b5', 'C7#5', 'C7b9', 'C7#9', 'C7#11', 'C7b13', 'C7alt'];
    const intervalSignatures = names.map(name => getChordIntervals(name).join('-'));

    expect(new Set(intervalSignatures).size).toBe(names.length);
    expect(getChordIntervals('C7b5')).toEqual([0, 4, 6, 10]);
    expect(getChordIntervals('C7#5')).toEqual([0, 4, 8, 10]);

    const voicingSignatures = names.map(name =>
      generateVoicings(name).map(voicing => voicing.frets.join('-')).sort().join('|'),
    );
    expect(voicingSignatures[1]).not.toBe(voicingSignatures[2]);
  });

  it('keeps Lydian major 9 sharp 11 and major 13 voicings distinct', () => {
    expect(getChordIntervals('Cmaj9#11')).toEqual([0, 4, 7, 11, 14, 18]);
    expect(getChordIntervals('Cmaj13')).toEqual([0, 4, 7, 11, 14, 21]);

    const lydian = generateVoicings('Cmaj9#11')
      .map(voicing => voicing.frets.join('-'))
      .sort();
    const major13 = generateVoicings('Cmaj13')
      .map(voicing => voicing.frets.join('-'))
      .sort();

    expect(lydian.join('|')).not.toBe(major13.join('|'));
  });

  it('uses exact open voicings for popular C, A, D, E, G, and F chords', () => {
    expect(CHORD_DB.C.map(voicing => voicing.frets.join('-'))).toContain('x-3-2-0-1-0');
    expect(CHORD_DB.Cmaj7.map(voicing => voicing.frets.join('-'))).toContain('x-3-2-0-0-0');
    expect(CHORD_DB.C7.map(voicing => voicing.frets.join('-'))).toContain('x-3-2-3-1-0');
    expect(CHORD_DB.F.map(voicing => voicing.frets.join('-'))).toContain('1-3-3-2-1-1');
    expect(CHORD_DB.D.map(voicing => voicing.frets.join('-'))).toContain('x-x-0-2-3-2');
    expect(CHORD_DB.E.map(voicing => voicing.frets.join('-'))).toContain('0-2-2-1-0-0');
  });

  it('keeps dominant 11 and 13 open shell voicings distinct', () => {
    expect(getChordIntervals('C11')).toEqual([0, 4, 7, 10, 14, 17]);
    expect(getChordIntervals('C13')).toEqual([0, 4, 7, 10, 21]);
    expect(CHORD_DB.C11[0].frets.join('-')).toBe('x-3-5-3-3-1');
    expect(CHORD_DB.C13[0].frets.join('-')).toBe('x-3-2-3-5-3');
  });

  it('orders voicings by minimum pitch movement', () => {
    const [first, second, third] = generateVoicings('Cmaj7');
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(third).toBeDefined();

    const expected = [second, third].sort((left, right) =>
      getVoiceLeadingDistance(first, left) - getVoiceLeadingDistance(first, right),
    )[0];
    const ordered = orderVoicingsByVoiceLeading([third, second], first);

    expect(ordered[0].id).toBe(expected.id);
    expect(ordered[0].maxMovement).toBeGreaterThanOrEqual(0);
  });
});
