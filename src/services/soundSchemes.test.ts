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

  it('scheme #2 swaps in the electric guitar and the second drum set', () => {
    const scheme = getSoundScheme('scheme-2');
    expect(scheme.guitar.folder).toBe('el.guitar neck');
    expect(scheme.chords.folder).toBe('el.guitar bridge');
    expect(scheme.drums.folder).toBe('drums 2');
    expect(scheme.bass.folder).toBe('bass');
  });

  it('keeps the bass the same in every scheme', () => {
    for (const scheme of SOUND_SCHEMES) {
      expect(scheme.bass).toBe(SAMPLE_SETS.bass);
    }
  });

  it('plays the same notes on both guitars', () => {
    expect(SAMPLE_SETS.neck.files).toEqual(SAMPLE_SETS.guitar.files);
    expect(SAMPLE_SETS.bridge.files).toEqual(SAMPLE_SETS.guitar.files);
  });

  it('takes the ride cymbal of the second drum set in mp3', () => {
    expect(SAMPLE_SETS.drums.files.E1).toBe('ride.wav');
    expect(SAMPLE_SETS.drums2.files.E1).toBe('ride.mp3');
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
