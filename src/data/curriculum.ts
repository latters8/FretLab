// src/data/curriculum.ts
//
// Учебный маршрут площадки: четыре уровня, по 13 уроков на каждом.
//
// Маршрут выстроен вокруг практики. Сначала инструмент и руки, потом мелодия
// и гармония, потом скорость и приёмы, потом весь гриф и идея. Каждый шаг
// маршрута — это реальный урок из EXERCISES со своим фокусом: ученик всегда
// знает, что играть сегодня и зачем.
//
// Файл — единственное место, где задаётся порядок уроков. Планы тренировок
// собираются из него автоматически, поэтому новый урок достаточно добавить в
// маршрут — и он сразу попадёт и в уровень, и в расписание.

/** Один шаг маршрута: урок и его фокус в расписании. */
export interface RouteStep {
  id: string;
  focus: string;
}

export interface RouteLevel {
  id: string;
  name: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'pro';
  /** Подзаголовок уровня. */
  theme: string;
  steps: RouteStep[];
}

/**
 * Маршрут: четыре уровня по тринадцать уроков.
 *
 * Уровень 1 — «Инструмент и руки»: механика правой и левой руки, первые
 * аккорды, гриф и первая форма пентатоники.
 * Уровень 2 — «Мелодия и гармония»: большая пентатоника, бенды, слайды,
 * легато, паттерны, арпеджио и режимы.
 * Уровень 3 — «Скорость и приёмы»: от переменного штриха до игры медиатором
 * и пальцами вместе.
 * Уровень 4 — «Весь гриф и идея»: гриф за пределами привычного, расширенные
 * гаммы, эмуляция инструментов и «неправильные» ноты.
 */
export const CURRICULUM_LEVELS: RouteLevel[] = [
  {
    id: 'beginner_plan',
    name: '🎸 Начинающий гитарист',
    level: 'beginner',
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
