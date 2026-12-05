// src/data/practice_module.ts

export interface Exercise {
  id: string;
  title: string;
  description: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced' | 'pro';
  category: 'chords' | 'scales' | 'rhythm' | 'technique' | 'improvisation' | 'ear_training';
  prerequisites?: string[];
  content: {
    type: 'video' | 'tab' | 'chord_diagram' | 'rhythm_pattern' | 'audio' | 'text' | 'interactive';
    data: any;
  };
  estimatedTime: string;
  tags: string[];
  goal: string;
  theory?: string;
  fingerPosition?: string;
  tips?: string[];
  chords?: string[];           // Для уроков с аккордами
  tabData?: {                  // Для уроков с табами
    notes: Array<{ string: number; fret: number; duration: string; technique?: string }>;
    key?: string;
    mode?: string;
  };
  audioExample?: string;
  practiceSteps?: string[];
  displayType?: 'chords' | 'tab' | 'both' | 'text'; // 🔥 НОВОЕ: что показывать в модалке
}

export interface PracticePlan {
  id: string;
  name: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'pro';
  exercises: Exercise[];
  schedule: {
    day: number;
    exercises: string[];
    focus: string;
  }[];
  totalWeeks: number;
}

export interface UserProgress {
  completedExercises: string[];
  currentLevel: 'beginner' | 'intermediate' | 'advanced' | 'pro';
  practiceStreak: number;
  lastPracticeDate: string;
  skillLevels: {
    chords: number;
    scales: number;
    rhythm: number;
    technique: number;
    improvisation: number;
    ear_training: number;
  };
}

// ============================================================
// 🔥 ОБНОВЛЕННЫЕ УРОКИ С КОНТЕНТОМ
// ============================================================

