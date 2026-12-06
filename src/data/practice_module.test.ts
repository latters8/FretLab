import { describe, expect, it } from 'vitest';
import {
  EXERCISES,
  PRACTICE_PLANS,
  getNextExercise,
  getUserProgress,
  type PracticePlan,
  type UserProgress,
} from './practice_module';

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

  it('gives every level ten lessons', () => {
    for (const plan of PRACTICE_PLANS) {
      expect(plan.exercises.length, `уровень ${plan.level}`).toBe(10);
    }
  });

  it('builds a course of forty lessons', () => {
    expect(EXERCISES.length).toBe(40);
    expect(PRACTICE_PLANS.flatMap((plan) => plan.exercises).length).toBe(40);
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
    expect(numbers).toEqual(Array.from({ length: 40 }, (_, index) => index + 1));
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
    expect(first?.id).toBe('bend_vibrato');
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
