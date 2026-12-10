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
}

/** Одни и те же ноты есть у акустической гитары и у электрогитары. */
const GUITAR_FILES: Record<string, string> = {
  E2: 'E2.mp3',
  A2: 'A2.mp3',
  D3: 'D3.mp3',
  G3: 'G3.mp3',
  B3: 'B3.mp3',
  E4: 'E4.mp3',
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

/** Во второй папке барабанов тарелка записана в mp3, а не в wav. */
const DRUM_FILES_2: Record<string, string> = {
  C1: 'kick.mp3',
  D1: 'snare.mp3',
  'F#1': 'hihat.mp3',
  A1: 'crash.mp3',
  E1: 'ride.mp3',
  G1: 'tom.mp3',
};

export const SAMPLE_SETS = {
  /** Акустическая гитара — исходная звуковая схема. */
  guitar: { folder: 'guitar', files: GUITAR_FILES },
  /** Электрогитара, перебор у грифа. */
  neck: { folder: 'el.guitar neck', files: GUITAR_FILES },
  /** Электрогитара, аккорды у бриджа. */
  bridge: { folder: 'el.guitar bridge', files: GUITAR_FILES },
  /** Исходные барабаны. */
  drums: { folder: 'drums', files: DRUM_FILES },
  /** Второй набор барабанов. */
  drums2: { folder: 'drums 2', files: DRUM_FILES_2 },
  /** Бас — во всех схемах один и тот же. */
  bass: { folder: 'bass', files: BASS_FILES },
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
    hintRu: 'Электрогитара: перебор у грифа, аккорды у бриджа, барабаны «drums 2»',
    hintEn: 'Electric guitar: neck riff, bridge chords, drums 2',
    guitar: SAMPLE_SETS.neck,
    chords: SAMPLE_SETS.bridge,
    drums: SAMPLE_SETS.drums2,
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
