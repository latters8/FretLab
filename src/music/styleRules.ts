import type { FretLabGenre } from '../types/song';

export interface StyleRule {
  genre: FretLabGenre;
  bpmRange: { min: number; max: number };
  feel: 'straight' | 'shuffle' | 'swing';
  melodyDensity: 'low' | 'medium' | 'high';
  bassPattern: 'root-fifth' | 'eighths' | 'walking' | 'syncopated' | 'pedal' | 'gallop';
  drumPattern: 'rock' | 'hard-rock' | 'metal' | 'thrash' | 'groove' | 'blues' | 'funk' | 'none';
  /**
   * Насколько живо играет музыкант (разброс динамики).
   *
   * В блюзе ноты звучат неровнее, в панке — одинаково сухо и ровно.
   * Тайминг при этом остаётся точным: ритмическая сетка должна читаться
   * в табулатуре, иначе нотуация врёт.
   */
  humanization: number;
  phraseLengthBars: 2 | 4 | 8;
  melodyDensityPerBar: { min: number; max: number };
  pauseAfterPhraseBeats: number;
  /**
   * Как подходят к целевой ноте перед сменой гармонии.
   *
   * `chromatic` — полутон снизу или сверху (джазовая подкатка, блюзовый
   * заезд); `diatonic` — соседняя ступень гаммы; `none` — прямое движение.
   */
  approachNotes: 'chromatic' | 'diatonic' | 'none';
  /** Допустима ли «синяя нота» (полутон между ступенями гаммы). */
  allowBlueNotes: boolean;
  /** На чём фраза разрешается: терция, квинта или корень аккорда. */
  resolvePreference: 'third' | 'fifth' | 'root';
  /**
   * Пул длительностей для рандомной импровизации.
   *
   * В режиме «Рандомно» ноты не берутся из базы фигур, а выбираются на ходу —
   * но длительность всё равно диктует жанр: в блюзе это шатфл (длинная-короткая),
   * в фанке — шестнадцатые, в панке — ровные восьмые. Пул отсортирован по
   * возрастанию: повтор значения в пуле — это его вес.
   */
  rhythmPool: number[];
}

