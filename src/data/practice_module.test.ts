import { describe, expect, it } from 'vitest';
import {
  EXERCISES,
  PRACTICE_PLANS,
  getNextExercise,
  getUserProgress,
  type PracticePlan,
  type UserProgress,
} from './practice_module';
import { BOOK_LEVELS, BOOK_ROUTE, BOOK_TITLES } from './book_route';

const LEVELS = ['beginner', 'intermediate', 'advanced', 'pro'];

// Разделы площадки, на которые уроки могут ссылаться.
const SECTION_SLUGS = [
  'fretboard',
  'improvisation',
  'chord-dictionary',
  'solo-generator',
  'guitar-processor',
  'practice',
  'game-room',
  'ear-trainer',
  'phrase-detector',
  'legendary-solos',
];

// Уроки, где вместо «найди сам» даны конкретные упражнения,
// задания на слух, критерии оценки и ссылки на разделы площадки.
const GUIDED_LESSONS = [
  'tuning_setup',
  'pick_grip',
  'left_hand_setup',
  'chord_progression',
  'chord_inversions',
  'double_stops',
  'song_learning',
  'shuffle_rhythm',
  'comping',
  'speed_drills',
  'picking_economics',
  'fingerstyle_technique',
  'song_arrangement',
  'first_riff',
  'play_along',
  'interval_ear_training',
  'major_pentatonic',
  'pentatonic_patterns',
  'arpeggios',
  'modes',
  'eight_finger_tapping',
  'pick_and_fingers',
  'extending_fretboard',
  'extended_scales',
  'emulating_instruments',
  'wrong_notes',
  'final_phrase',
];

