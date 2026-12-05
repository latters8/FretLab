/**
 * Библиотека мелодических фигур — «база» материала.
 *
 * Здесь лежат канонические ходы, характерные для каждого стиля: блюзовый
 * «бокс» вверх и вниз, пентатоника рок-гитариста, галоп в металле, шестнадцатые
 * в фанке, арпеджио и секвенции в классике, бибоп-encLOSURE в джазе,
 * трель-фингеринг в кантри, пульс в панке и «вокальные» ходы в нео-соуле.
 *
 * Фигуры заданы не нотами, а **теоретически**:
 *
 *  - `offsets` — положение каждой ноты в полутонах относительно первой.
 *    Благодаря этому одна и та же фигура работает в любой тональности;
 *  - `origin` — откуда берётся первая нота: из аккорда (аккордовая точка)
 *    или из гаммы (ступень гаммы);
 *  - `rhythm` — ритм фигуры в долях, нормализуется под свободное время.
 *
 * Такое описание — не «готовая мелодия», а **скелет**: генератор переносит
 * фигуру в тональность аранжировки, ставит её на аккорд, связывает с
 * предыдущей фразой и разводит приёмами. Клише в базе — норма: именно
 * из этих ходов состоит реальная игра. Но конкретная фраза каждый раз
 * собирается заново.
 */

import type { FretLabGenre } from '../types/song';

/** Описание одной мелодической фигуры. */
export interface MelodicFigure {
  /** Идентификатор (используется в тестах и отладке). */
  id: string;
  /** Человекочитаемое название фигуры. */
  name: string;
  /** Стили, в которых фигура уместна. */
  styles: FretLabGenre[];
  /**
   * Положение каждой ноты в полутонах относительно первой ноты фигуры.
   *
   * Может быть отрицательным (нисходящая фигура) и превышать октаву
   * (восходящая фигура с ходом на октаву выше).
   */
  offsets: number[];
  /** Ритм фигуры: длительности нот в долях (доля = 1/4). */
  rhythm: number[];
  /** Откуда берётся первая нота фигуры. */
  origin: 'chordTone' | 'scaleTone';
  /** Фигура играется легато: переходы внутри — хаммер-он / пул-офф. */
  legato: boolean;
  /** Фигура годится для сильной доли (ударной). */
  strong: boolean;
  /** Вес фигуры: во сколько раз чаще она попадает в фразу. */
  weight: number;
}

/**
 * Фигуры по ритмике настоящих солов.
 *
 * Источник — библиотека legendary solos (252 соло, 46 659 нот). Разбор её
 * ритма и контуров показал, что в живой игре чаще всего встречаются не
 * длинные бега, а **короткие ячейки**:
 *
 *  - две шестнадцатые подряд — 60 случаев (самый частый ход вообще);
 *  - три шестнадцатые — 16, четыре шестнадцатые — 24;
 *  - шесть восьмых (2-2-2-2-2-2) — 7 случаев;
 *  - синкопные «три шестнадцатые + пунктирная» и «восьмая + две шестнадцатые».
 *
 * По контурам (интервалы между соседними нотами) чаще всего идут **шаги**:
 *
 *  - повтор одной ноты (0, 0) — 17 случаев;
 *  - шаг на ступень с возвратом (2, 0 и −2, 0) — 9;
 *  - хроматический подъём (1, 2) — 4;
 *  - вверх-вниз с возвратом (−2, 2, 0) — 3.
 *
 * Эти фигуры — **скелеты**, а не расшифровки: в них сохранён ритм и характер
 * хода, но не конкретные ноты конкретного соло. Каждая фигура переносится в
 * тональность аранжировки, ставится на аккорд и проверяется теорией, поэтому
 * новый материал работает в любом ключе и звучит вместе с остальным.
 *
 * Они добавлены **сверху** канонической базы: классические ходы (бокс,
 * пентатоника, галоп, арпеджио) остаются опорой, а эти дают живую
 * короткую ритмику и появляются в дополнение к ним.
 */
