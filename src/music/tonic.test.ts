import { describe, expect, it } from 'vitest';
import {
  CIRCLE_MAJOR_KEYS,
  CIRCLE_MINOR_KEYS,
  MODE_INTERVALS,
  MODE_TONICS,
  MUSIC_MODES,
  getCircleOfFifthsState,
  getModeHarmony,
  getModeTonic,
  getTonicLabel,
  hasModeHarmony,
  isMinorTonicMode,
  type Mode,
} from './tonic';
import { generateProgressionIndices } from './generators';
import { SCALES } from '../data/scales';

const ALL_KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const ENHARMONIC: Record<string, string> = {
  Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#',
};

const normalizeRoot = (key: string): string => {
  const root = key.replace('m', '');
  return ENHARMONIC[root] ?? root;
};

describe('режимы и тоника', () => {
  it('описывает тонику для каждого лада', () => {
    MUSIC_MODES.forEach(option => {
      expect(MODE_TONICS[option.value]).toBeDefined();
    });
  });

  it('относит минорные типы тоники к минорному кольцу', () => {
    const minorModes: Mode[] = [
      'minor', 'aeolian', 'dorian', 'phrygian', 'locrian',
      'harmonic_minor', 'melodic_minor', 'pentatonic', 'blues', 'min7_arp',
    ];
    const majorModes: Mode[] = [
      'major', 'lydian', 'mixolydian',
      'maj7_arp', 'dom7_arp', 'dom9_arp', 'altered',
    ];

    minorModes.forEach(mode => {
      expect(getModeTonic(mode).ring).toBe('minor');
      expect(isMinorTonicMode(mode)).toBe(true);
      expect(getModeTonic(mode).label).toBe('m');
    });

    majorModes.forEach(mode => {
      expect(getModeTonic(mode).ring).toBe('major');
      expect(isMinorTonicMode(mode)).toBe(false);
      expect(getModeTonic(mode).label).toBe('');
    });
  });

  it('подписывает тонику по качеству лада', () => {
    expect(getTonicLabel('E', 'major')).toBe('E');
    expect(getTonicLabel('E', 'minor')).toBe('Em');
    expect(getTonicLabel('E', 'min7_arp')).toBe('Em');
    expect(getTonicLabel('E', 'maj7_arp')).toBe('E');
    expect(getTonicLabel('E', 'dom7_arp')).toBe('E');
  });

  it('держит интервалы гаммы в согласии с библиотекой гамм', () => {
    const library = new Map(SCALES.map(scale => [scale.id, scale.intervals]));

    MUSIC_MODES.forEach(option => {
      const libraryIntervals = library.get(option.value);
      if (!libraryIntervals) return;

      const appIntervals = MODE_INTERVALS[option.value];
      expect([...appIntervals].sort((a, b) => a - b)).toEqual([...libraryIntervals].sort((a, b) => a - b));
    });
  });
});

describe('квинтовый круг', () => {
  it('показывает тонику выбранного лада, а не только мажорную ноту', () => {
    const state = getCircleOfFifthsState('E', 'min7_arp');

    expect(state.ring).toBe('minor');
    expect(state.label).toBe('Em');
    expect(state.activeKey).toBe('Em');
  });

  it('подсвечивает внешнее кольцо для мажорной тоники', () => {
    const state = getCircleOfFifthsState('E', 'major');

    expect(state.ring).toBe('major');
    expect(state.label).toBe('E');
    expect(state.activeKey).toBe('E');
    expect(state.activeIndex).toBe(CIRCLE_MAJOR_KEYS.indexOf('E'));
  });

  it('подсвечивает внутреннее кольцо для минорной тоники', () => {
    const state = getCircleOfFifthsState('E', 'minor');

    expect(state.ring).toBe('minor');
    expect(state.activeKey).toBe('Em');
    expect(state.activeIndex).toBe(CIRCLE_MINOR_KEYS.indexOf('Em'));
  });

  it('ставит подсвеченный сегмент наверх для любой тоники и лада', () => {
    MUSIC_MODES.forEach(option => {
      ALL_KEYS.forEach(keyNote => {
        const state = getCircleOfFifthsState(keyNote, option.value);
        expect(state.activeIndex).toBeGreaterThanOrEqual(0);

        // итоговый угол сегмента после поворота круга должен быть нулевым (верх)
        const netAngle = state.activeIndex * 30 - 90 + state.rotation;
        expect(netAngle).toBeCloseTo(-90, 5);
      });
    });
  });

  it('находит сегмент тоники для всех 12 полутонов', () => {
    ALL_KEYS.forEach(keyNote => {
      const major = getCircleOfFifthsState(keyNote, 'major');
      const minor = getCircleOfFifthsState(keyNote, 'minor');

      expect(major.activeKey).not.toBeNull();
      expect(minor.activeKey).not.toBeNull();
      // корни совпадают по грифу (Db и C#m — одна тональность)
      expect(normalizeRoot(major.activeKey as string)).toBe(
        normalizeRoot(minor.activeKey as string),
      );
    });
  });

  it('не крутит круг молча на Em, если тоника не найдена', () => {
    const state = getCircleOfFifthsState('H', 'major');

    expect(state.activeIndex).toBe(-1);
    expect(state.rotation).toBe(0);
    expect(state.label).toBe('H');
  });

  it('учитывает энгонимику бемолей', () => {
    const state = getCircleOfFifthsState('A#', 'minor');

    expect(state.activeKey).toBe('Bbm');
    expect(state.label).toBe('A#m');
  });
});

