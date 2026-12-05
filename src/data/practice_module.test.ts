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
});
