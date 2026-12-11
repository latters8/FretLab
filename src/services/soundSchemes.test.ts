import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SOUND_SCHEME_ID,
  SAMPLE_SETS,
  SOUND_SCHEMES,
  SOUND_SCHEME_STORAGE_KEY,
  getSoundScheme,
  readStoredSoundSchemeId,
  storeSoundSchemeId,
} from './soundSchemes';

/** Мини-хранилище вместо localStorage: в node-окружении его нет. */
const stubStorage = (initial: Record<string, string> = {}) => {
  const store = new Map<string, string>(Object.entries(initial));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
    clear: () => { store.clear(); },
  });
  return store;
};

/** MIDI-номер ноты из названия: «E2» → 40. */
const midiOf = (note: string): number => {
  const match = /^([A-G])(\d+)$/.exec(note);
  if (!match) throw new Error(`не разобрали ноту ${note}`);
  const pitchClasses = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  return (Number(match[2]) + 1) * 12 + pitchClasses.indexOf(match[1]);
};

describe('sound schemes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the current sounds as scheme #1', () => {
    const scheme = getSoundScheme('scheme-1');
    expect(scheme.guitar.folder).toBe('guitar');
    expect(scheme.chords.folder).toBe('guitar');
    expect(scheme.drums.folder).toBe('drums');
    expect(scheme.bass.folder).toBe('bass');
  });

  it('scheme #2 swaps in the electric guitar and keeps the drums', () => {
    const scheme = getSoundScheme('scheme-2');
    expect(scheme.guitar.folder).toBe('el.guitar neck');
    expect(scheme.chords.folder).toBe('el.guitar bridge');
    expect(scheme.drums.folder).toBe('drums');
    expect(scheme.bass.folder).toBe('bass');
  });

  it('keeps the bass the same in every scheme', () => {
    for (const scheme of SOUND_SCHEMES) {
      expect(scheme.bass).toBe(SAMPLE_SETS.bass);
    }
  });

  it('plays the same open strings on both guitars', () => {
    expect(SAMPLE_SETS.bridge.files).toEqual(SAMPLE_SETS.guitar.files);
  });

  it('covers the neck with the open strings and the twelfth fret', () => {
    // Открытые струны плюс двенадцатый лад — те же ноты на октаву выше.
    expect(Object.keys(SAMPLE_SETS.neck.files)).toEqual([
      'E2', 'A2', 'D3', 'G3', 'B3', 'E4',
      'E3', 'A3', 'D4', 'G4', 'B4', 'E5',
    ]);
  });

  it('keeps a real recording within a few semitones of every note', () => {
    // Между соседними записями не больше пяти полутонов: до любой ноты
    // диапазона E2–E5 образец не приходится растягивать по скорости больше
    // чем на два с половиной полутона.
    const midis = Object.keys(SAMPLE_SETS.neck.files)
      .map(note => midiOf(note))
      .sort((a, b) => a - b);
    expect(midis[0]).toBe(40);
    expect(midis[midis.length - 1]).toBe(76);
    for (let i = 1; i < midis.length; i += 1) {
      expect(midis[i] - midis[i - 1]).toBeLessThanOrEqual(5);
    }
  });

  it('shares the drum set between the schemes', () => {
    for (const scheme of SOUND_SCHEMES) {
      expect(scheme.drums).toBe(SAMPLE_SETS.drums);
    }
  });

  it('falls back to the default scheme for an unknown id', () => {
    expect(getSoundScheme('scheme-99')).toBe(SOUND_SCHEMES[0]);
    expect(getSoundScheme(null).id).toBe(DEFAULT_SOUND_SCHEME_ID);
    expect(getSoundScheme(undefined).id).toBe(DEFAULT_SOUND_SCHEME_ID);
  });

  it('remembers the selected scheme', () => {
    const store = stubStorage();
    expect(readStoredSoundSchemeId()).toBe(DEFAULT_SOUND_SCHEME_ID);

    storeSoundSchemeId('scheme-2');
    expect(store.get(SOUND_SCHEME_STORAGE_KEY)).toBe('scheme-2');
    expect(readStoredSoundSchemeId()).toBe('scheme-2');
  });

  it('ignores a stored scheme that does not exist', () => {
    stubStorage({ [SOUND_SCHEME_STORAGE_KEY]: 'scheme-99' });
    expect(readStoredSoundSchemeId()).toBe(DEFAULT_SOUND_SCHEME_ID);
  });

  it('survives a storage that throws', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('access denied'); },
      setItem: () => { throw new Error('access denied'); },
    });
    expect(readStoredSoundSchemeId()).toBe(DEFAULT_SOUND_SCHEME_ID);
    expect(() => storeSoundSchemeId('scheme-2')).not.toThrow();
  });

  it('points only to samples that exist on disk', () => {
    for (const set of Object.values(SAMPLE_SETS)) {
      for (const file of Object.values(set.files)) {
        const path = join('public', 'samples', set.folder, file);
        expect(existsSync(path), `нет файла ${path}`).toBe(true);
      }
    }
  });
});