describe('practice levels', () => {
  it('has a plan for every level', () => {
    for (const level of LEVELS) {
      const plan = PRACTICE_PLANS.find((item) => item.level === level);
      expect(plan, `нет плана для уровня ${level}`).toBeDefined();
    }
  });

  it('gives every level at least one exercise', () => {
    for (const plan of PRACTICE_PLANS) {
      expect(plan.exercises.length, `уровень ${plan.level} пуст`).toBeGreaterThan(0);
    }
  });

  it('covers every exercise with a plan', () => {
    const inPlans = new Set(PRACTICE_PLANS.flatMap((plan) => plan.exercises.map((e) => e.id)));
    for (const exercise of EXERCISES) {
      expect(inPlans.has(exercise.id), `${exercise.id} не попал ни в один план`).toBe(true);
    }
  });

  it('points only at existing exercises', () => {
    const ids = new Set(EXERCISES.map((exercise) => exercise.id));
    for (const exercise of EXERCISES) {
      for (const prerequisite of exercise.prerequisites ?? []) {
        expect(ids.has(prerequisite), `${exercise.id} требует несуществующее ${prerequisite}`).toBe(true);
      }
    }
  });

  it('gives every exercise a title, goal and steps', () => {
    for (const exercise of EXERCISES) {
      expect(exercise.title.length).toBeGreaterThan(0);
      expect(exercise.goal.length).toBeGreaterThan(0);
      expect(exercise.practiceSteps?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it('gives every level thirteen lessons', () => {
    for (const plan of PRACTICE_PLANS) {
      expect(plan.exercises.length, `уровень ${plan.level}`).toBe(13);
    }
  });

  it('builds a course of fifty-two lessons', () => {
    expect(EXERCISES.length).toBe(52);
    expect(PRACTICE_PLANS.flatMap((plan) => plan.exercises).length).toBe(52);
  });

  it('numbers the lessons from 1 to 40 without repeats', () => {
    const numbers = EXERCISES.map((exercise) => {
      const match = exercise.title.match(/Урок (\d+)/);
      return match ? Number(match[1]) : NaN;
    });
    expect(numbers.every((n) => Number.isInteger(n))).toBe(true);
    expect(new Set(numbers).size).toBe(EXERCISES.length);
    expect([...numbers].sort((a, b) => a - b)).toEqual(
      Array.from({ length: EXERCISES.length }, (_, index) => index + 1),
    );
  });

  it('keeps the schedule and the plan list in the same order', () => {
    for (const plan of PRACTICE_PLANS) {
      const fromSchedule = plan.schedule.flatMap((day) => day.exercises);
      expect(plan.exercises.map((e) => e.id)).toEqual(fromSchedule);
      expect(plan.schedule.map((day) => day.day)).toEqual(
        Array.from({ length: plan.schedule.length }, (_, index) => index + 1),
      );
    }
  });

  it('never repeats a topic inside a level', () => {
    for (const plan of PRACTICE_PLANS) {
      const topics = plan.exercises.map((exercise) => exercise.title.replace(/^.*Урок \d+: /, ''));
      expect(new Set(topics).size, `уровень ${plan.level}: повтор темы`).toBe(topics.length);
    }
  });

  it('never repeats a topic across the whole course', () => {
    const topics = PRACTICE_PLANS.flatMap((plan) =>
      plan.exercises.map((exercise) => exercise.title.replace(/^.*Урок \d+: /, '')),
    );
    expect(new Set(topics).size, 'тема повторяется в курсе').toBe(topics.length);
  });

  it('keeps the lesson numbers in one continuous ladder across levels', () => {
    const numbers = PRACTICE_PLANS.flatMap((plan) =>
      plan.exercises.map((exercise) => {
        const match = exercise.title.match(/Урок (\d+)/);
        return match ? Number(match[1]) : NaN;
      }),
    );
    expect(numbers).toEqual(Array.from({ length: 52 }, (_, index) => index + 1));
  });

  it('puts a same-level prerequisite before the exercise that needs it', () => {
    for (const plan of PRACTICE_PLANS) {
      const order = new Map(plan.exercises.map((exercise, index) => [exercise.id, index]));
      for (const exercise of plan.exercises) {
        for (const prerequisite of exercise.prerequisites ?? []) {
          if (!order.has(prerequisite)) continue;
          expect(
            order.get(prerequisite)!,
            `${exercise.id} идёт раньше своей предпосылки ${prerequisite}`,
          ).toBeLessThan(order.get(exercise.id)!);
        }
      }
    }
  });
});

describe('lesson teaching blocks', () => {
  it('explains the hand technique in every lesson', () => {
    for (const exercise of EXERCISES) {
      expect(exercise.technique?.trim().length ?? 0, `${exercise.id}: нет блока о технике рук`)
        .toBeGreaterThan(0);
    }
  });

  it('gives the guided lessons concrete exercises, listening tasks and a self-check', () => {
    for (const id of GUIDED_LESSONS) {
      const exercise = EXERCISES.find((item) => item.id === id);
      expect(exercise, `нет урока ${id}`).toBeDefined();
      expect(exercise!.drills?.length ?? 0, `${id}: нет конкретных упражнений`).toBeGreaterThan(0);
      expect(exercise!.listening?.length ?? 0, `${id}: нет заданий на слух`).toBeGreaterThan(0);
      expect(exercise!.selfCheck?.length ?? 0, `${id}: нет критериев оценки`).toBeGreaterThan(0);
      expect(exercise!.references?.length ?? 0, `${id}: нет ссылок на разделы площадки`).toBeGreaterThan(0);
    }
  });

  it('gives every drill a title and a task', () => {
    for (const exercise of EXERCISES) {
      for (const drill of exercise.drills ?? []) {
        expect(drill.title.trim().length, `${exercise.id}: упражнение без названия`).toBeGreaterThan(0);
        expect(drill.task.trim().length, `${exercise.id}: упражнение «${drill.title}» без задания`)
          .toBeGreaterThan(0);
      }
    }
  });

  it('points only at sections that exist', () => {
    for (const exercise of EXERCISES) {
      for (const reference of exercise.references ?? []) {
        expect(SECTION_SLUGS, `${exercise.id}: неизвестный раздел ${reference.slug}`).toContain(
          reference.slug,
        );
        expect(reference.task.trim().length, `${exercise.id}: ссылка без задания`).toBeGreaterThan(0);
      }
    }
  });

  it('never sends the student away with an empty task', () => {
    for (const exercise of EXERCISES) {
      for (const step of exercise.practiceSteps ?? []) {
        expect(step.trim().length, `${exercise.id}: пустой шаг практики`).toBeGreaterThan(0);
      }
    }
  });
});

describe('lesson tabs and real playing', () => {
  // Конвенция репозитория: индекс струны 0 = высокая E, 5 = низкая E.
  const OPEN_STRING_MIDI = [64, 59, 55, 50, 45, 40];
  const PITCH_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  const pitchName = (stringIndex: number, fret: number): string =>
    PITCH_NAMES[(OPEN_STRING_MIDI[stringIndex] + fret) % 12];

  const A_MINOR_PENTATONIC = ['A', 'C', 'D', 'E', 'G'];
  const A_MINOR_BLUES = ['A', 'C', 'D', 'D#', 'E', 'G'];
  const A_MAJOR_PENTATONIC = ['A', 'B', 'C#', 'E', 'F#'];
  const G_DORIAN = ['G', 'A', 'A#', 'C', 'D', 'E', 'F'];
  const G_MAJOR = ['G', 'B', 'D'];
  const G_BEBOP = ['G', 'A', 'B', 'C', 'D', 'E', 'F#'];

  // Уроки, в которых табулатура — это гамма: ноты вне тоники здесь ошибка.
  const SCALE_LESSONS: Record<string, string[]> = {
    pentatonic_box1: A_MINOR_PENTATONIC,
    pentatonic_box2_3: A_MINOR_PENTATONIC,
    three_octave_scale: A_MINOR_PENTATONIC,
    speed_drills: A_MINOR_PENTATONIC,
    pick_grip: A_MINOR_PENTATONIC,
    string_skipping: A_MINOR_PENTATONIC,
    tapping: A_MINOR_PENTATONIC,
    fingerstyle_technique: A_MINOR_PENTATONIC,
    blues_scale: A_MINOR_BLUES,
    left_hand_setup: A_MINOR_PENTATONIC,
    pentatonic_patterns: A_MINOR_PENTATONIC,
    extending_fretboard: A_MINOR_PENTATONIC,
    pick_and_fingers: A_MINOR_PENTATONIC,
    final_phrase: A_MINOR_PENTATONIC,
    major_pentatonic: A_MAJOR_PENTATONIC,
    modes: G_DORIAN,
    arpeggios: G_MAJOR,
    extended_scales: G_BEBOP,
  };

  // Лады, где струна делится на узлы и звучит гармоника.
  const HARMONIC_FRETS = [4, 5, 7, 9, 12, 16, 17, 19, 24];

  it('keeps every tab note on the guitar', () => {
    for (const exercise of EXERCISES) {
      for (const note of exercise.tabData?.notes ?? []) {
        expect(Number.isInteger(note.string), `${exercise.id}: не целый индекс струны ${note.string}`)
          .toBe(true);
        expect(note.string, `${exercise.id}: струна ${note.string} вне 0..5`).toBeGreaterThanOrEqual(0);
        expect(note.string, `${exercise.id}: струна ${note.string} вне 0..5`).toBeLessThanOrEqual(5);
        expect(note.fret, `${exercise.id}: лад ${note.fret} вне 0..24`).toBeGreaterThanOrEqual(0);
        expect(note.fret, `${exercise.id}: лад ${note.fret} вне 0..24`).toBeLessThanOrEqual(24);
        expect(note.duration?.trim().length ?? 0, `${exercise.id}: у ноты нет длительности`)
          .toBeGreaterThan(0);
      }
    }
  });

  it('plays the scale lessons with the notes of the scale', () => {
    for (const [id, scale] of Object.entries(SCALE_LESSONS)) {
      const exercise = EXERCISES.find((item) => item.id === id);
      expect(exercise, `нет урока ${id}`).toBeDefined();
      for (const note of exercise!.tabData?.notes ?? []) {
        const name = pitchName(note.string, note.fret);
        expect(scale, `${id}: нота ${name} не входит в тональность`).toContain(name);
      }
    }
  });

  it('names only the strings it really plays', () => {
    for (const exercise of EXERCISES) {
      const notes = exercise.tabData?.notes ?? [];
      if (notes.length === 0) continue;
      const played = new Set(notes.map((note) => note.string + 1));
      const text = exercise.fingerPosition ?? '';
      const mentioned = new Set<number>();
      for (const match of text.matchAll(/(\d)\s*[-‑–]?\s*(?:й|я|ю|е|ом)\s+струн/g)) {
        mentioned.add(Number(match[1]));
      }
      for (const match of text.matchAll(/[pima]\s*[—–-]\s*(\d)\s*-я/g)) {
        mentioned.add(Number(match[1]));
      }
      for (const string of mentioned) {
        expect(played.has(string), `${exercise.id}: текст называет ${string}-ю струну, а в табе её нет`)
          .toBe(true);
      }
    }
  });

  it('pulls bends on the thin strings and reaches the target note', () => {
    const exercise = EXERCISES.find((item) => item.id === 'bend_vibrato');
    const notes = exercise?.tabData?.notes ?? [];
    const bends = notes.filter((note) => note.technique === 'bend');
    expect(bends.length, 'в уроке бендов нет').toBeGreaterThan(0);
    for (const bend of bends) {
      // Бенд тянут на 2-й или 3-й струне: на низких струнах его не тянут.
      expect([1, 2], `бенд на струне ${bend.string + 1}`).toContain(bend.string);
      const target = notes[notes.indexOf(bend) + 1];
      expect(target, 'после бенда нет целевой ноты').toBeDefined();
      expect(target!.string).toBe(bend.string);
      expect(target!.fret - bend.fret, 'бенд должен тянуться на тон (два лада)').toBe(2);
    }
  });

  it('touches the strings only where harmonics live', () => {
    const exercise = EXERCISES.find((item) => item.id === 'harmonics');
    const notes = exercise?.tabData?.notes ?? [];
    expect(notes.length, 'в уроке гармоник нет').toBeGreaterThan(0);
    for (const note of notes) {
      expect(
        note.technique === 'harmonic' || note.technique === 'harmonic-touch',
        `нота на ${note.fret}-м ладу не помечена как гармоника`,
      ).toBe(true);
      if (note.technique === 'harmonic') {
        expect(HARMONIC_FRETS, `${note.fret}-й лад не даёт гармоники`).toContain(note.fret);
      }
    }
  });

  it('explains in every lesson where the technique is used', () => {
    for (const exercise of EXERCISES) {
      expect(exercise.whereUsed?.trim().length ?? 0, `${exercise.id}: нет блока «Где это играют»`)
        .toBeGreaterThan(60);
    }
  });

  it('keeps no dead ASCII tablature next to the live one', () => {
    for (const exercise of EXERCISES) {
      const data = exercise.content?.data ?? {};
      expect(data.tab, `${exercise.id}: остался мёртвый ASCII-таб`).toBeUndefined();
    }
  });
});

describe('getNextExercise', () => {
  it('offers an exercise in every level right away', () => {
    const progress = getUserProgress();
    for (const plan of PRACTICE_PLANS) {
      expect(getNextExercise(progress, plan), `уровень ${plan.level} закрыт`).not.toBeNull();
    }
  });

  it('does not block a level on a prerequisite from another level', () => {
    const progress = getUserProgress();
    const advanced = PRACTICE_PLANS.find((p) => p.level === 'advanced') as PracticePlan;
    const first = getNextExercise(progress, advanced);
    expect(first?.id).toBe('alternate_pick');
  });

  it('keeps the order inside a level', () => {
    const progress: UserProgress = { ...getUserProgress(), completedExercises: ['bend_vibrato'] };
    const advanced = PRACTICE_PLANS.find((p) => p.level === 'advanced') as PracticePlan;
    expect(getNextExercise(progress, advanced)?.id).toBe('alternate_pick');
  });

  it('waits for the prerequisite inside the same level', () => {
    const progress: UserProgress = { ...getUserProgress(), completedExercises: ['bend_vibrato'] };
    const advanced = PRACTICE_PLANS.find((p) => p.level === 'advanced') as PracticePlan;
    // Свип требует альтернативной атаки — пока её нет, он не предлагается.
    expect(advanced.exercises.find((e) => e.id === 'sweep_picking')?.prerequisites).toContain(
      'alternate_pick',
    );
    expect(getNextExercise(progress, advanced)?.id).not.toBe('sweep_picking');
  });

  it('has nothing to offer when the level is finished', () => {
    const advanced = PRACTICE_PLANS.find((p) => p.level === 'advanced') as PracticePlan;
    const progress: UserProgress = {
      ...getUserProgress(),
      completedExercises: advanced.exercises.map((e) => e.id),
    };
    expect(getNextExercise(progress, advanced)).toBeNull();
  });

  it('walks through every level in the planned order', () => {
    for (const plan of PRACTICE_PLANS) {
      const completed: string[] = [];
      const offered: string[] = [];
      for (let step = 0; step < plan.exercises.length; step += 1) {
        const next = getNextExercise({ ...getUserProgress(), completedExercises: completed }, plan);
        expect(next, `уровень ${plan.level} застрял на шаге ${step}`).not.toBeNull();
        offered.push(next!.id);
        completed.push(next!.id);
      }
      expect(offered, `уровень ${plan.level}`).toEqual(plan.exercises.map((e) => e.id));
      expect(getNextExercise({ ...getUserProgress(), completedExercises: completed }, plan)).toBeNull();
    }
  });
});

describe('book route', () => {
  it('points every lesson at a chapter of the books', () => {
    for (const exercise of EXERCISES) {
      expect(exercise.bookRef, `${exercise.id}: нет ссылки на книгу`).toBeDefined();
      const ref = exercise.bookRef!;
      expect(ref.chapter.trim().length, `${exercise.id}: пустая глава`).toBeGreaterThan(5);
      expect(BOOK_TITLES[ref.book], `${exercise.id}: неизвестная книга ${ref.book}`).toBeTruthy();
    }
  });

  it('keeps the route and the plans in the same order', () => {
    const routeIds = BOOK_LEVELS.flatMap((level) => level.steps.map((step) => step.id));
    expect(routeIds).toEqual(PRACTICE_PLANS.flatMap((plan) => plan.exercises.map((e) => e.id)));
    expect(new Set(routeIds).size, 'урок повторяется в маршруте').toBe(routeIds.length);
  });

  it('gives every route step a book reference and a real lesson', () => {
    for (const level of BOOK_LEVELS) {
      for (const step of level.steps) {
        expect(BOOK_ROUTE[step.id], `нет ссылки для ${step.id}`).toBeDefined();
        expect(
          EXERCISES.some((exercise) => exercise.id === step.id),
          `в маршруте есть несуществующий урок ${step.id}`,
        ).toBe(true);
      }
    }
  });

  it('covers every lesson of the course with the route', () => {
    const routeIds = new Set(BOOK_LEVELS.flatMap((level) => level.steps.map((step) => step.id)));
    for (const exercise of EXERCISES) {
      expect(routeIds.has(exercise.id), `урок ${exercise.id} не попал в маршрут`).toBe(true);
    }
  });

  it('walks the chapters of each book in order inside a level', () => {
    for (const level of BOOK_LEVELS) {
      let currentBook = '';
      let previousChapter = 0;
      for (const step of level.steps) {
        const ref = BOOK_ROUTE[step.id];
        const match = ref.chapter.match(/Глава (\d+)/);
        if (!match) continue;
        if (ref.book !== currentBook) {
          currentBook = ref.book;
          previousChapter = 0;
        }
        const chapter = Number(match[1]);
        expect(
          previousChapter,
          `уровень ${level.level}: глава ${chapter} идёт после главы ${previousChapter}`,
        ).toBeLessThanOrEqual(chapter);
        previousChapter = chapter;
      }
    }
  });

  it('names the book and the theme of every level', () => {
    expect(BOOK_LEVELS.map((level) => level.level)).toEqual([
      'beginner',
      'intermediate',
      'advanced',
      'pro',
    ]);
    for (const level of BOOK_LEVELS) {
      expect(BOOK_TITLES[level.book], `уровень ${level.level}: неизвестная книга`).toBeTruthy();
      expect(level.theme.trim().length).toBeGreaterThan(3);
    }
  });
});
