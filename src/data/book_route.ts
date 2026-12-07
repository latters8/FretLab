// src/data/book_route.ts
//
// Маршрут обучения, выстроенный по книгам.
//
// Раньше уровни шли «от простого к сложному» — темы повторялись, а ученик не
// знал, в какой главе книги искать материал. Теперь площадка работает как
// путеводитель по учебникам: каждый урок указывает главу и номера примеров, а
// уровни идут в том же порядке, в котором материал расположен в книгах.
//
// Источники:
//   — Guthrie Govan, «Creative Guitar 1: Cutting-Edge Techniques» (CG1)
//   — Guthrie Govan, «Creative Guitar 2: Advanced Techniques» (CG2)
//   — Павел Забуруев, «Электрогитара. Механика взаимодействия»
//   — Frank Gambale, набор упражнений ROUND 1–7

export type BookId = 'cg1' | 'cg2' | 'zaburuev' | 'gambale';

export interface BookRef {
  /** Короткий код книги. */
  book: BookId;
  /** Глава или раздел, где лежит тема урока. */
  chapter: string;
  /** Номера примеров из книги: «4.15–4.19». */
  examples?: string;
  /** Страницы английского издания. */
  pages?: string;
}

export const BOOK_TITLES: Record<BookId, string> = {
  cg1: 'Guthrie Govan — Creative Guitar 1: Cutting-Edge Techniques',
  cg2: 'Guthrie Govan — Creative Guitar 2: Advanced Techniques',
  zaburuev: 'Павел Забуруев — «Электрогитара. Механика взаимодействия»',
  gambale: 'Frank Gambale — набор упражнений ROUND 1–7',
};

/**
 * Где искать тему каждого урока в книгах.
 *
 * Порядок ключей совпадает с маршрутом уровней: сначала инструмент и руки,
 * потом мелодика и гармония, потом скорость и приёмы, потом весь гриф и идея.
 */