export const EXERCISES: Exercise[] = [
  // ============================================================
  // УРОК 1: ОТКРЫТЫЕ АККОРДЫ
  // ============================================================
  {
    id: 'open_chords',
    title: '🎸 Урок 1: Открытые аккорды (C, G, D, A, E)',
    description: 'Освой 5 основных открытых аккордов. Эти аккорды — фундамент всей гитарной музыки.',
    difficulty: 'beginner',
    category: 'chords',
    content: { 
      type: 'interactive', 
      data: {
        chords: [
          { name: 'C', frets: ['x', 3, 2, 0, 1, 0], baseFret: 1 },
          { name: 'G', frets: [3, 2, 0, 0, 0, 3], baseFret: 1 },
          { name: 'D', frets: ['x', 'x', 0, 2, 3, 2], baseFret: 1 },
          { name: 'A', frets: ['x', 0, 2, 2, 2, 0], baseFret: 1 },
          { name: 'E', frets: [0, 2, 2, 1, 0, 0], baseFret: 1 }
        ]
      }
    },
    estimatedTime: '15 min',
    tags: ['chords', 'open', 'beginner', 'lesson1'],
    goal: 'Играть 5 открытых аккордов чисто и без задержек',
    theory: 'Открытые аккорды — это аккорды, в которых используются открытые (незажатые) струны. Они звучат ярко и полно. Это первые аккорды, которые осваивает каждый гитарист.',
    fingerPosition: 'Пальцы нумеруются: 1 — указательный, 2 — средний, 3 — безымянный, 4 — мизинец.\n\nC: 3-й палец на 3-м ладу 5-й струны, 2-й на 2-м ладу 4-й струны, 1-й на 1-м ладу 2-й струны.\nG: 2-й на 3-м ладу 6-й струны, 1-й на 2-м ладу 5-й струны, 3-й на 3-м ладу 1-й струны.\nD: 1-й на 2-м ладу 3-й струны, 3-й на 3-м ладу 2-й струны, 2-й на 2-м ладу 1-й струны.\nA: 1-й на 2-м ладу 4-й струны, 2-й на 2-м ладу 3-й струны, 3-й на 2-м ладу 2-й струны.\nE: 2-й на 2-м ладу 5-й струны, 3-й на 2-м ладу 4-й струны, 1-й на 1-м ладу 3-й струны.',
    tips: [
      'Нажимай струны кончиками пальцев, близко к ладовому порожку.',
      'Следи, чтобы пальцы не касались соседних струн (глушили их).'
    ],
    chords: ['C', 'G', 'D', 'A', 'E'],
    audioExample: 'C-G-D-A-E прогрессия в 4/4',
    practiceSteps: [
      '1. Поставь аккорд C. Проверь каждую струну (кроме 6-й) — все должны звучать.',
      '2. Поставь аккорд G. Проверь все струны.',
      '3. Переключайся между C и G. Считай: 1-2-3-4, на каждый счет — удар по струнам.'
    ],
    displayType: 'chords' // 🔥 Показываем аккорды
  },

  // ============================================================
  // УРОК 2: БЫСТРЫЕ ПЕРЕКЛЮЧЕНИЯ
  // ============================================================
  {
    id: 'chord_changes',
    title: '⚡ Урок 2: Быстрые переключения аккордов',
    description: 'Научись переключаться между открытыми аккордами без задержек.',
    difficulty: 'beginner',
    category: 'chords',
    prerequisites: ['open_chords'],
    content: { 
      type: 'rhythm_pattern', 
      data: {
        pattern: '↓ ↓↓ ↓↓ ↓',
        chords: ['C', 'G', 'Am', 'F']
      }
    },
    estimatedTime: '15 min',
    tags: ['chords', 'rhythm', 'beginner', 'lesson2'],
    goal: 'Переключаться между аккордами за 1 секунду',
    theory: 'Быстрое переключение аккордов — ключевой навык ритм-гитариста. Секрет в том, чтобы пальцы двигались одновременно, а не по очереди.',
    fingerPosition: 'Используй "якорные" пальцы — те, которые остаются на тех же струнах при смене аккорда.\n\nC → G: средний палец (2) остается на 2-м ладу 4-й струны.\nC → Am: безымянный (3) остается на 2-м ладу 4-й струны.',
    tips: [
      'Сначала двигайся медленно, но осознанно.',
      'Используй общие пальцы между аккордами (якорные пальцы).'
    ],
    chords: ['C', 'G', 'Am', 'F'],
    audioExample: 'C-G-Am-F прогрессия в ритме 4/4',
    practiceSteps: [
      '1. Тренируй C → G: поставь C, затем G. Повтори 20 раз.',
      '2. Тренируй G → D: поставь G, затем D. Повтори 20 раз.'
    ],
    displayType: 'chords'
  },

  // ============================================================
  // УРОК 3: ПЕНТАТОНИКА (ТАБЫ)
  // ============================================================
  {
    id: 'pentatonic_box1',
    title: '🎵 Урок 3: Пентатоника Box 1',
    description: 'Первая форма пентатоники — самая популярная позиция для соло на гитаре.',
    difficulty: 'beginner',
    category: 'scales',
    content: { 
      type: 'tab', 
      data: {
        scale: 'Am Pentatonic Box 1',
        tab: 'E|-----------------5-8-|\nB|---------------5-8---|\nG|-------------5-7-----|\nD|-----------5-7-------|\nA|---------5-7---------|\nE|-------5-8-----------|',
        notes: ['A', 'C', 'D', 'E', 'G']
      }
    },
    estimatedTime: '15 min',
    tags: ['scales', 'pentatonic', 'beginner', 'lesson3'],
    goal: 'Играть пентатонику Box 1 вверх и вниз',
    theory: 'Пентатоника — гамма из 5 нот. Минорная пентатоника: 1-b3-4-5-b7.',
    fingerPosition: 'Box 1 начинается с 5-го лада (A минор)',
    tips: [
      'Играй гамму медленно, кончиками пальцев.',
      'Чередуй удары медиатора: вниз-вверх-вниз-вверх.'
    ],
    audioExample: 'Am pentatonic Box 1 — вверх и вниз',
    practiceSteps: [
      '1. Сыграй гамму вверх от 6-й струны к 1-й.',
      '2. Сыграй гамму вниз от 1-й струны к 6-й.'
    ],
    displayType: 'tab',
    tabData: {
      notes: [
        { string: 5, fret: 5, duration: 'eighth' },
        { string: 5, fret: 8, duration: 'eighth' },
        { string: 4, fret: 5, duration: 'eighth' },
        { string: 4, fret: 7, duration: 'eighth' },
        { string: 3, fret: 5, duration: 'eighth' },
        { string: 3, fret: 7, duration: 'eighth' },
        { string: 2, fret: 5, duration: 'eighth' },
        { string: 2, fret: 8, duration: 'eighth' },
        { string: 1, fret: 5, duration: 'eighth' },
        { string: 1, fret: 8, duration: 'eighth' }
      ],
      key: 'A',
      mode: 'minor'
    }
  },

  // ============================================================
  // УРОК 4: БЛЮЗОВАЯ ГАММА (ТАБЫ)
  // ============================================================
  {
    id: 'blues_scale',
    title: '🎸 Урок 4: Блюзовая гамма',
    description: 'Добавь блюзовую ноту (b5) в пентатонику — получишь характерный блюзовый звук.',
    difficulty: 'intermediate',
    category: 'scales',
    prerequisites: ['pentatonic_box1'],
    content: { 
      type: 'tab', 
      data: {
        scale: 'A Blues Scale',
        tab: 'A-C-D-Eb-E-G',
        positions: 'Box 1 с добавлением Eb на 6-й ладу 5-й струны'
      }
    },
    estimatedTime: '15 min',
    tags: ['scales', 'blues', 'intermediate', 'lesson4'],
    goal: 'Использовать блюзовую ноту в импровизации',
    theory: 'Блюзовая гамма = минорная пентатоника + b5 ступень (синяя нота).',
    fingerPosition: 'В Box 1 добавляется Eb (6-й лад на 5-й струне) между D (5 лад) и E (7 лад).',
    tips: [
      'Блюзовая нота — это "грязная" нота. Она не должна звучать чисто, она создает напряжение.',
      'Используй блюзовую ноту как проходящую, не задерживайся на ней надолго.'
    ],
    audioExample: 'A blues scale с блюзовыми бендами',
    practiceSteps: [
      '1. Сыграй пентатонику Box 1, добавь Eb на 6-м ладу 5-й струны.',
      '2. Сыграй блюзовую гамму вверх и вниз.'
    ],
    displayType: 'tab',
    tabData: {
      notes: [
        { string: 5, fret: 5, duration: 'eighth' },
        { string: 5, fret: 6, duration: 'eighth', technique: 'bend' },
        { string: 5, fret: 7, duration: 'eighth' },
        { string: 4, fret: 5, duration: 'eighth' },
        { string: 4, fret: 7, duration: 'eighth' },
        { string: 3, fret: 5, duration: 'eighth' },
        { string: 3, fret: 7, duration: 'eighth' }
      ],
      key: 'A',
      mode: 'blues'
    }
  },

  // ============================================================
  // УРОК 5: ЛЕГАТО (ТАБЫ)
  // ============================================================
  {
    id: 'hammer_pull',
    title: '🔥 Урок 5: Легато (Hammer-on & Pull-off)',
    description: 'Освой технику легато — связную игру без щипка правой руки.',
    difficulty: 'intermediate',
    category: 'technique',
    prerequisites: ['pentatonic_box1'],
    content: { 
      type: 'interactive', 
      data: {
        techniques: ['Hammer-on', 'Pull-off'],
        examples: [
          { technique: 'hammer', from: 5, to: 7, string: 4 },
          { technique: 'pull', from: 7, to: 5, string: 4 }
        ]
      }
    },
    estimatedTime: '15 min',
    tags: ['technique', 'legato', 'intermediate', 'lesson5'],
    goal: 'Исполнять легато на любой позиции',
    theory: 'Легато — это игра связно, без пауз между нотами.',
    fingerPosition: 'Hammer-on: сыграй ноту правой рукой → ударь левой по следующему ладу.\nPull-off: зажми две ноты → сыграй нижнюю → срывая палец, извлеки верхнюю.',
    tips: [
      'Для хаммера ударь пальцем с силой и точностью.',
      'Для пулла — резкий срыв пальца вниз (в сторону струны).'
    ],
    audioExample: 'Legato runs on pentatonic Box 1',
    practiceSteps: [
      '1. Тренируй hammer-on: 5-7 на 4-й струне. Повтори 20 раз.',
      '2. Тренируй pull-off: 7-5 на 4-й струне. Повтори 20 раз.'
    ],
    displayType: 'tab',
    tabData: {
      notes: [
        { string: 3, fret: 5, duration: 'eighth' },
        { string: 3, fret: 7, duration: 'eighth', technique: 'hammer' },
        { string: 3, fret: 5, duration: 'eighth', technique: 'pull' },
        { string: 3, fret: 7, duration: 'eighth', technique: 'hammer' },
        { string: 3, fret: 5, duration: 'eighth', technique: 'pull' }
      ],
      key: 'A',
      mode: 'minor'
    }
  },

  // ============================================================
  // УРОК 6: БЕНДЫ И ВИБРАТО (ПРОДВИНУТЫЙ)
  // ============================================================
  {
    id: 'bend_vibrato',
    title: '🎯 Урок 6: Бенды и вибрато',
    description: 'Тяни струну вверх до нужной ноты и держи её — так звучат самые узнаваемые соло.',
    difficulty: 'advanced',
    category: 'technique',
    prerequisites: ['blues_scale'],
    content: {
      type: 'interactive',
      data: {
        techniques: ['Bend', 'Vibrato'],
        examples: [
          { technique: 'bend', from: 8, to: 10, string: 4 },
          { technique: 'bend', from: 5, to: 7, string: 3 }
        ]
      }
    },
    estimatedTime: '20 min',
    tags: ['technique', 'bend', 'vibrato', 'advanced'],
    goal: 'Бенд точно в тон и ровное вибрато после него',
    theory: 'Бенд — это не «выше», а «точно в ноту». Сначала найди опорную ноту, потом тяни струну, пока она не сравняется с целевой.\nВибрато делают пальцем правой руки: палец вращается вокруг оси, струна остаётся в одной плоскости.',
    fingerPosition: 'Опорный палец упирается в лад, рабочий тянет струну вверх. В примере — 8 на 4-й струне с подтягиванием до 10.',
    tips: [
      'Сначала добейся чистой ноты на бенде — вибрато добавляешь потом.',
      'Бенд держи до конца длительности: короткий бенд звучит как случайность.',
      'Сравнивай на слух с открытой струной — так слышно фальшь.'
    ],
    audioExample: 'Бенд 8→10 на 4-й струне с вибрато',
    practiceSteps: [
      '1. Сыграй 8 на 4-й струне и потяни до 10 — должно звучать как чистая десятка.',
      '2. Сравни с нотой на 10-м ладу 4-й струны: разница в высоте слышна.',
      '3. Добавь вибрато: держи ноту и качай пальцем.'
    ],
    displayType: 'tab',
    tabData: {
      notes: [
        { string: 4, fret: 7, duration: 'eighth' },
        { string: 4, fret: 8, duration: 'eighth', technique: 'bend' },
        { string: 4, fret: 10, duration: 'quarter', technique: 'bend' },
        { string: 4, fret: 8, duration: 'eighth', technique: 'vibrato' },
        { string: 4, fret: 7, duration: 'quarter' }
      ],
      key: 'A',
      mode: 'minor'
    }
  },

  // ============================================================
  // УРОК 7: АЛЬТЕРНАТИВНАЯ АТАКА (ПРОДВИНУТЫЙ)
  // ============================================================
  {
    id: 'alternate_pick',
    title: '⚡ Урок 7: Альтернативная атака',
    description: 'Удар-вниз, удар-вверх, удар-вниз… Ритм перестаёт зависеть от правой руки.',
    difficulty: 'advanced',
    category: 'rhythm',
    prerequisites: ['hammer_pull'],
    content: {
      type: 'rhythm_pattern',
      data: {
        pattern: 'down-up-down-up',
        subdivision: '1/16',
        focus: 'Ровная атака без акцентов'
      }
    },
    estimatedTime: '20 min',
    tags: ['rhythm', 'picking', 'advanced'],
    goal: 'Ровная шестнадцатая атака без замаха',
    theory: 'Альтернативная атака — основа ритма: медиатор ходит только в одну сторону и возвращается, а не замахивается. От этого темп не плавает.',
    fingerPosition: 'Движение кисти минимальное — работает предплечье, кисть почти не двигается.',
    tips: [
      'Считай «и-раз» вслух: удар на счёт, возврат между.',
      'Первые дни играй на одной струне — важна не скорость, а чёткость удара.',
      'Проверь себя: если удар звучит на «раз» и на «и» одинаково — ритм ровный.'
    ],
    audioExample: 'Шестнадцатая атака вверх-вниз',
    practiceSteps: [
      '1. Играй 4–6–8 на 5-й струне, чередуя удар вниз и вверх.',
      '2. Добавь соседние ноты: 5-7-8-7-5-7.',
      '3. Запиши себя и сравни ровность атаки.'
    ],
    displayType: 'tab',
    tabData: {
      notes: [
        { string: 5, fret: 5, duration: 'sixteenth' },
        { string: 5, fret: 7, duration: 'sixteenth' },
        { string: 5, fret: 8, duration: 'sixteenth' },
        { string: 5, fret: 7, duration: 'sixteenth' },
        { string: 4, fret: 5, duration: 'sixteenth' },
        { string: 4, fret: 7, duration: 'sixteenth' },
        { string: 3, fret: 5, duration: 'sixteenth' },
        { string: 3, fret: 7, duration: 'sixteenth' }
      ],
      key: 'A',
      mode: 'minor'
    }
  },

  // ============================================================
  // УРОК 8: СВИП (ПРОДВИНУТЫЙ)
  // ============================================================
  {
    id: 'sweep_picking',
    title: '🧹 Урок 8: Свип-пикинг',
    description: 'Одно непрерывное движение медиатора по нескольким струнам — арпеджио звучит как одно целое.',
    difficulty: 'advanced',
    category: 'technique',
    prerequisites: ['alternate_pick'],
    content: {
      type: 'tab',
      data: {
        arpeggio: 'Em',
        technique: 'sweep',
        tip: 'Медиатор не останавливается между струнами — он скользит.'
      }
    },
    estimatedTime: '25 min',
    tags: ['technique', 'sweep', 'arpeggio', 'advanced'],
    goal: 'Арпеджио одним движением медиатора',
    theory: 'Свип — это арпеджио, сыгранное непрерывным движением. Смысл в том, чтобы между нотами не было пауз: звучит одна линия.',
    fingerPosition: 'Медиатор ведётся по дуге, кисть поворачивается; свободные пальцы правой руки придерживают соседние струны.',
    tips: [
      'Сначала добейся ровной атаки каждой ноты по отдельности.',
      'Затем плавно соедини ноты, не отрывая медиатор от струн.',
      'Свип слабеет, если медиатор отрывается от струны между нотами.'
    ],
    audioExample: 'Арпеджио Em свипом вверх',
    practiceSteps: [
      '1. Сыграй арпеджио Em по одной ноте: 6-0, 6-3, 5-2, 4-2, 3-2, 2-0, 1-0.',
      '2. Соедини ноты плавным движением медиатора.',
      '3. Добавь обратное движение — вниз по тем же струнам.'
    ],
    displayType: 'tab',
    tabData: {
      notes: [
        { string: 6, fret: 0, duration: 'sixteenth' },
        { string: 6, fret: 3, duration: 'sixteenth' },
        { string: 5, fret: 2, duration: 'sixteenth' },
        { string: 4, fret: 2, duration: 'sixteenth' },
        { string: 3, fret: 2, duration: 'sixteenth' },
        { string: 2, fret: 0, duration: 'sixteenth' },
        { string: 1, fret: 0, duration: 'quarter' }
      ],
      key: 'E',
      mode: 'minor'
    }
  },

  // ============================================================
  // УРОК 9: ПЕНТАТОНИКА BOX 2 И BOX 3 (ПРОДВИНУТЫЙ)
  // ============================================================
  {
    id: 'pentatonic_box2_3',
    title: '🎵 Урок 9: Пентатоника Box 2 и Box 3',
    description: 'Продолжение пентатоники вверх по грифу — те же пять нот, другие позиции.',
    difficulty: 'advanced',
    category: 'scales',
    prerequisites: ['blues_scale'],
    content: {
      type: 'tab',
      data: {
        scale: 'Am Pentatonic Box 2',
        positions: 'Box 2 начинается с 8-го лада 6-й струны, Box 3 — с 10-го лада 5-й струны'
      }
    },
    estimatedTime: '25 min',
    tags: ['scales', 'pentatonic', 'advanced'],
    goal: 'Свободно переходить между позициями пентатоники',
    theory: 'Позиции пентатоники — это одна и та же пять нот, разложенные по грифу. Box 2 и Box 3 дают доступ к верхнему регистру, не меняя звучания.',
    fingerPosition: 'Box 2: 8-й лад 6-й струны. Box 3: 10-й лад 5-й струны.',
    tips: [
      'Соединяй позиции через 6-ю струну — переход звучит без разрыва.',
      'Не играй позицию «по памяти»: проверяй звучание опорной ноты.',
      'Box 2 удобна для соло в высоком регистре, Box 3 — для переходов наверх.'
    ],
    audioExample: 'Box 2 пентатоники A minor вверх и вниз',
    practiceSteps: [
      '1. Сыграй Box 2 с 8-го лада 6-й струны вверх до 1-й струны.',
      '2. Сыграй вниз, затем уйди в Box 3 — вверх, до 12-го лада 1-й струны.',
      '3. Повтори связку Box 2 → Box 3 в одну фразу.'
    ],
    displayType: 'tab',
    tabData: {
      notes: [
        { string: 6, fret: 8, duration: 'eighth' },
        { string: 6, fret: 10, duration: 'eighth' },
        { string: 5, fret: 8, duration: 'eighth' },
        { string: 5, fret: 10, duration: 'eighth' },
        { string: 4, fret: 8, duration: 'eighth' },
        { string: 4, fret: 10, duration: 'eighth' },
        { string: 3, fret: 8, duration: 'eighth' },
        { string: 3, fret: 10, duration: 'eighth' },
        { string: 2, fret: 8, duration: 'eighth' },
        { string: 2, fret: 10, duration: 'eighth' },
        { string: 1, fret: 8, duration: 'eighth' },
        { string: 1, fret: 10, duration: 'eighth' }
      ],
      key: 'A',
      mode: 'minor'
    }
  },

  // ============================================================
  // УРОК 10: СКИП СТРУН (МАСТЕР)
  // ============================================================
  {
    id: 'string_skipping',
    title: '🔥 Урок 10: Скип струн',
    description: 'Переход через струну целиком — звук, который отличает игрока от слушателя.',
    difficulty: 'pro',
    category: 'technique',
    prerequisites: ['sweep_picking'],
    content: {
      type: 'tab',
      data: {
        technique: 'string skipping',
        idea: 'Движение идёт через струну: 6-я → 4-я → 3-я → 2-я → 1-я.'
      }
    },
    estimatedTime: '30 min',
    tags: ['technique', 'skipping', 'pro'],
    goal: 'Чистые переходы через струны в быстром темпе',
    theory: 'Скип струн — это не техника, а привычка грифов. Рука переносится через струну, не задерживаясь на промежуточной.',
    fingerPosition: 'Каждая нота — отдельная позиция; рука переносится целиком, а не «дотягивается» до следующей струны.',
    tips: [
      'Сначала играй в 4-разовом ритме: успеваешь — усложняй.',
      'Смотри не на лады, а на головку медиатора: она показывает, куда идти.',
      'Ошибка — зависнуть на пропущенной струне; её слышно как «залипание».'
    ],
    audioExample: 'Скип струн по пентатонике A minor',
    practiceSteps: [
      '1. Сыграй скип целыми долями: 6-5, 4-7, 3-5, 2-6, 1-3.',
      '2. Переведи в восьмые, затем в шестнадцатые.',
      '3. Сыграй фразу из «Легендарных соло» и повтори её со скипом.'
    ],
    displayType: 'tab',
    tabData: {
      notes: [
        { string: 6, fret: 5, duration: 'eighth' },
        { string: 4, fret: 7, duration: 'eighth' },
        { string: 3, fret: 5, duration: 'eighth' },
        { string: 2, fret: 6, duration: 'eighth' },
        { string: 1, fret: 3, duration: 'eighth' },
        { string: 6, fret: 7, duration: 'quarter' }
      ],
      key: 'A',
      mode: 'minor'
    }
  },

  // ============================================================
  // УРОК 11: ТАППИНГ (МАСТЕР)
  // ============================================================
  {
    id: 'tapping',
    title: '👆 Урок 11: Таппинг',
    description: 'Обе руки на грифе: правой струну бьёт левая рука — так играют в две октавы сразу.',
    difficulty: 'pro',
    category: 'technique',
    prerequisites: ['string_skipping'],
    content: {
      type: 'interactive',
      data: {
        techniques: ['Tapping', 'Legato'],
        examples: [
          { technique: 'tap', from: 12, to: 15, string: 5 }
        ]
      }
    },
    estimatedTime: '30 min',
    tags: ['technique', 'tapping', 'pro'],
    goal: 'Таппинг на две октавы без замаха',
    theory: 'Таппинг — это легато, у которого правую руку подменяет левая. Удар идёт по ладу, а не по струне, поэтому палец прилипает и нота звучит ровно.',
    fingerPosition: 'Левая рука бьёт по ладам 12–15 на 5-й и 4-й струнах, правая играет ниже.',
    tips: [
      'Сначала отработай удар по ладу без звука — почувствуй, как палец прилипает.',
      'Бей сразу двумя пальцами: 12 и 15 одновременно — так звучит октава.',
      'Не дави сильнее, чем нужно: лишнее усилие сбивает высоту.'
    ],
    audioExample: 'Таппинг по пентатонике A minor на 12-м ладу',
    practiceSteps: [
      '1. Постучи пальцами по ладам 12 и 15 на 5-й струне — без звука.',
      '2. Добавь звук: 12-15 на 5-й струне, потом то же на 4-й.',
      '3. Соедини: 5-12, 5-15, 4-12, 4-15, 3-12.'
    ],
    displayType: 'tab',
    tabData: {
      notes: [
        { string: 5, fret: 12, duration: 'sixteenth', technique: 'hammer' },
        { string: 5, fret: 15, duration: 'sixteenth', technique: 'hammer' },
        { string: 4, fret: 12, duration: 'sixteenth', technique: 'hammer' },
        { string: 4, fret: 15, duration: 'sixteenth', technique: 'hammer' },
        { string: 3, fret: 12, duration: 'sixteenth', technique: 'hammer' },
        { string: 3, fret: 15, duration: 'sixteenth', technique: 'hammer' },
        { string: 2, fret: 12, duration: 'sixteenth', technique: 'hammer' },
        { string: 2, fret: 15, duration: 'sixteenth', technique: 'hammer' },
        { string: 1, fret: 12, duration: 'quarter' }
      ],
      key: 'A',
      mode: 'minor'
    }
  },

  // ============================================================
  // УРОК 12: МОДАЛЬНЫЙ ОБМЕН (МАСТЕР)
  // ============================================================
  {
    id: 'modal_interchange',
    title: '🎭 Урок 12: Модальный обмен',
    description: 'Бери аккорды у соседней тональности — и соло перестаёт быть «гаммой по букве».',
    difficulty: 'pro',
    category: 'improvisation',
    prerequisites: ['pentatonic_box2_3'],
    content: {
      type: 'interactive',
      data: {
        chords: ['Am', 'Dm', 'E', 'E7', 'D7'],
        idea: 'E и E7 — из A major, D7 — из D Dorian. Гармония меняет цвет, а пентатоника остаётся.'
      }
    },
    estimatedTime: '30 min',
    tags: ['improvisation', 'harmony', 'modal', 'pro'],
    goal: 'Импровизировать под заимствованные аккорды',
    theory: 'Модальный обмен — это заимствование аккордов из параллельной тональности. В A minor можно взять E major и E7 из A major, а D7 — из D Dorian: звук меняется, а пентатоника остаётся привычной.',
    fingerPosition: 'Аккорды берутся в открытой форме или в виде power-аккордов на 5-й струне.',
    tips: [
      'Сначала проиграй круг аккордов и услышь, где меняется цвет.',
      'Импровизируй только тониками пентатоники — гармония слышна иначе.',
      'E7 требует G# — это и есть «заимствованный» звук.'
    ],
    audioExample: 'Am — Dm — E7 — D7 в A minor',
    practiceSteps: [
      '1. Сыграй Am — Dm — E — E7 — D7 по два такта.',
      '2. На каждом аккорде импровизируй четыре такта пентатоникой A minor.',
      '3. Повтори, меняя порядок аккордов.'
    ],
    displayType: 'chords',
    chords: ['Am', 'Dm', 'E', 'E7', 'D7']
  },

  // ============================================================
  // УРОК 13: НЕРОВНЫЕ РАЗМЕРЫ (МАСТЕР)
  // ============================================================
  {
    id: 'odd_meter',
    title: '🎵 Урок 13: Смена размера (7/8, 5/4)',
    description: 'Такт, в котором не четыре доли, а три или две с половиной — и счёт идёт не по привычке.',
    difficulty: 'pro',
    category: 'rhythm',
    prerequisites: ['alternate_pick'],
    content: {
      type: 'rhythm_pattern',
      data: {
        patterns: [
          { name: '7/8 — 2+2+3', grouping: '2+2+3', accents: 'сильная на первой доле каждой группы' },
          { name: '5/4 — 3+2', grouping: '3+2', accents: 'сильная на первой доле каждой группы' }
        ],
        idea: 'Размер не меняет темп — меняется длина доли и то, где стоит акцент.'
      }
    },
    estimatedTime: '30 min',
    tags: ['rhythm', 'meter', 'odd', 'pro'],
    goal: 'Держать 7/8 и 5/4 без сбивания',
    theory: 'В 7/8 семь восьмых делятся не на равные группы: 2+2+3. В 5/4 — 3+2. Пока акценты не расставлены, размер не слышен.',
    fingerPosition: 'Акценты ставятся правой рукой: сильная доля громче, слабая — тише.',
    tips: [
      'Сначала проговори ритм голосом: «раз-два, раз-два, раз-раз-раз».',
      'Потом добавь одно слово на группу — так слышно ошибку.',
      'Не меняй темп при переходе: меняется только счёт.'
    ],
    audioExample: 'Один и тот же рисунок в 4/4, 7/8 и 5/4',
    practiceSteps: [
      '1. Разыграй счёт «2+2+3» на барабанах — без гитары.',
      '2. Перенеси тот же счёт на ритм-паттерн на 6-й струне.',
      '3. Сравни: один и тот же рисунок в 4/4 и в 7/8 звучит по-разному.'
    ],
    displayType: 'text'
  },

  // ============================================================
  // УРОК 14: ИНТЕРВАЛЫ НА СЛУХ (МАСТЕР)
  // ============================================================
  {
    id: 'interval_ear_training',
    title: '👂 Урок 14: Интервалы на слух',
    description: 'Узнавай интервал раньше, чем увидишь его на грифе — это и есть слух гитариста.',
    difficulty: 'pro',
    category: 'ear_training',
    prerequisites: [],
    content: {
      type: 'text',
      data: {
        intervals: [
          { name: 'м3', semitones: 3, hint: 'Звучит тревожно — « плачущий» интервал' },
          { name: 'б3', semitones: 4, hint: 'Тёплая терция, основа блюза' },
          { name: 'ч4', semitones: 5, hint: 'Чистая, «открытая» четверть' },
          { name: 'ч5', semitones: 7, hint: 'Пустая квинта, основа power-аккордов' },
          { name: 'б6', semitones: 9, hint: 'Широкий, «кеплеровский» интервал' },
          { name: 'окт', semitones: 12, hint: 'Та же нота на другой высоте' }
        ],
        idea: 'Интервал узнаётся не нотой, а расстоянием между двумя нотами.'
      }
    },
    estimatedTime: '25 min',
    tags: ['ear_training', 'intervals', 'pro'],
    goal: 'Определять интервал на слух',
    theory: 'Слух работает не с нотами, а с расстояниями. Пока ухо не слышит интервал, гриф остаётся шпаргалкой; когда слышит — гриф можно не смотреть.',
    fingerPosition: 'Не требуется: сначала слушай, потом проверяй на грифе.',
    tips: [
      'Начни с чистых интервалов — м3, ч4, ч5, октава.',
      'Поймай «чистую» пару: сыграй интервал на грифе и сразу повтори на слух.',
      'Проверяй себя вслепую: кто-то играет интервал, ты называешь.'
    ],
    audioExample: 'Интервалы от м3 до октавы — вслепую',
    practiceSteps: [
      '1. Сыграй м3, ч4, ч5, октаву — запомни, как они звучат.',
      '2. Возьми любой аккорд из раздела «Модальный обмен» и найди в нём интервалы.',
      '3. Слушай соло из «Легендарных соло» и отмечай интервалы, которые узнаёшь.'
    ],
    displayType: 'text'
  }
];

