import type { ChordDefinition } from './chordLibrary';

export type ChordTypeFamily =
  | 'triad'
  | 'seventh'
  | 'extended'
  | 'add'
  | 'suspended'
  | 'special'
  | 'legacy';

export interface ChordTypeDefinition {
  id: string;
  suffix: string;
  label: string;
  family: ChordTypeFamily;
  intervals: number[];
  quality: ChordDefinition['quality'];
  difficulty: 1 | 2 | 3 | 4 | 5;
  commonUse: string;
  recommendedScales: string[];
  aliases?: string[];
  canonical?: boolean;
}

const canonicalType = (
  id: string,
  suffix: string,
  label: string,
  family: Exclude<ChordTypeFamily, 'legacy'>,
  intervals: number[],
  quality: ChordDefinition['quality'],
  difficulty: ChordTypeDefinition['difficulty'],
  commonUse: string,
  recommendedScales: string[],
  aliases?: string[],
): ChordTypeDefinition => ({
  id, suffix, label, family, intervals, quality, difficulty, commonUse,
  recommendedScales, aliases, canonical: true,
});

const legacyType = (
  id: string,
  suffix: string,
  label: string,
  intervals: number[],
  quality: ChordDefinition['quality'],
): ChordTypeDefinition => ({
  id,
  suffix,
  label,
  family: 'legacy',
  intervals,
  quality,
  difficulty: 3,
  commonUse: 'Existing FretLab chord type',
  recommendedScales: [],
});