export const BOOK_ROUTE: Record<string, BookRef> = {
  // ── Уровень 1: инструмент и руки ──────────────────────────────────────
  tuning_setup: {
    book: 'cg1',
    chapter: 'Глава 1. General Stuff — инструмент, настройка, струны',
    pages: 'с. 11–15',
  },
  pick_grip: {
    book: 'zaburuev',
    chapter: 'Правая рука: хват, движение, угол медиатора',
    pages: 'с. 48–83',
  },
  left_hand_setup: {
    book: 'zaburuev',
    chapter: 'Левая рука: прижим струны, положение пальцев и кисти',
    pages: 'с. 84–102',
  },
  open_chords: {
    book: 'gambale',
    chapter: 'Раздел ROUND 1–7 — первые формы и смена позиций',
    examples: 'ROUND 1–7',
  },
  chord_changes: {
    book: 'gambale',
    chapter: 'Раздел ROUND 1–7 — точная смена без остановки',
    examples: 'ROUND 1–7',
  },
  strumming_rhythm: {
    book: 'gambale',
    chapter: 'Раздел ROUND 1–7 — ровное движение медиатора',
    examples: 'ROUND 1–7',
  },
  fretboard_map: {
    book: 'cg1',
    chapter: 'Глава 2. Technique — гриф как сетка, ориентиры и октавы',
    pages: 'с. 16–54',
  },
  pentatonic_box1: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — формы минорной пентатоники',
    examples: 'Пример 4.13',
    pages: 'с. 64–108',
  },
  pentatonic_box2_3: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — соединение форм пентатоники',
    examples: 'Примеры 4.23–4.24',
  },
  first_riff: {
    book: 'gambale',
    chapter: 'Раздел ROUND 1–7 — фраза целиком, без разрывов',
    examples: 'ROUND 1–7',
  },
  tempo_control: {
    book: 'cg1',
    chapter: 'Глава 1. General Stuff — как заниматься, ровность темпа',
    pages: 'с. 11–15',
  },
  chord_progression: {
    book: 'gambale',
    chapter: 'Раздел ROUND 1–7 — прогрессия подряд',
    examples: 'ROUND 1–7',
  },

  // ── Уровень 2: мелодия и гармония ─────────────────────────────────────
  barre_chords: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — аккорды и их варианты',
    pages: 'с. 64–108',
  },
  power_chords: {
    book: 'cg1',
    chapter: 'Глава 2. Technique — короткие аккорды и приём «в ритм»',
    pages: 'с. 16–54',
  },
  chord_inversions: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — инверсии и перемещение баса',
    pages: 'с. 64–108',
  },
  double_stops: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — аккорд из двух нот',
    pages: 'с. 64–108',
  },
  blues_scale: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — «синяя» нота b5',
    pages: 'с. 64–108',
  },
  major_pentatonic: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — формы большой пентатоники',
    examples: 'Пример 4.14',
  },
  bend_vibrato: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — бенды минорной пентатоники',
    examples: 'Примеры 4.15–4.19',
  },
  sliding_notes: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — слайды как способ движения',
    examples: 'Примеры 4.20–4.22',
  },
  hammer_pull: {
    book: 'cg2',
    chapter: 'Глава 3. Legato — хаммер-он, пулл-офф и «меание» Холдсворта',
    examples: 'Примеры 3.1–3.23',
    pages: 'с. 43–56',
  },
  pentatonic_patterns: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — паттерны внутри пентатоники',
    examples: 'Примеры 4.25–4.35',
  },
  arpeggios: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — арпеджио и арпеджио-блюз',
    examples: 'Примеры 4.43–4.48',
  },
  modes: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — режимы на основе одной сетки',
    examples: 'Примеры 4.51–4.53',
  },

  // ── Уровень 3: скорость и приёмы ──────────────────────────────────────
  alternate_pick: {
    book: 'cg2',
    chapter: 'Глава 1. Alternate Picking — переменный штрих',
    examples: 'Примеры 1.1–1.44',
    pages: 'с. 11–33',
  },
  sweep_picking: {
    book: 'cg2',
    chapter: 'Глава 2. Sweep/Economy Picking — свип и «дешёвые» ноты',
    examples: 'Примеры 2.1–2.17',
    pages: 'с. 34–42',
  },
  picking_economics: {
    book: 'cg2',
    chapter: 'Глава 2. Sweep/Economy Picking — экономия правой руки',
    examples: 'Примеры 2.8–2.12',
  },
  palm_mute_tremolo: {
    book: 'cg2',
    chapter: 'Глава 1. Alternate Picking — приглушение и раскладывание акцентов',
    examples: 'Примеры 1.27–1.38',
  },
  string_skipping: {
    book: 'cg2',
    chapter: 'Глава 1. Alternate Picking — переход через струну',
    examples: 'Примеры 1.23–1.26',
  },
  speed_drills: {
    book: 'zaburuev',
    chapter: 'Упражнения на технику: тренировка ровности и силы удара',
    pages: 'с. 105–188',
  },
  tapping: {
    book: 'cg2',
    chapter: 'Глава 4. Tapping — таппинг и подготовка рук',
    examples: 'Примеры 4.1–4.22',
    pages: 'с. 57–67',
  },
  eight_finger_tapping: {
    book: 'cg2',
    chapter: 'Глава 5. Eight-Finger Tapping — обе руки на грифе',
    examples: 'Примеры 5.1–5.23',
    pages: 'с. 68–81',
  },
  pick_and_fingers: {
    book: 'cg2',
    chapter: 'Глава 6. Pick and Fingers — медиатор и пальцы вместе',
    examples: 'Примеры 6.1–6.10',
    pages: 'с. 82–85',
  },
  harmonics: {
    book: 'cg2',
    chapter: 'Глава 7. Extending the Fretboard — узлы и искусственные гармоники',
    examples: 'Примеры 7.1–7.7',
    pages: 'с. 86–96',
  },
  shuffle_rhythm: {
    book: 'cg1',
    chapter: 'Глава 3. Theory Without Tears — свинг как длинная-короткая доля',
    pages: 'с. 55–63',
  },
  comping: {
    book: 'cg1',
    chapter: 'Глава 4. Scales and Chords — аккордовый ритм-паттерн',
    pages: 'с. 64–108',
  },

  // ── Уровень 4: весь гриф и идея ──────────────────────────────────────
  extending_fretboard: {
    book: 'cg2',
    chapter: 'Глава 7. Extending the Fretboard — гриф целиком и его узлы',
    examples: 'Примеры 7.8–7.18',
  },
  extended_scales: {
    book: 'cg2',
    chapter: 'Глава 8. Extended Scales — расширенные гаммы и сдвиги позиции',
    examples: 'Примеры 8.1–8.9',
    pages: 'с. 97–103',
  },
  three_octave_scale: {
    book: 'cg2',
    chapter: 'Глава 7. Extending the Fretboard — переход через 12-й лад',
    examples: 'Примеры 7.10–7.13',
  },
  emulating_instruments: {
    book: 'cg2',
    chapter: 'Глава 9. Emulating Other Instruments — слайд-гитара и ударные',
    examples: 'Примеры 9.1–9.18',
    pages: 'с. 104–112',
  },
  wrong_notes: {
    book: 'cg2',
    chapter: 'Глава 11. The «Wrong» Notes — ноты вне гаммы',
    examples: 'Примеры 11.1–11.6',
    pages: 'с. 119–126',
  },
  modal_interchange: {
    book: 'cg2',
    chapter: 'Глава 10. New Chordal Ideas — режим на каждый аккорд прогрессии',
    examples: 'Примеры 10.1–10.18',
    pages: 'с. 113–118',
  },
  chord_melody: {
    book: 'cg2',
    chapter: 'Глава 10. New Chordal Ideas — аккордовая мелодия',
    examples: 'Примеры 10.1–10.18',
  },
  phrasing: {
    book: 'cg1',
    chapter: 'Глава 5. On the CD — африканская фраза, Aeolian Blues, Lydian Improvisation',
    examples: 'Демо 2b, 4, 7',
  },
  syncopation: {
    book: 'cg1',
    chapter: 'Глава 3. Theory Without Tears — ритм, акценты и синкопа',
    pages: 'с. 55–63',
  },
  interval_ear_training: {
    book: 'cg1',
    chapter: 'Глава 3. Theory Without Tears — интервалы и их названия',
    pages: 'с. 55–63',
  },
  song_learning: {
    book: 'cg1',
    chapter: 'Глава 2. Technique — как читать табулатуру и разбирать песню',
    pages: 'с. 16–54',
  },
  song_arrangement: {
    book: 'cg1',
    chapter: 'Глава 5. On the CD — сборка целой пьесы',
    examples: 'Демо 3, 8, 9',
  },
  play_along: {
    book: 'cg1',
    chapter: 'Глава 5. On the CD — минусовки и бэкинг-треки',
    examples: 'Backing Track 1–8',
  },
  odd_meter: {
    book: 'cg1',
    chapter: 'Глава 3. Theory Without Tears — размер, доли и акценты',
    pages: 'с. 55–63',
  },
  fingerstyle_technique: {
    book: 'cg2',
    chapter: 'Глава 6. Pick and Fingers — игра пальцами без медиатора',
    examples: 'Примеры 6.1–6.10',
  },
  final_phrase: {
    book: 'cg1',
    chapter: 'Глава 5. On the CD — собираем фразу из всех приёмов',
    examples: 'Демо 3, 4, 7',
  },
};