// ============================================================
// ПЛАНЫ ТРЕНИРОВОК
// ============================================================

export const PRACTICE_PLANS: PracticePlan[] = [
  {
    id: 'beginner_plan',
    name: '🎸 Начинающий гитарист',
    level: 'beginner',
    exercises: EXERCISES.filter(e => e.difficulty === 'beginner'),
    schedule: [
      { day: 1, exercises: ['open_chords'], focus: '🎸 Открытые аккорды' },
      { day: 2, exercises: ['chord_changes'], focus: '⚡ Быстрые переключения' },
      { day: 3, exercises: ['pentatonic_box1'], focus: '🎵 Пентатоника' },
      { day: 4, exercises: ['open_chords', 'chord_changes'], focus: '🔄 Повтор' },
      { day: 5, exercises: ['pentatonic_box1', 'chord_changes'], focus: '🎯 Комбинирование' }
    ],
    totalWeeks: 2
  },
  {
    id: 'intermediate_plan',
    name: '🔥 Средний уровень',
    level: 'intermediate',
    exercises: EXERCISES.filter(e => e.difficulty === 'intermediate'),
    schedule: [
      { day: 1, exercises: ['blues_scale'], focus: '🎸 Блюзовая гамма' },
      { day: 2, exercises: ['hammer_pull'], focus: '🔥 Легато' },
      { day: 3, exercises: ['blues_scale', 'hammer_pull'], focus: '🔄 Повтор' }
    ],
    totalWeeks: 3
  },
  {
    id: 'advanced_plan',
    name: '⚡ Продвинутый гитарист',
    level: 'advanced',
    exercises: EXERCISES.filter(e => e.difficulty === 'advanced'),
    schedule: [
      { day: 1, exercises: ['bend_vibrato'], focus: '🎯 Бенды и вибрато' },
      { day: 2, exercises: ['alternate_pick'], focus: '⚡ Альтернативная атака' },
      { day: 3, exercises: ['sweep_picking'], focus: '🧹 Свип-пикинг' },
      { day: 4, exercises: ['pentatonic_box2_3'], focus: '🎵 Позиции пентатоники' },
      { day: 5, exercises: ['bend_vibrato', 'alternate_pick'], focus: '🔄 Повтор' }
    ],
    totalWeeks: 4
  },
  {
    id: 'pro_plan',
    name: '👑 Мастер',
    level: 'pro',
    exercises: EXERCISES.filter(e => e.difficulty === 'pro'),
    schedule: [
      { day: 1, exercises: ['string_skipping'], focus: '🔥 Скип струн' },
      { day: 2, exercises: ['tapping'], focus: '👆 Таппинг' },
      { day: 3, exercises: ['modal_interchange'], focus: '🎭 Модальный обмен' },
      { day: 4, exercises: ['odd_meter'], focus: '🎵 Смена размера' },
      { day: 5, exercises: ['interval_ear_training'], focus: '👂 Интервалы на слух' },
      { day: 6, exercises: ['string_skipping', 'tapping'], focus: '🔄 Повтор' }
    ],
    totalWeeks: 6
  }
];

