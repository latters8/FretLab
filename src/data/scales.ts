export type ScaleFamily =
  | 'foundation'
  | 'major-modes'
  | 'melodic-minor'
  | 'harmonic-minor'
  | 'symmetric'
  | 'world'
  | 'bebop'
  | 'arpeggio';

export type ScaleMood = 'bright' | 'dark' | 'tense' | 'neutral';

export interface ScaleDefinition {
  id: string;
  name: string;
  family: ScaleFamily;
  intervals: number[];
  mood: ScaleMood;
  difficulty: 1 | 2 | 3 | 4 | 5;
  commonUse: string;
  recommendedChords: string[];
  pentatonic?: boolean;
}

export const SCALE_FAMILIES: { id: ScaleFamily; en: string; ru: string }[] = [
  { id: 'foundation', en: 'Foundation', ru: 'Основа' },
  { id: 'major-modes', en: 'Modes of the Major Scale', ru: 'Лады мажора' },
  { id: 'melodic-minor', en: 'Melodic Minor Modes', ru: 'Мелодический минор и лады' },
  { id: 'harmonic-minor', en: 'Harmonic Minor Modes', ru: 'Гармонический минор и лады' },
  { id: 'symmetric', en: 'Symmetric', ru: 'Симметричные' },
  { id: 'world', en: 'World & Exotic', ru: 'Экзотические и мировые' },
  { id: 'bebop', en: 'Bebop', ru: 'Бибоп' },
  { id: 'arpeggio', en: 'Arpeggios', ru: 'Арпеджио' },
];