export const REAL_SOLO_FIGURES: MelodicFigure[] = [
  // ─────────────────── Короткие ячейки: шаг и повтор ───────────────────
  {
    id: 'solo-pair-step-up',
    name: 'Пара шестнадцатых: шаг вверх',
    styles: ['Rock', 'Hard Rock', 'Blues', 'Blues Rock', 'Punk Rock', 'Country', 'Funk', 'Neo Soul', 'Metal', 'Thrash Metal'],
    offsets: [0, 2],
    rhythm: [0.25, 0.25],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.2,
  },
  {
    id: 'solo-pair-step-down',
    name: 'Пара шестнадцатых: шаг вниз',
    styles: ['Rock', 'Hard Rock', 'Blues', 'Blues Rock', 'Punk Rock', 'Country', 'Funk', 'Neo Soul', 'Metal', 'Thrash Metal'],
    offsets: [0, -2],
    rhythm: [0.25, 0.25],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.2,
  },
  {
    id: 'solo-pair-repeat',
    name: 'Повтор ноты на шестнадцатых',
    styles: ['Rock', 'Hard Rock', 'Blues', 'Blues Rock', 'Punk Rock', 'Metal', 'Funk'],
    offsets: [0, 0],
    rhythm: [0.25, 0.25],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1,
  },
  {
    id: 'solo-step-return-up',
    name: 'Шаг вверх и возврат',
    styles: ['Rock', 'Blues', 'Blues Rock', 'Country', 'Punk Rock', 'Neo Soul', 'Funk'],
    offsets: [0, 2, 0],
    rhythm: [0.25, 0.25, 0.25],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.1,
  },
  {
    id: 'solo-step-return-down',
    name: 'Шаг вниз и возврат',
    styles: ['Rock', 'Blues', 'Blues Rock', 'Country', 'Punk Rock', 'Neo Soul', 'Funk'],
    offsets: [0, -2, 0],
    rhythm: [0.25, 0.25, 0.25],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.1,
  },
  {
    id: 'solo-triple-steps-up',
    name: 'Три шага вверх',
    styles: ['Rock', 'Hard Rock', 'Punk Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Blues Rock'],
    offsets: [0, 2, 3],
    rhythm: [0.25, 0.25, 0.25],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 1.2,
  },
  {
    id: 'solo-triple-steps-down',
    name: 'Три шага вниз',
    styles: ['Rock', 'Hard Rock', 'Punk Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Blues Rock'],
    offsets: [0, -2, -3],
    rhythm: [0.25, 0.25, 0.25],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 1.2,
  },

  // ───────────────────── Ленты шестнадцатых ─────────────────────
  {
    id: 'solo-four-sixteenths-ladder',
    name: 'Четыре шестнадцатые: лестница вверх',
    styles: ['Rock', 'Hard Rock', 'Punk Rock', 'Metal', 'Thrash Metal', 'Blues Rock'],
    offsets: [0, 2, 3, 5],
    rhythm: [0.25, 0.25, 0.25, 0.25],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 1.1,
  },
  {
    id: 'solo-four-sixteenths-ladder-down',
    name: 'Четыре шестнадцатые: лестница вниз',
    styles: ['Rock', 'Hard Rock', 'Punk Rock', 'Metal', 'Thrash Metal', 'Blues Rock'],
    offsets: [0, -2, -3, -5],
    rhythm: [0.25, 0.25, 0.25, 0.25],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 1.1,
  },
  {
    id: 'solo-penta-ladder-sixteenths',
    name: 'Пентатонная лестница на шестнадцатых',
    styles: ['Rock', 'Hard Rock', 'Blues', 'Blues Rock', 'Country', 'Punk Rock', 'Neo Soul'],
    offsets: [0, 3, 5, 7],
    rhythm: [0.25, 0.25, 0.25, 0.25],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 1.1,
  },
  {
    id: 'solo-sixteenths-plus-quarter',
    name: 'Четыре шестнадцатые и четверть',
    styles: ['Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Punk Rock'],
    offsets: [0, 2, 3, 5, 7],
    rhythm: [0.25, 0.25, 0.25, 0.25, 1],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1,
  },

  // ───────────────────── Шесть восьмых ─────────────────────
  {
    id: 'solo-six-eighths-descend',
    name: 'Шесть восьмых: спуск',
    styles: ['Rock', 'Blues', 'Blues Rock', 'Country', 'Classical', 'Jazz', 'Neo Soul', 'Funk'],
    offsets: [0, -2, -4, -5, -7, -9],
    rhythm: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 1,
  },
  {
    id: 'solo-six-eighths-ascend',
    name: 'Шесть восьмых: подъём',
    styles: ['Rock', 'Blues', 'Blues Rock', 'Country', 'Classical', 'Jazz', 'Neo Soul', 'Funk'],
    offsets: [0, 2, 4, 5, 7, 9],
    rhythm: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 1,
  },

  // ───────────────────── Синкопные ячейки ─────────────────────
  {
    id: 'solo-eighth-two-sixteenths',
    name: 'Восьмая и две шестнадцатые',
    styles: ['Rock', 'Blues', 'Blues Rock', 'Funk', 'Neo Soul', 'Country', 'Punk Rock'],
    offsets: [0, 2, 4],
    rhythm: [0.5, 0.25, 0.25],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.1,
  },
  {
    id: 'solo-two-sixteenths-eighth',
    name: 'Две шестнадцатые и восьмая',
    styles: ['Rock', 'Blues', 'Blues Rock', 'Funk', 'Neo Soul', 'Punk Rock', 'Country'],
    offsets: [0, 2, 3],
    rhythm: [0.25, 0.25, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.1,
  },
  {
    id: 'solo-sixteenth-syncopation',
    name: 'Синкопа: три шестнадцатые и пунктирная',
    styles: ['Rock', 'Hard Rock', 'Blues', 'Blues Rock', 'Country', 'Punk Rock'],
    offsets: [0, 2, 3],
    rhythm: [0.25, 0.25, 0.75],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.1,
  },

  // ───────────────────── Опорные ходы от аккорда ─────────────────────
  {
    id: 'solo-chord-step-up',
    name: 'Шаг вверх от аккордовой точки',
    styles: ['Rock', 'Hard Rock', 'Blues', 'Blues Rock', 'Country', 'Punk Rock', 'Metal'],
    offsets: [0, 2],
    rhythm: [0.25, 0.25],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.1,
  },
  {
    id: 'solo-chord-step-down',
    name: 'Шаг вниз от аккордовой точки',
    styles: ['Rock', 'Hard Rock', 'Blues', 'Blues Rock', 'Country', 'Punk Rock', 'Metal'],
    offsets: [0, -2],
    rhythm: [0.25, 0.25],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.1,
  },
];

/**
 * Библиотека фигур.
 *
 * Ритмы указаны в долях так, как их реально играют в стиле: в блюзе
 * длинная-короткая (шuffle), в фанке — шестнадцатые, в металле — галоп.
 */
export const PHRASE_LIBRARY: MelodicFigure[] = [
  ...REAL_SOLO_FIGURES,
  // ─────────────────────────────── Блюз ───────────────────────────────
  {
    id: 'blues-box-up',
    name: 'Блюзовый бокс вверх',
    styles: ['Blues', 'Blues Rock', 'Rock', 'Hard Rock'],
    offsets: [0, 3, 5, 6, 7, 10],
    rhythm: [0.75, 0.25, 0.75, 0.75, 0.75, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 3,
  },
  {
    id: 'blues-box-down',
    name: 'Блюзовый бокс вниз',
    styles: ['Blues', 'Blues Rock'],
    offsets: [0, -3, -5, -6, -7, -10],
    rhythm: [0.75, 0.25, 0.75, 0.75, 0.75, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 3,
  },
  {
    id: 'blues-box-short',
    name: 'Бокс: верхние три ступени',
    styles: ['Blues', 'Blues Rock', 'Rock', 'Hard Rock'],
    offsets: [0, 3, 5, 6],
    rhythm: [0.75, 0.75, 0.75, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },
  {
    id: 'blues-turnaround',
    name: 'Блюзовый оборот (6-5-4-3)',
    styles: ['Blues', 'Blues Rock'],
    offsets: [0, -3, -5, -7],
    rhythm: [0.75, 0.75, 0.75, 0.75],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 2,
  },
  {
    id: 'blues-chord-bounce',
    name: 'Аккордовые тоны: отскок',
    styles: ['Blues', 'Blues Rock', 'Funk', 'Neo Soul'],
    offsets: [0, 4, 7, 4],
    rhythm: [0.5, 0.5, 1, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },
  {
    id: 'blues-double-stop',
    name: 'Квинта аккорда (double stop)',
    styles: ['Blues', 'Blues Rock', 'Country'],
    offsets: [0, 7],
    rhythm: [1, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'blues-slide-up',
    name: 'Подъём по ладам',
    styles: ['Blues', 'Blues Rock', 'Country', 'Rock'],
    offsets: [0, 3, 5, 6],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 1.5,
  },
  {
    id: 'blues-low-descent',
    name: 'Спуск вниз по боксу',
    styles: ['Blues', 'Blues Rock'],
    offsets: [0, -2, -3, -5],
    rhythm: [0.75, 0.75, 0.75, 0.75],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },

  {
    id: 'blues-turn-up',
    name: 'Разворот вверх',
    styles: ['Blues', 'Blues Rock'],
    offsets: [0, 3, 6, 9],
    rhythm: [0.75, 0.75, 0.75, 0.75],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },
  {
    id: 'blues-octave-leap',
    name: 'Ход на октаву',
    styles: ['Blues', 'Blues Rock'],
    offsets: [0, 12],
    rhythm: [1, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1,
  },
  {
    id: 'blues-descend-box',
    name: 'Бокс вниз с задержкой',
    styles: ['Blues', 'Blues Rock'],
    offsets: [0, -3, -5, -7, -10],
    rhythm: [0.75, 0.25, 0.75, 0.75, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'blues-shuffle-rise',
    name: 'Шатфл вверх',
    styles: ['Blues', 'Blues Rock', 'Country'],
    offsets: [0, 3, 5, 7],
    rhythm: [0.75, 0.25, 0.75, 0.75],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },
  {
    id: 'blues-double-stop-descent',
    name: 'Double stop со спуском',
    styles: ['Blues', 'Blues Rock', 'Country'],
    offsets: [0, 7, -5, 2],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1,
  },
  {
    id: 'blues-hold-note',
    name: 'Задержка на ноте',
    styles: ['Blues', 'Blues Rock'],
    offsets: [0, 0],
    rhythm: [1.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1,
  },

  // ──────────────────────────────── Рок ────────────────────────────────
  {
    id: 'rock-penta-run',
    name: 'Пентатоника: бег вверх',
    styles: ['Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Country', 'Punk Rock'],
    offsets: [0, 3, 5, 7, 10, 12, 10, 7],
    rhythm: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 3,
  },
  {
    id: 'rock-penta-descent',
    name: 'Пентатоника: спуск',
    styles: ['Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal'],
    offsets: [0, -3, -5, -7, -10],
    rhythm: [0.5, 0.5, 0.5, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2.5,
  },
  {
    id: 'rock-wide-box',
    name: 'Широкий бокс (CAGED)',
    styles: ['Rock', 'Hard Rock'],
    offsets: [0, 2, 4, 5, 7, 9],
    rhythm: [0.5, 0.5, 0.5, 1, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 2,
  },
  {
    id: 'rock-octave-leap',
    name: 'Ход на октаву',
    styles: ['Rock', 'Hard Rock', 'Metal', 'Funk', 'Neo Soul', 'Punk Rock'],
    offsets: [0, 12],
    rhythm: [0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 0.8,
  },
  {
    id: 'rock-octave-leap-down',
    name: 'Ход на октаву вниз',
    styles: ['Rock', 'Hard Rock', 'Metal', 'Funk', 'Neo Soul', 'Punk Rock'],
    offsets: [0, -12],
    rhythm: [0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 0.8,
  },
  {
    id: 'rock-double-stop-push',
    name: 'Аккорд: корень и квинта',
    styles: ['Rock', 'Hard Rock', 'Metal', 'Punk Rock'],
    offsets: [0, 7, 0, 7],
    rhythm: [0.5, 0.5, 1, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1,
  },
  {
    id: 'rock-third-descent',
    name: 'Спуск терциями',
    styles: ['Rock', 'Hard Rock', 'Neo Soul', 'Punk Rock'],
    offsets: [0, -3, -5, -8],
    rhythm: [0.5, 0.5, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },

  {
    id: 'rock-chord-tone-descend',
    name: 'Спуск по аккордовым точкам',
    styles: ['Rock', 'Hard Rock', 'Blues', 'Blues Rock'],
    offsets: [0, -4, -7, -12],
    rhythm: [0.5, 0.5, 1, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'rock-descend-two-frets',
    name: 'Спуск по ступеням',
    styles: ['Rock', 'Hard Rock', 'Metal', 'Groove Metal'],
    offsets: [0, -2, -4, -7],
    rhythm: [0.5, 0.5, 0.5, 1],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 2,
  },
  {
    id: 'rock-syncopated-hook',
    name: 'Синкопный хук',
    styles: ['Rock', 'Hard Rock', 'Punk Rock'],
    offsets: [0, 3, 5, 7],
    rhythm: [0.75, 0.25, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'rock-wide-stride',
    name: 'Широкий шаг через октаву',
    styles: ['Rock', 'Hard Rock', 'Metal'],
    offsets: [0, 12, 7, 12],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1,
  },
  {
    id: 'rock-penta-descend-long',
    name: 'Пентатоника вниз с задержкой',
    styles: ['Rock', 'Hard Rock', 'Thrash Metal'],
    offsets: [0, -3, -5, -7, -12],
    rhythm: [0.5, 0.5, 0.5, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'rock-hold-and-leap',
    name: 'Задержка и скачок на квинту',
    styles: ['Rock', 'Hard Rock', 'Blues Rock'],
    offsets: [0, 0, 7],
    rhythm: [1, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1,
  },
  {
    id: 'rock-pick-down-strings',
    name: 'Перебор вниз по струнам',
    styles: ['Rock', 'Hard Rock', 'Groove Metal'],
    offsets: [0, -5, -7, -12],
    rhythm: [0.25, 0.25, 0.25, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'rock-chord-arpeggio-up',
    name: 'Арпеджио вверх с секстой',
    styles: ['Rock', 'Hard Rock', 'Punk Rock'],
    offsets: [0, 7, 12, 14],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1,
  },

  // ─────────────────────────────── Металл ──────────────────────────────
  {
    id: 'metal-gallop',
    name: 'Галоп (корень трижды)',
    styles: ['Metal', 'Thrash Metal'],
    offsets: [0, 0, 0],
    rhythm: [0.25, 0.25, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },
  {
    id: 'metal-pedal-tone',
    name: 'Педальная нота',
    styles: ['Metal', 'Thrash Metal', 'Groove Metal'],
    offsets: [0, 0, 0, 0],
    rhythm: [1, 1, 1, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },
  {
    id: 'metal-tritone-hook',
    name: 'Хук на тритон',
    styles: ['Metal', 'Thrash Metal'],
    offsets: [0, 6],
    rhythm: [0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'metal-wide-jump',
    name: 'Широкий ход',
    styles: ['Metal', 'Thrash Metal', 'Groove Metal'],
    offsets: [0, 7, 12, 7],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },

  {
    id: 'metal-gallop-octave',
    name: 'Галоп с октавой',
    styles: ['Metal', 'Thrash Metal'],
    offsets: [0, 0, 12],
    rhythm: [0.25, 0.25, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'metal-descend-fast',
    name: 'Быстрый спуск',
    styles: ['Metal', 'Thrash Metal', 'Groove Metal'],
    offsets: [0, -2, -3, -5, -7],
    rhythm: [0.25, 0.25, 0.25, 0.25, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'metal-chord-hit',
    name: 'Удар по аккорду',
    styles: ['Metal', 'Groove Metal'],
    offsets: [0, 7, 12],
    rhythm: [0.25, 0.25, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'metal-wide-sweep-up',
    name: 'Широкий взлёт',
    styles: ['Metal', 'Thrash Metal'],
    offsets: [0, 5, 9, 14],
    rhythm: [0.25, 0.25, 0.25, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1,
  },
  {
    id: 'metal-palm-pulse',
    name: 'Пульс на одной ноте',
    styles: ['Groove Metal', 'Metal'],
    offsets: [0, 0, 0],
    rhythm: [0.5, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'metal-tritone-descend',
    name: 'Тритон и ход вниз',
    styles: ['Metal', 'Thrash Metal'],
    offsets: [0, 6, 3],
    rhythm: [0.5, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },

  // ──────────────────────────────── Фанк ───────────────────────────────
  {
    id: 'funk-sixteenth-funk',
    name: 'Шестнадцатые с остановкой',
    styles: ['Funk', 'Neo Soul'],
    offsets: [0, 3, 5, 7, 10, 7, 5, 3],
    rhythm: [0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 3,
  },
  {
    id: 'funk-stab-chord',
    name: 'Аккордовый «стэб»',
    styles: ['Funk', 'Neo Soul'],
    offsets: [0, 7],
    rhythm: [0.25, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2.5,
  },
  {
    id: 'funk-descend-grab',
    name: 'Спуск с «хватомкой»',
    styles: ['Funk', 'Neo Soul'],
    offsets: [0, -3, -5, -7],
    rhythm: [0.25, 0.25, 0.25, 0.75],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 2,
  },
  {
    id: 'funk-octave-grab',
    name: 'Октавный «хват»',
    styles: ['Funk', 'Neo Soul'],
    offsets: [0, 12, 0],
    rhythm: [0.25, 0.25, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },

  {
    id: 'funk-sixteenth-descend',
    name: 'Шестнадцатые вниз',
    styles: ['Funk', 'Neo Soul'],
    offsets: [0, 3, 5, 3, 0, -2],
    rhythm: [0.25, 0.25, 0.25, 0.25, 0.25, 0.25],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'funk-chord-stab-descend',
    name: 'Стэбы со спуском',
    styles: ['Funk', 'Neo Soul'],
    offsets: [0, 7, 5, 3],
    rhythm: [0.25, 0.5, 0.5, 0.25],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'funk-groove-rock',
    name: 'Грув: аккордовая нота и ход',
    styles: ['Funk', 'Neo Soul'],
    offsets: [0, 3, 7, 5],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },

  // ───────────────────────────── Классика ──────────────────────────────
  {
    id: 'classical-arpeggio',
    name: 'Арпеджио по аккорду',
    styles: ['Classical', 'Jazz'],
    offsets: [0, 4, 7],
    rhythm: [0.5, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 3,
  },
  {
    id: 'classical-arpeggio-wide',
    name: 'Арпеджио с октавой',
    styles: ['Classical', 'Jazz'],
    offsets: [0, 7, 12],
    rhythm: [0.5, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1,
  },
  {
    id: 'classical-sequence',
    name: 'Нисходящая секвенция',
    styles: ['Classical', 'Jazz'],
    offsets: [0, -2, -4, -5, -7],
    rhythm: [0.5, 0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 2,
  },
  {
    id: 'classical-neighbour',
    name: 'Соседний ход (верхний-нижний)',
    styles: ['Classical', 'Jazz'],
    offsets: [0, 2, 1, 0],
    rhythm: [0.5, 0.5, 0.5, 1],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 2,
  },
  {
    id: 'classical-leap-return',
    name: 'Скачок и возврат',
    styles: ['Classical'],
    offsets: [0, 7, 0],
    rhythm: [0.5, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },

  {
    id: 'classical-arpeggio-down',
    name: 'Арпеджио вниз',
    styles: ['Classical', 'Jazz'],
    offsets: [0, -4, -7, -12],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'classical-alberti',
    name: 'Альберти-бас',
    styles: ['Classical'],
    offsets: [0, 4, 7, 12],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'classical-scale-run-up',
    name: 'Гамма вверх',
    styles: ['Classical', 'Jazz'],
    offsets: [0, 2, 4, 5, 7, 9, 11],
    rhythm: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },
  {
    id: 'classical-turn-return',
    name: 'Турнир и возврат',
    styles: ['Classical', 'Jazz'],
    offsets: [0, 4, 5, 4],
    rhythm: [0.5, 0.5, 0.5, 1],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },

  // ──────────────────────────────── Джаз ───────────────────────────────
  {
    id: 'jazz-enclosure-up',
    name: 'Бибоп-encLOSURE снизу',
    styles: ['Jazz'],
    offsets: [0, 1, 3, 5, 7],
    rhythm: [0.25, 0.25, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2.5,
  },
  {
    id: 'jazz-sixth-ninth',
    name: 'Квинта и секста (6-9)',
    styles: ['Jazz', 'Neo Soul'],
    offsets: [0, 9, 14],
    rhythm: [0.5, 0.5, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },
  {
    id: 'jazz-seventh-descent',
    name: 'Спуск по септаккорду',
    styles: ['Jazz'],
    offsets: [0, -2, -5, -9],
    rhythm: [0.5, 0.5, 1, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },
  {
    id: 'jazz-diatonic-climb',
    name: 'Диатонический подъём',
    styles: ['Jazz'],
    offsets: [0, 2, 4, 5, 7, 9, 11],
    rhythm: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 2,
  },
  {
    id: 'jazz-blues-line',
    name: 'Блюзовая линия',
    styles: ['Jazz'],
    offsets: [0, 3, 5, 6, 7],
    rhythm: [0.5, 0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },

  {
    id: 'jazz-quarter-note-swing',
    name: 'Свинг на четверти',
    styles: ['Jazz', 'Blues'],
    offsets: [0, 3, 5, 8],
    rhythm: [0.75, 0.25, 0.75, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'jazz-two-five-descend',
    name: 'Спуск по два-фактовому кругу',
    styles: ['Jazz', 'Neo Soul'],
    offsets: [0, -2, -4, -7],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },
  {
    id: 'jazz-high-low-answer',
    name: 'Ответ: верхняя и нижняя',
    styles: ['Jazz', 'Neo Soul'],
    offsets: [0, 12, 9, 5],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },

  // ─────────────────────────────── Кантри ──────────────────────────────
  {
    id: 'country-hammer-roll',
    name: 'Трель-фингеринг (hammer roll)',
    styles: ['Country'],
    offsets: [0, 3, 5, 6],
    rhythm: [0.25, 0.25, 0.25, 0.75],
    origin: 'chordTone',
    legato: true,
    strong: true,
    weight: 3,
  },
  {
    id: 'country-picked-line',
    name: 'Фингеринг-мелодия',
    styles: ['Country'],
    offsets: [0, 3, 5, 3],
    rhythm: [0.5, 0.5, 1, 0.5],
    origin: 'scaleTone',
    legato: true,
    strong: false,
    weight: 2.5,
  },
  {
    id: 'country-double-stop-descent',
    name: 'Double stop со спуском',
    styles: ['Country'],
    offsets: [0, 7, -2, 5],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'country-penta-run',
    name: 'Пентатоника вверх',
    styles: ['Country', 'Punk Rock'],
    offsets: [0, 3, 5, 7, 10],
    rhythm: [0.5, 0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },

  {
    id: 'country-chord-roll',
    name: 'Аккордовый перебор',
    styles: ['Country', 'Rock'],
    offsets: [0, 3, 5, 7],
    rhythm: [0.25, 0.25, 0.25, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'country-descend-lick',
    name: 'Спуск фингерингом',
    styles: ['Country', 'Blues Rock'],
    offsets: [0, -2, -3, -5],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },

  // ──────────────────────────────── Панк ───────────────────────────────
  {
    id: 'punk-root-push',
    name: 'Пульс по корню',
    styles: ['Punk Rock'],
    offsets: [0, 0, 0, 0],
    rhythm: [1, 1, 1, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 3,
  },
  {
    id: 'punk-octave-push',
    name: 'Октавный пульс',
    styles: ['Punk Rock'],
    offsets: [0, 12, 0, 12],
    rhythm: [0.25, 0.25, 0.25, 0.25],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },
  {
    id: 'punk-hook',
    name: 'Хук на пентатонике',
    styles: ['Punk Rock'],
    offsets: [0, 3, 5],
    rhythm: [0.25, 0.25, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },

  {
    id: 'punk-octave-descend',
    name: 'Октава и спуск',
    styles: ['Punk Rock', 'Rock'],
    offsets: [0, 12, 7, 0],
    rhythm: [0.25, 0.25, 0.25, 0.25],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'punk-fast-hook',
    name: 'Быстрый хук',
    styles: ['Punk Rock'],
    offsets: [0, 3, 5, 7, 10],
    rhythm: [0.25, 0.25, 0.25, 0.25, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },

  // ────────────────────────────── Нео-соул ─────────────────────────────
  {
    id: 'soul-vocal-hook',
    name: 'Вокальный хук',
    styles: ['Neo Soul'],
    offsets: [0, 3, 5, 7, 5, 3],
    rhythm: [0.25, 0.25, 0.25, 0.25, 0.25, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 3,
  },
  {
    id: 'soul-wide-sixth',
    name: 'Широкая секста',
    styles: ['Neo Soul'],
    offsets: [0, 9],
    rhythm: [1, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 2,
  },
  {
    id: 'soul-descend',
    name: 'Плавный спуск',
    styles: ['Neo Soul'],
    offsets: [0, -2, -4, -5],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 2,
  },
  {
    id: 'soul-wide-descend',
    name: 'Широкий спуск',
    styles: ['Neo Soul'],
    offsets: [0, -3, -7, -12],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'soul-syncopated-lick',
    name: 'Синкопная линия',
    styles: ['Neo Soul'],
    offsets: [0, 3, 7, 10],
    rhythm: [0.75, 0.25, 0.5, 1],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },
  {
    id: 'soul-chord-stack',
    name: 'Стек аккорда',
    styles: ['Neo Soul', 'Funk'],
    offsets: [0, 4, 7, 12],
    rhythm: [0.25, 0.25, 0.25, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },

  // ──────────────────────── Дополнительные ходы ────────────────────────
  // Второй заход по базе: ходы, которых не хватало тонким стилям
  // (гроув-метал, классика, трэш) и ходы с другим ритмом — пунктирные
  // крюки, шестнадцатые спуски, широкие арпеджио.
  {
    id: 'groove-metal-chord-stab',
    name: 'Аккордовый стэб',
    styles: ['Groove Metal', 'Metal'],
    offsets: [0, 7],
    rhythm: [0.25, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'groove-metal-descend',
    name: 'Спуск шестнадцатыми',
    styles: ['Groove Metal'],
    offsets: [0, -2, -3, -5],
    rhythm: [0.25, 0.25, 0.25, 0.75],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },
  {
    id: 'groove-metal-palm-riff',
    name: 'Рифф на квинте',
    styles: ['Groove Metal'],
    offsets: [0, 0, 7, 7],
    rhythm: [0.25, 0.25, 0.25, 0.25],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'classical-broken-chord',
    name: 'Аккорд с перебором',
    styles: ['Classical', 'Jazz'],
    offsets: [0, 7, 12, 7],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'classical-wide-step',
    name: 'Широкий ход по ступеням',
    styles: ['Classical'],
    offsets: [0, 4, 7, 11],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'classical-descending-thirds',
    name: 'Спуск терциями',
    styles: ['Classical'],
    offsets: [0, -3, -7, -10],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.2,
  },
  {
    id: 'thrash-descend-hammer',
    name: 'Быстрый спуск с задержкой',
    styles: ['Thrash Metal', 'Metal'],
    offsets: [0, -2, -5, -7],
    rhythm: [0.25, 0.25, 0.25, 0.75],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'thrash-octave-jump',
    name: 'Прыжок на октаву',
    styles: ['Thrash Metal'],
    offsets: [0, 12, 7],
    rhythm: [0.25, 0.25, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'blues-rock-chord-stabs',
    name: 'Аккордовые тычки',
    styles: ['Blues Rock', 'Rock'],
    offsets: [0, 0, 7],
    rhythm: [0.25, 0.25, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'blues-rock-shuffle-climb',
    name: 'Шатфл вверх',
    styles: ['Blues Rock', 'Blues'],
    offsets: [0, 2, 4, 7],
    rhythm: [0.75, 0.25, 0.75, 0.75],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },
  {
    id: 'rock-dotted-hook',
    name: 'Пунктирный крюк',
    styles: ['Rock', 'Hard Rock'],
    offsets: [0, 3, 7],
    rhythm: [0.75, 0.25, 1],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.5,
  },
  {
    id: 'rock-descend-sixteenths',
    name: 'Спуск шестнадцатыми',
    styles: ['Rock', 'Hard Rock'],
    offsets: [0, -2, -3, -5, -7],
    rhythm: [0.25, 0.25, 0.25, 0.25, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.5,
  },
  {
    id: 'jazz-up-beat',
    name: 'Ход на сильную долю',
    styles: ['Jazz'],
    offsets: [0, 4, 7, 12],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'jazz-descending-seventh',
    name: 'Спуск септаккордом',
    styles: ['Jazz'],
    offsets: [0, -2, -3, -7],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.2,
  },
  {
    id: 'country-triple-stop',
    name: 'Тройной стэб',
    styles: ['Country'],
    offsets: [0, 4, 7],
    rhythm: [0.5, 0.5, 0.5],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
  {
    id: 'country-descend-run',
    name: 'Спуск фингерингом вниз',
    styles: ['Country', 'Blues Rock'],
    offsets: [0, -3, -5, -7],
    rhythm: [0.5, 0.5, 0.5, 0.5],
    origin: 'scaleTone',
    legato: false,
    strong: false,
    weight: 1.2,
  },
  {
    id: 'metal-octave-pulse',
    name: 'Октавный пульс',
    styles: ['Metal', 'Thrash Metal'],
    offsets: [0, 12, 0, 12],
    rhythm: [0.25, 0.25, 0.25, 0.25],
    origin: 'chordTone',
    legato: false,
    strong: true,
    weight: 1.2,
  },
];

/** Все фигуры, уместные в стиле. */
export function figuresForStyle(genre: FretLabGenre): MelodicFigure[] {
  return PHRASE_LIBRARY.filter(figure => figure.styles.includes(genre));
}

/**
 * Фигуры, которые можно поставить на сильную долю.
 *
 * На сильной доле нужна опора — аккордовая точка или устойчивая ступень
 * гаммы, а не проходная нота.
 */
export function strongFiguresForStyle(genre: FretLabGenre): MelodicFigure[] {
  const figures = figuresForStyle(genre);
  const strong = figures.filter(figure => figure.strong);
  return strong.length > 0 ? strong : figures;
}

/**
 * Ритмическая ячейка — готовая последовательность длительностей.
 *
 * Это ритмический скелет фигуры: высоты в базе заданы, а ритм — то, что
 * реально звучит. Импровизация берёт ритм отсюда, поэтому длительности
 * всегда стоят на сетке шестнадцатых, а такт заполняется без дыр.
 */
export interface RhythmCell {
  /** Длительности нот ячейки в долях. */
  durations: number[];
  /** Суммарная длительность ячейки в долях. */
  total: number;
  /** Сколько фигур базы используют такой ритм. */
  weight: number;
  /** Жанры, в которых ячейка встречается. */
  styles: FretLabGenre[];
}

/**
 * Все ритмические ячейки базы — ритм для режима «Рандомно».
 *
 * Ячейки собираются из всей библиотеки, а не только из стиля: так ритм не
 * повторяется и не заперт в одном ходу. Вес ячейки — число фигур, которые
 * её используют, а жанры в списке нужны для усиления стилевых ритмов.
 */
export function libraryRhythmCells(): RhythmCell[] {
  const cells = new Map<string, RhythmCell>();

  PHRASE_LIBRARY.forEach(figure => {
    const key = figure.rhythm.join(',');
    const existing = cells.get(key);
    if (existing) {
      existing.weight += 1;
      figure.styles.forEach(genre => {
        if (!existing.styles.includes(genre)) existing.styles.push(genre);
      });
      return;
    }
    cells.set(key, {
      durations: figure.rhythm.slice(),
      total: figure.rhythm.reduce((sum, value) => sum + value, 0),
      weight: 1,
      styles: figure.styles.slice(),
    });
  });

  return Array.from(cells.values());
}
