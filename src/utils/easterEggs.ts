export const SOLO_EASTER_EGG_IMAGE_URL = 'https://pbs.twimg.com/media/HXk9z7FXwAATP3l?format=jpg&name=large';
export const GSUS_EASTER_EGG_IMAGE_URL = 'https://avatanplus.com/files/resources/original/574efcf0359af1550c8c0a5c.png';

const EASTER_EGG_EVENT = 'fretlab:easter-egg';
const FRET_LAB_EASTER_EGG_SEQUENCE = ['am', 'dm', 'em', 'am'];

export interface EasterEggDisplay {
  imageUrl: string;
  durationMs: number;
  placement: 'center' | 'top-right';
  label: string;
}

export function showEasterEgg(display: EasterEggDisplay): void {
  window.dispatchEvent(new CustomEvent<EasterEggDisplay>(EASTER_EGG_EVENT, { detail: display }));
}

export function isFretLabEasterEggSequence(chords: string[]): boolean {
  return chords.length === FRET_LAB_EASTER_EGG_SEQUENCE.length
    && chords.every((chord, index) =>
      chord.replace(/\s+/g, '').toLowerCase() === FRET_LAB_EASTER_EGG_SEQUENCE[index],
    );
}

export function isGsusChordName(chordName: string): boolean {
  return /^gsus(?:2|4)?$/i.test(chordName.replace(/\s+/g, ''));
}

export function notifyChordSelected(chordName: string): void {
  if (!isGsusChordName(chordName)) return;

  showEasterEgg({
    imageUrl: GSUS_EASTER_EGG_IMAGE_URL,
    durationMs: 1000,
    placement: 'top-right',
    label: 'Gsus chord Easter egg',
  });
}

export function showSoloEasterEgg(): void {
  showEasterEgg({
    imageUrl: SOLO_EASTER_EGG_IMAGE_URL,
    durationMs: 4000,
    placement: 'center',
    label: 'FretLab Easter egg',
  });
}