/** Один шаг маршрута: урок и его фокус в расписании. */
export interface RouteStep {
  id: string;
  focus: string;
}

export interface RouteLevel {
  id: string;
  name: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'pro';
  /** Книга, по которой выстроен уровень. */
  book: BookId;
  /** Подзаголовок уровня в терминах книги. */
  theme: string;
  steps: RouteStep[];
}

/**
 * Маршрут: четыре уровня по двенадцать уроков.
 *
 * Уровень 1 — «Инструмент и руки»: механика правой и левой руки, первые
 * аккорды, гриф и первая форма пентатоники.
 * Уровень 2 — «Мелодия и гармония»: большая пентатоника, бенды, слайды,
 * легато, паттерны, арпеджио и режимы — всё, что составляет материал
 * четвёртой главы Creative Guitar 1.
 * Уровень 3 — «Скорость и приёмы»: главы 1–6 Creative Guitar 2, от
 * переменного штриха до игры медиатором и пальцами вместе.
 * Уровень 4 — «Весь гриф и идея»: главы 7–11 Creative Guitar 2 — гриф за
 * пределами привычного, расширенные гаммы, эмуляция инструментов и
 * «неправильные» ноты.
 */
export const BOOK_LEVELS: RouteLevel[] = [
  {
    id: 'beginner_plan',
    name: '🎸 Начинающий гитарист',
    level: 'beginner',
    book: 'zaburuev',
    theme: 'Инструмент и руки',
    steps: [
      { id: 'tuning_setup', focus: '🔧 Инструмент, настройка, струны' },
      { id: 'pick_grip', focus: '🖐 Медиатор и правая рука' },
      { id: 'left_hand_setup', focus: '🤚 Постановка левой руки' },
      { id: 'open_chords', focus: '🎸 Открытые аккорды' },
      { id: 'chord_changes', focus: '⚡ Смена аккордов' },
      { id: 'strumming_rhythm', focus: '🥁 Ритм аккордов' },
      { id: 'tempo_control', focus: '⏱️ Метроном и ровность' },
      { id: 'fretboard_map', focus: '🗺️ Устройство грифа' },
      { id: 'pentatonic_box1', focus: '🎵 Пентатоника Box 1' },
      { id: 'pentatonic_box2_3', focus: '🎵 Соединение форм' },
      { id: 'first_riff', focus: '🎸 Первая фраза' },
      { id: 'chord_progression', focus: '🎶 Прогрессия I–IV–V–I' },
      { id: 'play_along', focus: '🎧 Играем вместе с записью' },
    ],
  },
  {
    id: 'intermediate_plan',
    name: '🔥 Средний уровень',
    level: 'intermediate',
    book: 'cg1',
    theme: 'Мелодия и гармония',
    steps: [
      { id: 'power_chords', focus: '⚡ Power-аккорды' },
      { id: 'song_learning', focus: '📜 Учим песню по табулатуре' },
      { id: 'barre_chords', focus: '💪 Барр-аккорды' },
      { id: 'chord_inversions', focus: '🔄 Инверсии аккордов' },
      { id: 'double_stops', focus: '👥 Double stops' },
      { id: 'blues_scale', focus: '🎸 Блюзовая гамма' },
      { id: 'major_pentatonic', focus: '🎵 Большая пентатоника' },
      { id: 'bend_vibrato', focus: '🎯 Бенды и вибрато' },
      { id: 'sliding_notes', focus: '🚚 Слайды' },
      { id: 'hammer_pull', focus: '🔥 Легато' },
      { id: 'pentatonic_patterns', focus: '🎼 Пентатонные паттерны' },
      { id: 'arpeggios', focus: '🧱 Арпеджио' },
      { id: 'modes', focus: '🎭 Режимы' },
    ],
  },
  {
    id: 'advanced_plan',
    name: '⚡ Продвинутый уровень',
    level: 'advanced',
    book: 'cg2',
    theme: 'Скорость и приёмы',
    steps: [
      { id: 'alternate_pick', focus: '⚡ Переменный штрих' },
      { id: 'palm_mute_tremolo', focus: '🖐 Palm-mute и тремоло' },
      { id: 'string_skipping', focus: '🔥 Скип струн' },
      { id: 'sweep_picking', focus: '🧹 Свип-пикинг' },
      { id: 'picking_economics', focus: '🪶 Экономия правой руки' },
      { id: 'speed_drills', focus: '⚡ Скорость и тренировка' },
      { id: 'tapping', focus: '👆 Таппинг' },
      { id: 'eight_finger_tapping', focus: '🖐 Таппинг восьми пальцами' },
      { id: 'pick_and_fingers', focus: '🫱 Медиатор и пальцы' },
      { id: 'fingerstyle_technique', focus: '🫱 Фингерстайл' },
      { id: 'harmonics', focus: '✨ Гармоники' },
      { id: 'shuffle_rhythm', focus: '🥷 Свинг' },
      { id: 'comping', focus: '🥁 Аккордовый ритм' },
    ],
  },
  {
    id: 'pro_plan',
    name: '👑 Профи',
    level: 'pro',
    book: 'cg2',
    theme: 'Весь гриф и идея',
    steps: [
      { id: 'extending_fretboard', focus: '🌉 Гриф за пределами привычного' },
      { id: 'three_octave_scale', focus: '🌉 Гамма на три октавы' },
      { id: 'extended_scales', focus: '🌌 Расширенные гаммы' },
      { id: 'emulating_instruments', focus: '🎭 Эмуляция инструментов' },
      { id: 'modal_interchange', focus: '🎹 Модальный обмен' },
      { id: 'chord_melody', focus: '🎼 Аккордовая мелодия' },
      { id: 'wrong_notes', focus: '♯ «Неправильные» ноты' },
      { id: 'syncopation', focus: '🥁 Синкопа' },
      { id: 'odd_meter', focus: '🎵 Смена размера' },
      { id: 'interval_ear_training', focus: '👂 Интервалы на слух' },
      { id: 'phrasing', focus: '💬 Построение фразы' },
      { id: 'song_arrangement', focus: '🎼 Аранжировка песни' },
      { id: 'final_phrase', focus: '🎓 Итоговая фраза' },
    ],
  },
];

/** Названия уровней для подзаголовка. */
export const LEVEL_BOOK_LABEL: Record<BookId, string> = {
  cg1: 'Creative Guitar 1',
  cg2: 'Creative Guitar 2',
  zaburuev: 'Забуруев',
  gambale: 'Gambale',
};