export const STYLE_RULES: Record<FretLabGenre, StyleRule> = {
  Rock: { genre: 'Rock', bpmRange: { min: 95, max: 135 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'root-fifth', drumPattern: 'rock', humanization: 0.20, phraseLengthBars: 4, melodyDensityPerBar: { min: 3, max: 8 }, pauseAfterPhraseBeats: 1, approachNotes: 'diatonic', allowBlueNotes: true, resolvePreference: 'fifth', rhythmPool: [0.25, 0.5, 0.5, 0.75, 1] },
  'Hard Rock': { genre: 'Hard Rock', bpmRange: { min: 105, max: 145 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'eighths', drumPattern: 'hard-rock', humanization: 0.22, phraseLengthBars: 4, melodyDensityPerBar: { min: 4, max: 8 }, pauseAfterPhraseBeats: 1, approachNotes: 'diatonic', allowBlueNotes: true, resolvePreference: 'fifth', rhythmPool: [0.25, 0.25, 0.5, 0.5, 1] },
  Metal: { genre: 'Metal', bpmRange: { min: 120, max: 180 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'pedal', drumPattern: 'metal', humanization: 0.12, phraseLengthBars: 2, melodyDensityPerBar: { min: 6, max: 8 }, pauseAfterPhraseBeats: 0.5, approachNotes: 'none', allowBlueNotes: true, resolvePreference: 'root', rhythmPool: [0.25, 0.25, 0.25, 0.5, 0.5] },
  'Thrash Metal': { genre: 'Thrash Metal', bpmRange: { min: 150, max: 210 }, feel: 'straight', melodyDensity: 'high', bassPattern: 'gallop', drumPattern: 'thrash', humanization: 0.08, phraseLengthBars: 2, melodyDensityPerBar: { min: 4, max: 6 }, pauseAfterPhraseBeats: 0.5, approachNotes: 'none', allowBlueNotes: true, resolvePreference: 'root', rhythmPool: [0.25, 0.25, 0.25, 0.5] },
  'Groove Metal': { genre: 'Groove Metal', bpmRange: { min: 90, max: 130 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'syncopated', drumPattern: 'groove', humanization: 0.26, phraseLengthBars: 4, melodyDensityPerBar: { min: 4, max: 6 }, pauseAfterPhraseBeats: 1, approachNotes: 'diatonic', allowBlueNotes: true, resolvePreference: 'root', rhythmPool: [0.25, 0.5, 0.5, 0.75] },
  Blues: { genre: 'Blues', bpmRange: { min: 70, max: 110 }, feel: 'shuffle', melodyDensity: 'medium', bassPattern: 'walking', drumPattern: 'blues', humanization: 0.30, phraseLengthBars: 2, melodyDensityPerBar: { min: 2, max: 6 }, pauseAfterPhraseBeats: 1.5, approachNotes: 'chromatic', allowBlueNotes: true, resolvePreference: 'third', rhythmPool: [0.25, 0.75, 0.75, 0.75] },
  'Blues Rock': { genre: 'Blues Rock', bpmRange: { min: 85, max: 125 }, feel: 'shuffle', melodyDensity: 'high', bassPattern: 'walking', drumPattern: 'blues', humanization: 0.28, phraseLengthBars: 4, melodyDensityPerBar: { min: 3, max: 6 }, pauseAfterPhraseBeats: 1.5, approachNotes: 'chromatic', allowBlueNotes: true, resolvePreference: 'third', rhythmPool: [0.25, 0.5, 0.75, 0.75, 1] },
  Funk: { genre: 'Funk', bpmRange: { min: 95, max: 125 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'syncopated', drumPattern: 'funk', humanization: 0.26, phraseLengthBars: 2, melodyDensityPerBar: { min: 4, max: 8 }, pauseAfterPhraseBeats: 0.5, approachNotes: 'diatonic', allowBlueNotes: false, resolvePreference: 'fifth', rhythmPool: [0.25, 0.25, 0.5, 0.75] },
  Classical: { genre: 'Classical', bpmRange: { min: 70, max: 140 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'root-fifth', drumPattern: 'none', humanization: 0.12, phraseLengthBars: 4, melodyDensityPerBar: { min: 3, max: 5 }, pauseAfterPhraseBeats: 1.5, approachNotes: 'diatonic', allowBlueNotes: false, resolvePreference: 'third', rhythmPool: [0.25, 0.5, 0.5, 1] },
  Jazz: { genre: 'Jazz', bpmRange: { min: 90, max: 190 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'root-fifth', drumPattern: 'none', humanization: 0.20, phraseLengthBars: 4, melodyDensityPerBar: { min: 3, max: 7 }, pauseAfterPhraseBeats: 1, approachNotes: 'chromatic', allowBlueNotes: true, resolvePreference: 'third', rhythmPool: [0.25, 0.5, 0.5, 0.75, 1] },
  Country: { genre: 'Country', bpmRange: { min: 85, max: 140 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'root-fifth', drumPattern: 'rock', humanization: 0.20, phraseLengthBars: 4, melodyDensityPerBar: { min: 3, max: 8 }, pauseAfterPhraseBeats: 1, approachNotes: 'diatonic', allowBlueNotes: false, resolvePreference: 'fifth', rhythmPool: [0.25, 0.25, 0.5, 0.5, 1] },
  'Punk Rock': { genre: 'Punk Rock', bpmRange: { min: 140, max: 200 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'eighths', drumPattern: 'rock', humanization: 0.08, phraseLengthBars: 2, melodyDensityPerBar: { min: 4, max: 8 }, pauseAfterPhraseBeats: 0.5, approachNotes: 'none', allowBlueNotes: false, resolvePreference: 'root', rhythmPool: [0.25, 0.5, 0.5, 0.5] },
  'Neo Soul': { genre: 'Neo Soul', bpmRange: { min: 70, max: 110 }, feel: 'straight', melodyDensity: 'medium', bassPattern: 'syncopated', drumPattern: 'funk', humanization: 0.24, phraseLengthBars: 2, melodyDensityPerBar: { min: 4, max: 6 }, pauseAfterPhraseBeats: 0.5, approachNotes: 'diatonic', allowBlueNotes: false, resolvePreference: 'third', rhythmPool: [0.25, 0.5, 0.5, 0.75, 1] },
};

export function getStyleRule(genre: FretLabGenre): StyleRule {
  return STYLE_RULES[genre];
}

/**
 * Стиль по ладу.
 *
 * На главной странице жанра нет — есть лад. Но лад задаёт характер
 * игры: блюзовый лад играется по-блюзовому, лидийский — по-джазовому,
 * дорийский — в гроове. Стиль выбирается по этому признаку, чтобы фраза
 * звучала так, как этот лад и предполагает.
 */
const STYLE_BY_MODE: Record<string, FretLabGenre> = {
  major: 'Rock',
  minor: 'Hard Rock',
  aeolian: 'Hard Rock',
  harmonic_minor: 'Metal',
  melodic_minor: 'Metal',
  dorian: 'Groove Metal',
  phrygian: 'Metal',
  lydian: 'Jazz',
  mixolydian: 'Blues Rock',
  locrian: 'Thrash Metal',
  pentatonic: 'Rock',
  blues: 'Blues',
  maj7_arp: 'Jazz',
  min7_arp: 'Neo Soul',
  dom7_arp: 'Blues',
  dom9_arp: 'Jazz',
  altered: 'Jazz',
};

export function getStyleForMode(mode: string): FretLabGenre {
  return STYLE_BY_MODE[mode] ?? 'Rock';
}
