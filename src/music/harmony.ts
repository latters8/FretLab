const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function noteIndex(note: string): number {
  const clean = note.replace(/[^A-Gb#]/gi, '').replace(/Bb/gi, 'A#');
  return NOTE_NAMES.indexOf(clean);
}

export function isChordTone(pitch: string, chordNotes: string[]): boolean {
  const index = noteIndex(pitch);
  return chordNotes.some(chordPitch => noteIndex(chordPitch) === index);
}

export function chordNotes(root: string, quality: 'major' | 'minor' | 'dominant' | 'diminished' = 'major'): string[] {
  const rootIndex = noteIndex(root);
  if (rootIndex < 0) return [];

  const intervals = quality === 'minor'
    ? [0, 3, 7]
    : quality === 'dominant'
      ? [0, 4, 7, 10]
      : quality === 'diminished'
        ? [0, 3, 6]
        : [0, 4, 7];

  return intervals.map(interval => NOTE_NAMES[(rootIndex + interval) % 12]);
}

export function nearestChordTone(pitch: string, chordNotes: string[]): string {
  const pitchIndex = noteIndex(pitch);
  if (pitchIndex < 0 || chordNotes.length === 0) return pitch;

  return chordNotes.reduce((nearest, candidate) => {
    const candidateIndex = noteIndex(candidate);
    const nearestIndex = noteIndex(nearest);
    const distance = (candidateIndex - pitchIndex + 12) % 12;
    const nearestDistance = (nearestIndex - pitchIndex + 12) % 12;
    return distance < nearestDistance ? candidate : nearest;
  });
}