export const SCALES: ScaleDefinition[] = [
  { id: 'major', name: 'Major / Ionian', family: 'foundation', intervals: [0, 2, 4, 5, 7, 9, 11], mood: 'bright', difficulty: 1, commonUse: 'Major-key melodies and harmony', recommendedChords: ['maj7', '6'], pentatonic: false },
  { id: 'minor', name: 'Natural Minor / Aeolian', family: 'foundation', intervals: [0, 2, 3, 5, 7, 8, 10], mood: 'dark', difficulty: 1, commonUse: 'Minor-key rock and pop', recommendedChords: ['m7', 'm'], pentatonic: false },
  { id: 'major-pentatonic', name: 'Major Pentatonic', family: 'foundation', intervals: [0, 2, 4, 7, 9], mood: 'bright', difficulty: 1, commonUse: 'Major-key melodies and country', recommendedChords: ['maj7', '6'], pentatonic: true },
  { id: 'pentatonic', name: 'Minor Pentatonic', family: 'foundation', intervals: [0, 3, 5, 7, 10], mood: 'dark', difficulty: 1, commonUse: 'Blues and rock soloing', recommendedChords: ['m7', '7'], pentatonic: true },
  { id: 'blues', name: 'Minor Blues', family: 'foundation', intervals: [0, 3, 5, 6, 7, 10], mood: 'tense', difficulty: 1, commonUse: 'Blues-rock with a passing blue note', recommendedChords: ['m7', '7'], pentatonic: false },
  { id: 'major-blues', name: 'Major Blues', family: 'foundation', intervals: [0, 2, 3, 4, 7, 9], mood: 'bright', difficulty: 2, commonUse: 'Major blues and country', recommendedChords: ['7', '6'], pentatonic: false },
  { id: 'dorian', name: 'Dorian', family: 'major-modes', intervals: [0, 2, 3, 5, 7, 9, 10], mood: 'neutral', difficulty: 2, commonUse: 'Minor grooves and funk', recommendedChords: ['m7'] },
  { id: 'phrygian', name: 'Phrygian', family: 'major-modes', intervals: [0, 1, 3, 5, 7, 8, 10], mood: 'dark', difficulty: 2, commonUse: 'Metal and Spanish-flavoured minor riffs', recommendedChords: ['m', 'm7'] },
  { id: 'lydian', name: 'Lydian', family: 'major-modes', intervals: [0, 2, 4, 6, 7, 9, 11], mood: 'bright', difficulty: 2, commonUse: 'Dreamy major harmony', recommendedChords: ['maj7'] },
  { id: 'mixolydian', name: 'Mixolydian', family: 'major-modes', intervals: [0, 2, 4, 5, 7, 9, 10], mood: 'bright', difficulty: 2, commonUse: 'Dominant chords, blues and rock', recommendedChords: ['7', '9'] },
  { id: 'aeolian', name: 'Aeolian', family: 'major-modes', intervals: [0, 2, 3, 5, 7, 8, 10], mood: 'dark', difficulty: 2, commonUse: 'Natural minor harmony', recommendedChords: ['m7'] },
  { id: 'locrian', name: 'Locrian', family: 'major-modes', intervals: [0, 1, 3, 5, 6, 8, 10], mood: 'tense', difficulty: 3, commonUse: 'Half-diminished chords', recommendedChords: ['m7b5'] },
  { id: 'ionian', name: 'Ionian', family: 'major-modes', intervals: [0, 2, 4, 5, 7, 9, 11], mood: 'bright', difficulty: 1, commonUse: 'Major-key melodies and harmony', recommendedChords: ['maj7'] },
  { id: 'melodic_minor', name: 'Melodic Minor', family: 'melodic-minor', intervals: [0, 2, 3, 5, 7, 9, 11], mood: 'neutral', difficulty: 3, commonUse: 'Minor-major harmony and modern jazz', recommendedChords: ['mMaj7'] },
  { id: 'dorian-b2', name: 'Dorian b2', family: 'melodic-minor', intervals: [0, 1, 3, 5, 7, 9, 10], mood: 'dark', difficulty: 4, commonUse: 'Minor chords with a Phrygian colour', recommendedChords: ['m7'] },
  { id: 'lydian-augmented', name: 'Lydian Augmented', family: 'melodic-minor', intervals: [0, 2, 4, 6, 8, 9, 11], mood: 'bright', difficulty: 4, commonUse: 'Major chords with a raised fifth', recommendedChords: ['maj7#5'] },
  { id: 'lydian-dominant', name: 'Lydian Dominant', family: 'melodic-minor', intervals: [0, 2, 4, 6, 7, 9, 10], mood: 'tense', difficulty: 4, commonUse: 'Dominant chords with a #11', recommendedChords: ['7', '7#11'] },
  { id: 'mixolydian-b6', name: 'Mixolydian b6', family: 'melodic-minor', intervals: [0, 2, 4, 5, 7, 8, 10], mood: 'neutral', difficulty: 4, commonUse: 'Dominant chords in minor-key contexts', recommendedChords: ['7'] },
  { id: 'locrian-sharp2', name: 'Locrian #2', family: 'melodic-minor', intervals: [0, 2, 3, 5, 6, 8, 10], mood: 'tense', difficulty: 4, commonUse: 'A softer sound over half-diminished chords', recommendedChords: ['m7b5'] },
  { id: 'altered', name: 'Altered', family: 'melodic-minor', intervals: [0, 1, 3, 4, 6, 8, 10], mood: 'tense', difficulty: 5, commonUse: 'Strongly altered dominant chords', recommendedChords: ['7alt'] },
  { id: 'harmonic_minor', name: 'Harmonic Minor', family: 'harmonic-minor', intervals: [0, 2, 3, 5, 7, 8, 11], mood: 'dark', difficulty: 2, commonUse: 'Minor keys with a leading tone', recommendedChords: ['mMaj7', 'm'] },
  { id: 'phrygian-dominant', name: 'Phrygian Dominant', family: 'harmonic-minor', intervals: [0, 1, 4, 5, 7, 8, 10], mood: 'tense', difficulty: 3, commonUse: 'Dominant chords with a Spanish colour', recommendedChords: ['7'] },
  { id: 'lydian-sharp2', name: 'Lydian #2', family: 'harmonic-minor', intervals: [0, 3, 4, 6, 7, 9, 11], mood: 'bright', difficulty: 4, commonUse: 'Major harmony with a raised second', recommendedChords: ['maj7'] },
  { id: 'harmonic-major', name: 'Harmonic Major', family: 'harmonic-minor', intervals: [0, 2, 4, 5, 7, 8, 11], mood: 'neutral', difficulty: 3, commonUse: 'Major harmony with a lowered sixth', recommendedChords: ['maj7'] },
  { id: 'ukrainian-dorian', name: 'Ukrainian Dorian', family: 'harmonic-minor', intervals: [0, 2, 3, 6, 7, 9, 10], mood: 'tense', difficulty: 4, commonUse: 'Minor grooves with a raised fourth', recommendedChords: ['m7'] },
  { id: 'whole-tone', name: 'Whole Tone', family: 'symmetric', intervals: [0, 2, 4, 6, 8, 10], mood: 'tense', difficulty: 3, commonUse: 'Augmented and whole-tone dominant sounds', recommendedChords: ['7#5', 'aug'] },
  { id: 'diminished-half-whole', name: 'Diminished Half-Whole', family: 'symmetric', intervals: [0, 1, 3, 4, 6, 7, 9, 10], mood: 'tense', difficulty: 4, commonUse: 'Dominant chords with b9 and #9', recommendedChords: ['7b9', 'dim7'] },
  { id: 'diminished-whole-half', name: 'Diminished Whole-Half', family: 'symmetric', intervals: [0, 2, 3, 5, 6, 8, 9, 11], mood: 'tense', difficulty: 4, commonUse: 'Diminished seventh chords', recommendedChords: ['dim7'] },
  { id: 'augmented', name: 'Augmented', family: 'symmetric', intervals: [0, 3, 4, 7, 8, 11], mood: 'tense', difficulty: 4, commonUse: 'Augmented triads and symmetrical lines', recommendedChords: ['aug', 'maj7#5'] },
  { id: 'hijaz', name: 'Hijaz', family: 'world', intervals: [0, 1, 4, 5, 7, 8, 10], mood: 'tense', difficulty: 3, commonUse: 'Middle Eastern melodic colour', recommendedChords: ['7'] },
  { id: 'hirajoshi', name: 'Hirajoshi', family: 'world', intervals: [0, 2, 3, 7, 8], mood: 'dark', difficulty: 3, commonUse: 'Japanese pentatonic melodies', recommendedChords: ['m'] , pentatonic: true },
  { id: 'in-sen', name: 'In Sen', family: 'world', intervals: [0, 1, 5, 7, 10], mood: 'dark', difficulty: 3, commonUse: 'Japanese pentatonic melodies', recommendedChords: ['m'], pentatonic: true },
  { id: 'hungarian-minor', name: 'Hungarian Minor', family: 'world', intervals: [0, 2, 3, 6, 7, 8, 11], mood: 'tense', difficulty: 4, commonUse: 'Eastern European and metal colours', recommendedChords: ['m', 'mMaj7'] },
  { id: 'persian', name: 'Persian', family: 'world', intervals: [0, 1, 4, 5, 6, 8, 11], mood: 'tense', difficulty: 4, commonUse: 'Dramatic altered tonal colour', recommendedChords: ['7', 'dim'] },
  { id: 'egyptian', name: 'Egyptian', family: 'world', intervals: [0, 2, 5, 7, 10], mood: 'neutral', difficulty: 2, commonUse: 'Open fifth-based pentatonic lines', recommendedChords: ['sus4'], pentatonic: true },
  { id: 'bebop-dominant', name: 'Bebop Dominant', family: 'bebop', intervals: [0, 2, 4, 5, 7, 9, 10, 11], mood: 'neutral', difficulty: 4, commonUse: 'Dominant lines with a passing major seventh', recommendedChords: ['7'] },
  { id: 'bebop-major', name: 'Bebop Major', family: 'bebop', intervals: [0, 2, 4, 5, 7, 8, 9, 11], mood: 'bright', difficulty: 4, commonUse: 'Major lines with a chromatic passing tone', recommendedChords: ['maj7'] },
  { id: 'bebop-minor', name: 'Bebop Minor', family: 'bebop', intervals: [0, 2, 3, 4, 5, 7, 9, 10], mood: 'dark', difficulty: 4, commonUse: 'Minor lines with a chromatic passing tone', recommendedChords: ['m7'] },
  { id: 'maj7_arp', name: 'Major 7 Arpeggio', family: 'arpeggio', intervals: [0, 4, 7, 11], mood: 'bright', difficulty: 2, commonUse: 'Outline major seventh chords', recommendedChords: ['maj7'] },
  { id: 'min7_arp', name: 'Minor 7 Arpeggio', family: 'arpeggio', intervals: [0, 3, 7, 10], mood: 'dark', difficulty: 2, commonUse: 'Outline minor seventh chords', recommendedChords: ['m7'] },
  { id: 'dom7_arp', name: 'Dominant 7 Arpeggio', family: 'arpeggio', intervals: [0, 4, 7, 10], mood: 'neutral', difficulty: 2, commonUse: 'Outline dominant seventh chords', recommendedChords: ['7'] },
  { id: 'dom9_arp', name: 'Dominant 9 Arpeggio', family: 'arpeggio', intervals: [0, 2, 4, 7, 10], mood: 'neutral', difficulty: 3, commonUse: 'Outline dominant ninth chords', recommendedChords: ['9'] },
];

export const LEGACY_SCALE_IDS: Record<string, string> = {
  major: 'major',
  minor: 'minor',
  aeolian: 'aeolian',
  harmonic_minor: 'harmonic_minor',
  melodic_minor: 'melodic_minor',
  pentatonic: 'pentatonic',
  blues: 'blues',
  dorian: 'dorian',
  phrygian: 'phrygian',
  lydian: 'lydian',
  mixolydian: 'mixolydian',
  locrian: 'locrian',
  altered: 'altered',
};

export const getScaleById = (id: string): ScaleDefinition => {
  const scale = SCALES.find(definition => definition.id === id);
  if (!scale) throw new RangeError(`Unknown scale: ${id}`);
  return scale;
};