export const CHORD_TYPES: ChordTypeDefinition[] = [
  canonicalType('major', '', 'Major', 'triad', [0, 4, 7], 'major', 1, 'Pop, rock, and folk', ['major'], ['maj']),
  canonicalType('minor', 'm', 'Minor', 'triad', [0, 3, 7], 'minor', 1, 'Rock, pop, and ballads', ['minor'], ['min']),
  canonicalType('diminished', 'dim', 'Diminished', 'triad', [0, 3, 6], 'diminished', 2, 'Passing harmony and tension', ['locrian'], ['°']),
  canonicalType('augmented', 'aug', 'Augmented', 'triad', [0, 4, 8], 'augmented', 3, 'Chromatic transitions', ['whole-tone'], ['+']),
  canonicalType('sus2', 'sus2', 'Sus2', 'triad', [0, 2, 7], 'suspended', 1, 'Open rock and pop voicings', ['major']),
  canonicalType('sus4', 'sus4', 'Sus4', 'triad', [0, 5, 7], 'suspended', 1, 'Rock suspensions and resolutions', ['major']),
  canonicalType('power', '5', 'Power chord', 'triad', [0, 7], 'major', 1, 'Rock and metal riffs', ['minor', 'mixolydian']),

  canonicalType('maj7', 'maj7', 'Major 7', 'seventh', [0, 4, 7, 11], 'major', 2, 'Jazz, neo-soul, and pop', ['major', 'lydian']),
  canonicalType('m7', 'm7', 'Minor 7', 'seventh', [0, 3, 7, 10], 'minor', 2, 'Dorian, funk, and jazz', ['dorian', 'minor']),
  canonicalType('dominant7', '7', 'Dominant 7', 'seventh', [0, 4, 7, 10], 'dominant', 2, 'Blues and dominant harmony', ['mixolydian', 'blues']),
  canonicalType('halfDiminished', 'm7b5', 'Half-diminished', 'seventh', [0, 3, 6, 10], 'diminished', 3, 'Minor ii–V progressions', ['locrian']),
  canonicalType('dim7', 'dim7', 'Diminished 7', 'seventh', [0, 3, 6, 9], 'diminished', 3, 'Chromatic passing chords', ['diminished-whole-half']),
  canonicalType('minorMajor7', 'mMaj7', 'Minor-major 7', 'seventh', [0, 3, 7, 11], 'minor', 4, 'Harmonic minor and film harmony', ['harmonic_minor'], ['m(maj7)']),
  canonicalType('dominantSus4', '7sus4', '7sus4', 'seventh', [0, 5, 7, 10], 'suspended', 2, 'Modal rock and dominant sus', ['mixolydian']),
  canonicalType('augmented7', 'aug7', 'Augmented 7', 'seventh', [0, 4, 8, 10], 'augmented', 4, 'Altered dominant harmony', ['altered']),
  canonicalType('major7Sharp5', 'maj7#5', 'Major 7#5', 'seventh', [0, 4, 8, 11], 'augmented', 4, 'Lydian augmented harmony', ['lydian-augmented']),
  canonicalType('dominantFlat5', '7b5', 'Dominant 7b5', 'seventh', [0, 4, 6, 10], 'dominant', 4, 'Altered dominant with a lowered fifth', ['altered']),
  canonicalType('dominantSharp5', '7#5', 'Dominant 7#5', 'seventh', [0, 4, 8, 10], 'dominant', 4, 'Augmented dominant harmony', ['whole-tone', 'altered']),

  canonicalType('dominant9', '9', 'Dominant 9', 'extended', [0, 4, 7, 10, 14], 'dominant', 3, 'Blues, funk, and jazz', ['mixolydian']),
  canonicalType('major9', 'maj9', 'Major 9', 'extended', [0, 4, 7, 11, 14], 'major', 3, 'Neo-soul and jazz', ['major', 'lydian']),
  canonicalType('minor9', 'm9', 'Minor 9', 'extended', [0, 3, 7, 10, 14], 'minor', 3, 'Neo-soul and Dorian harmony', ['dorian']),
  canonicalType('dominant11', '11', 'Dominant 11', 'extended', [0, 4, 7, 10, 14, 17], 'dominant', 4, 'Modal and jazz harmony', ['mixolydian']),
  canonicalType('minor11', 'm11', 'Minor 11', 'extended', [0, 3, 7, 10, 14, 17], 'minor', 4, 'Modal jazz and neo-soul', ['dorian']),
  canonicalType('dominant13', '13', 'Dominant 13', 'extended', [0, 4, 7, 10, 21], 'dominant', 4, 'Jazz and funk', ['mixolydian']),
  canonicalType('major13', 'maj13', 'Major 13', 'extended', [0, 4, 7, 11, 14, 21], 'major', 5, 'Extended major harmony', ['major', 'lydian']),
  canonicalType('majorLydian9Sharp11', 'maj9#11', 'Major 9 #11', 'extended', [0, 4, 7, 11, 14, 18], 'major', 4, 'Lydian major harmony', ['lydian']),
  canonicalType('minor13', 'm13', 'Minor 13', 'extended', [0, 3, 7, 10, 14, 21], 'minor', 5, 'Extended minor harmony', ['dorian']),
  canonicalType('sixNine', '6/9', '6/9', 'extended', [0, 4, 7, 9, 14], 'major', 3, 'Jazz, soul, and pop', ['major', 'lydian']),
  canonicalType('dominantFlat9', '7b9', '7b9', 'extended', [0, 4, 7, 10, 13], 'dominant', 4, 'Phrygian dominant cadence', ['phrygian-dominant']),
  canonicalType('dominantSharp9', '7#9', '7#9 (Hendrix)', 'extended', [0, 4, 7, 10, 15], 'dominant', 4, 'Blues-rock and altered dominant', ['mixolydian', 'blues']),
  canonicalType('dominantSharp11', '7#11', '7#11', 'extended', [0, 4, 7, 10, 18], 'dominant', 4, 'Lydian dominant harmony', ['lydian-dominant']),
  canonicalType('dominantFlat13', '7b13', '7b13', 'extended', [0, 4, 7, 10, 20], 'dominant', 4, 'Altered dominant harmony', ['altered']),
  canonicalType('dominantAltered', '7alt', '7alt', 'extended', [0, 4, 10, 13, 15, 20], 'dominant', 5, 'Altered dominant cadence', ['altered']),

  canonicalType('add9', 'add9', 'Add 9', 'add', [0, 4, 7, 14], 'major', 2, 'Pop, indie, and rock', ['major']),
  canonicalType('add11', 'add11', 'Add 11', 'add', [0, 4, 7, 17], 'major', 3, 'Open pop and ambient voicings', ['major', 'lydian']),
  canonicalType('minorAdd9', 'madd9', 'Minor add 9', 'add', [0, 3, 7, 14], 'minor', 2, 'Indie and cinematic harmony', ['minor']),
  canonicalType('sixAddNine', '6add9', '6 add 9', 'add', [0, 4, 7, 9, 14], 'major', 3, 'Soul and pop', ['major']),

  canonicalType('dominantSus2', '7sus2', '7sus2', 'suspended', [0, 2, 7, 10], 'suspended', 3, 'Modal jazz and rock', ['mixolydian']),
  canonicalType('nineSus4', '9sus4', '9sus4', 'suspended', [0, 5, 7, 10, 14], 'suspended', 3, 'Modal dominant harmony', ['mixolydian']),
  canonicalType('thirteenSus4', '13sus4', '13sus4', 'suspended', [0, 5, 7, 10, 14, 21], 'suspended', 5, 'Extended modal dominant', ['mixolydian']),

  canonicalType('dominantSharp5Sharp9', '7#5#9', '7#5#9', 'special', [0, 4, 8, 10, 15], 'dominant', 5, 'Hendrix-style altered dominant', ['altered']),
  canonicalType('minorMajor9', 'm(maj9)', 'm(maj9)', 'special', [0, 3, 7, 11, 14], 'minor', 5, 'Melodic and harmonic minor', ['melodic_minor', 'harmonic_minor']),
  canonicalType('diminishedMajor7', 'dim(maj7)', 'dim(maj7)', 'special', [0, 3, 6, 11], 'diminished', 5, 'Chromatic and cinematic harmony', ['diminished-whole-half']),

  legacyType('legacyMajor11', 'maj11', 'maj11', [0, 4, 7, 11, 14, 17], 'major'),
  legacyType('legacyMajorFlat9', 'maj7b9', 'maj7b9', [0, 4, 7, 11, 13], 'major'),
  legacyType('legacyMinorFlat9', 'm7b9', 'm7b9', [0, 3, 7, 10, 13], 'minor'),
  legacyType('legacyMinorFlat5Nine', 'm9b5', 'm9b5', [0, 3, 6, 10, 14], 'diminished'),
  legacyType('legacyMinorHalfDimFlat9', 'm7b5b9', 'm7b5b9', [0, 3, 6, 10, 13], 'diminished'),
  legacyType('legacyMinorHalfDim11', 'm11b5', 'm11b5', [0, 3, 6, 10, 14, 17], 'diminished'),
  legacyType('legacySix', '6', '6', [0, 4, 7, 9], 'major'),
  legacyType('legacyMinorSix', 'm6', 'm6', [0, 3, 7, 9], 'minor'),
];

export const CANONICAL_CHORD_TYPES = CHORD_TYPES.filter(type => type.canonical);

export function getChordTypeDefinition(typeOrSuffix: string): ChordTypeDefinition | undefined {
  const normalized = typeOrSuffix.toLowerCase();
  return CHORD_TYPES.find(type =>
    type.id.toLowerCase() === normalized ||
    type.suffix.toLowerCase() === normalized ||
    type.aliases?.some(alias => alias.toLowerCase() === normalized),
  );
}