describe('рекомендуемая гармония', () => {
  it('даёт блюзовую форму I–IV–V с доминантсептами', () => {
    const harmony = getModeHarmony('E', 'blues');

    expect(harmony.map(item => item.chord)).toEqual(['E7', 'A7', 'B7']);
    expect(harmony.map(item => item.roman)).toEqual(['I', 'IV', 'V']);
  });

  it('гармонизирует минорную пентатонику как i–iv–V', () => {
    const harmony = getModeHarmony('E', 'pentatonic');

    expect(harmony.map(item => item.chord)).toEqual(['Em7', 'Am7', 'B7']);
    expect(harmony.map(item => item.roman)).toEqual(['i', 'iv', 'V']);
  });

  it('не повторяет один и тот же аккорд (прежний дефект Em7/Em7/Em7)', () => {
    (['blues', 'pentatonic'] as Mode[]).forEach(mode => {
      ALL_KEYS.forEach(keyNote => {
        const chords = getModeHarmony(keyNote, mode).map(item => item.chord);
        expect(new Set(chords).size).toBe(chords.length);
      });
    });
  });

  it('строит корни аккордов от тоники на +0, +5 и +7 полутонов', () => {
    ALL_KEYS.forEach(keyNote => {
      const rootIndex = ALL_KEYS.indexOf(keyNote);

      getModeHarmony(keyNote, 'blues').forEach((item, degree) => {
        const expectedRoot = ALL_KEYS[(rootIndex + [0, 5, 7][degree]) % 12];
        expect(item.chord.startsWith(expectedRoot)).toBe(true);
      });
    });
  });

  it('оставляет семинотные лады без явной гармонии — у них есть диатоника', () => {
    const diatonicModes: Mode[] = [
      'major', 'minor', 'dorian', 'phrygian', 'lydian',
      'mixolydian', 'aeolian', 'locrian', 'harmonic_minor', 'melodic_minor',
    ];

    diatonicModes.forEach(mode => {
      expect(hasModeHarmony(mode)).toBe(false);
      expect(getModeHarmony('E', mode)).toEqual([]);
    });
  });

  it('задаёт гармонию для режимов арпеджио и altered на тонике', () => {
    expect(getModeHarmony('E', 'min7_arp').map(item => item.chord))
      .toEqual(['Em7', 'Em9', 'Em11', 'Em13']);
    expect(getModeHarmony('E', 'maj7_arp').map(item => item.chord))
      .toEqual(['Emaj7', 'Emaj9', 'E6', 'E6/9']);
    expect(getModeHarmony('E', 'altered').map(item => item.chord))
      .toEqual(['E7#9', 'E7b9', 'E7b13', 'E7#5']);
  });

  it('не выдаёт гармонию для неизвестной тоники', () => {
    expect(getModeHarmony('H', 'blues')).toEqual([]);
  });

  it('строит блюзовую прогрессию только из аккордов I–IV–V', () => {
    for (let seed = 0; seed < 40; seed++) {
      const indices = generateProgressionIndices(seed, 3, 'blues');
      expect(indices).toHaveLength(4);
      indices.forEach(index => {
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(3);
      });
    }
  });
});