// ============================================================
// ХЕЛПЕРЫ (без изменений)
// ============================================================

export const getUserProgress = (): UserProgress => {
  return {
    completedExercises: [],
    currentLevel: 'beginner',
    practiceStreak: 0,
    lastPracticeDate: new Date().toISOString().split('T')[0],
    skillLevels: {
      chords: 0,
      scales: 0,
      rhythm: 0,
      technique: 0,
      improvisation: 0,
      ear_training: 0
    }
  };
};

export const getNextExercise = (progress: UserProgress, plan: PracticePlan): Exercise | null => {
  const completed = progress.completedExercises;
  const planIds = new Set(plan.exercises.map((e) => e.id));
  const available = plan.exercises.filter((e: Exercise) => !completed.includes(e.id));

  const ready = available.filter((e: Exercise) => {
    if (!e.prerequisites) return true;
    // Обязательны только требования внутри уровня: без них уровень идёт по
    // порядку. Требования из других уровней — рекомендация, иначе уровень
    // оказывается закрыт для того, кто пришёл сразу сюда.
    const blockers = e.prerequisites.filter((p: string) => planIds.has(p));
    return blockers.every((p: string) => completed.includes(p));
  });

  return ready.length > 0 ? ready[0] : null;
};

export const updateProgress = (progress: UserProgress, exerciseId: string): UserProgress => {
  const updated = { ...progress };
  
  if (!updated.completedExercises.includes(exerciseId)) {
    updated.completedExercises.push(exerciseId);
    
    const totalExercises = PRACTICE_PLANS.flatMap((p: PracticePlan) => p.exercises).length;
    const completionRate = updated.completedExercises.length / totalExercises;
    
    if (completionRate > 0.7) updated.currentLevel = 'pro';
    else if (completionRate > 0.5) updated.currentLevel = 'advanced';
    else if (completionRate > 0.3) updated.currentLevel = 'intermediate';
    else updated.currentLevel = 'beginner';
    
    const exercise = EXERCISES.find((e: Exercise) => e.id === exerciseId);
    if (exercise) {
      const skill = exercise.category;
      const increase = exercise.difficulty === 'beginner' ? 5 :
                      exercise.difficulty === 'intermediate' ? 8 :
                      exercise.difficulty === 'advanced' ? 12 : 15;
      
      updated.skillLevels = {
        ...updated.skillLevels,
        [skill]: Math.min(100, (updated.skillLevels[skill as keyof UserProgress['skillLevels']] || 0) + increase)
      };
    }
    
    const today = new Date().toISOString().split('T')[0];
    if (updated.lastPracticeDate === today) {
      // Already practiced today
    } else if (updated.lastPracticeDate === getYesterday()) {
      updated.practiceStreak += 1;
    } else {
      updated.practiceStreak = 1;
    }
    updated.lastPracticeDate = today;
  }
  
  return updated;
};

const getYesterday = () => {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return date.toISOString().split('T')[0];
};