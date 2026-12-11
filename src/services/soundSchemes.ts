// src/services/soundSchemes.ts
//
// Звуковые схемы сайта.
//
// Схема — это набор образцов для каждого инструмента: гитара, аккорды,
// барабаны, бас. Схема действует на все звуки сразу: переключение
// пересоздаёт сэмплеры в аудиослое, и гриф, соло-генератор, тренажёр
// слуха и легендарные соли начинают звучать по-новому.

/** Набор образцов: папка в public/samples и файлы с нотами. */
export interface SampleSet {
  /** Папка с образцами внутри public/samples. */
  folder: string;
  /** Нота → имя файла. */
  files: Record<string, string>;
  /**
   * Выравнивать громкость образцов внутри набора.
   *
   * Записи делаются в разное время и на разной громкости: открытая струна
   * пишется громко, двенадцатый лад — тихо (у грифа слабее сигнал). У
   * струнных инструментов все ноты должны звучать одинаково громко, а у
   * ударной установки уровни заданы самой установкой — там выравнивать
   * нельзя.
   */
  equalizeLevels?: boolean;
}

/** Открытые струны: одни и те же ноты у акустики, у перебора и у бриджа. */
const GUITAR_FILES: Record<string, string> = {
  E2: 'E2.mp3',
  A2: 'A2.mp3',
  D3: 'D3.mp3',
  G3: 'G3.mp3',
  B3: 'B3.mp3',
  E4: 'E4.mp3',
};

/**
 * Перебор у грифа: открытые струны плюс двенадцатый лад.
 *
 * Записи двенадцатого лада — те же ноты на октаву выше: E3, A3, D4, G4,
 * B4, E5. С ними набор закрывает диапазон E2–E5, и до любой ноты не
 * больше трёх полутонов: образец почти не приходится растягивать по
 * скорости, и высота остаётся настоящей.
 */
const NECK_FILES: Record<string, string> = {
  ...GUITAR_FILES,
  E3: 'E3.mp3',
  A3: 'A3.mp3',
  D4: 'D4.mp3',
  G4: 'G4.mp3',
  B4: 'B4.mp3',
  E5: 'E5.mp3',
};

const BASS_FILES: Record<string, string> = {
  E1: 'E1.mp3',
  A1: 'A1.mp3',
  D2: 'D1.mp3',
  G1: 'G1.mp3',
};

/** Ноты барабанов: те же, что и в AudioManager. */
const DRUM_FILES: Record<string, string> = {
  C1: 'kick.mp3',
  D1: 'snare.mp3',
  'F#1': 'hihat.mp3',
  A1: 'crash.mp3',
  E1: 'ride.wav',
  G1: 'tom.mp3',
};

export const SAMPLE_SETS = {
  /** Акустическая гитара — исходная звуковая схема. */
  guitar: { folder: 'guitar', files: GUITAR_FILES, equalizeLevels: true },
  /** Электрогитара, перебор у грифа: открытые струны и двенадцатый лад. */
  neck: { folder: 'el.guitar neck', files: NECK_FILES, equalizeLevels: true },
  /** Электрогитара, аккорды у бриджа. */
  bridge: { folder: 'el.guitar bridge', files: GUITAR_FILES, equalizeLevels: true },
  /** Исходные барабаны: у них своя расстановка, выравнивать нельзя. */
  drums: { folder: 'drums', files: DRUM_FILES, equalizeLevels: false },
  /** Бас — во всех схемах один и тот же. */
  bass: { folder: 'bass', files: BASS_FILES, equalizeLevels: true },
} satisfies Record<string, SampleSet>;

export interface SoundScheme {
  id: string;
  /** Название схемы для интерфейса. */
  titleRu: string;
  titleEn: string;
  /** Что внутри — короткое описание для подсказки. */
  hintRu: string;
  hintEn: string;
  /** Сэмплы гитары: одиночные ноты на грифе и в соло. */
  guitar: SampleSet;
  /** Сэмплы аккордов: подложка и аккомпанемент. */
  chords: SampleSet;
  /** Сэмплы барабанов. */
  drums: SampleSet;
  /** Сэмплы баса. */
  bass: SampleSet;
}

export const SOUND_SCHEMES: SoundScheme[] = [
  {
    id: 'scheme-1',
    titleRu: 'Звуковая схема №1',
    titleEn: 'Sound scheme #1',
    hintRu: 'Акустическая гитара, исходные барабаны',
    hintEn: 'Acoustic guitar, original drums',
    guitar: SAMPLE_SETS.guitar,
    chords: SAMPLE_SETS.guitar,
    drums: SAMPLE_SETS.drums,
    bass: SAMPLE_SETS.bass,
  },
  {
    id: 'scheme-2',
    titleRu: 'Звуковая схема №2',
    titleEn: 'Sound scheme #2',
    hintRu: 'Электрогитара: перебор у грифа, аккорды у бриджа',
    hintEn: 'Electric guitar: neck riff, bridge chords',
    guitar: SAMPLE_SETS.neck,
    chords: SAMPLE_SETS.bridge,
    drums: SAMPLE_SETS.drums,
    bass: SAMPLE_SETS.bass,
  },
];

export const DEFAULT_SOUND_SCHEME_ID = SOUND_SCHEMES[0].id;

export const SOUND_SCHEME_STORAGE_KEY = 'fretlab_sound_scheme';

/** Схема по идентификатору; неизвестный id → схема по умолчанию. */
export function getSoundScheme(id: string | null | undefined): SoundScheme {
  return SOUND_SCHEMES.find(scheme => scheme.id === id) ?? SOUND_SCHEMES[0];
}

/** Какая схема сохранена у пользователя. */
export function readStoredSoundSchemeId(): string {
  try {
    const stored = localStorage.getItem(SOUND_SCHEME_STORAGE_KEY);
    if (stored && SOUND_SCHEMES.some(scheme => scheme.id === stored)) return stored;
  } catch {
    // localStorage может быть недоступен — тогда работаем со схемой по умолчанию.
  }
  return DEFAULT_SOUND_SCHEME_ID;
}

/** Запомнить выбранную схему. */
export function storeSoundSchemeId(id: string): void {
  try {
    localStorage.setItem(SOUND_SCHEME_STORAGE_KEY, id);
  } catch {
    // Сохранить не получилось — схема всё равно применится в текущей сессии.
  }
}
