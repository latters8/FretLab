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
 * Библиотека фигур.
 *
 * Ритмы указаны в долях так, как их реально играют в стиле: в блюзе
 * длинная-короткая (шuffle), в фанке — шестнадцатые, в металле — галоп.
 */
export const PHRASE_LIBRARY: MelodicFigure[] = [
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
