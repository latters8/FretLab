import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../../data/practice_module';
import {
  TECHNIQUE_DIAGRAM_IDS,
  TECHNIQUE_DIAGRAMS,
  TechniqueDiagramView,
} from './TechniqueDiagrams';

// Приёмы, которые движок не передаёт звуком: их постановку видно только на схеме.
const TECHNIQUES_NEEDING_DIAGRAM: Record<string, string[]> = {
  pick_grip: ['pick-angle', 'attack-point'],
  barre_chords: ['barre'],
  bend_vibrato: ['bend', 'vibrato'],
  hammer_pull: ['hammer', 'pull'],
  sliding_notes: ['slide'],
  palm_mute_tremolo: ['palm-mute'],
  sweep_picking: ['sweep'],
  alternate_pick: ['alternate'],
  harmonics: ['harmonic'],
  tapping: ['tapping'],
  string_skipping: ['string-skip'],
  fingerstyle_technique: ['fingerstyle'],
};

describe('technique diagrams', () => {
  it('registers every diagram exactly once', () => {
    const ids = Object.keys(TECHNIQUE_DIAGRAMS);
    expect(ids.length).toBeGreaterThanOrEqual(16);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...TECHNIQUE_DIAGRAM_IDS].sort()).toEqual([...ids].sort());
  });

  it('gives every diagram a title and a caption', () => {
    for (const def of Object.values(TECHNIQUE_DIAGRAMS)) {
      expect(def.title.trim().length, `нет названия у ${def.id}`).toBeGreaterThan(3);
      expect(def.caption.trim().length, `нет подписи у ${def.id}`).toBeGreaterThan(20);
      expect(def.id).toBeTruthy();
    }
  });

  it('uses only registered diagrams in lessons', () => {
    for (const exercise of EXERCISES) {
      for (const id of exercise.techniqueDiagrams ?? []) {
        expect(TECHNIQUE_DIAGRAMS[id], `урок ${exercise.id}: схема ${id} не зарегистрирована`).toBeDefined();
      }
    }
  });

  it('shows a diagram for every technique the engine cannot play', () => {
    for (const [lessonId, required] of Object.entries(TECHNIQUES_NEEDING_DIAGRAM)) {
      const exercise = EXERCISES.find((item) => item.id === lessonId);
      expect(exercise, `нет урока ${lessonId}`).toBeDefined();
      const diagrams = exercise?.techniqueDiagrams ?? [];
      for (const id of required) {
        expect(diagrams, `урок ${lessonId} без схемы ${id}`).toContain(id);
      }
    }
  });

  it('renders every diagram as svg', () => {
    for (const id of TECHNIQUE_DIAGRAM_IDS) {
      const html = renderToStaticMarkup(<TechniqueDiagramView id={id} />);
      expect(html, `схема ${id} не отрисовалась`).toContain('<svg');
      expect(html.length, `схема ${id} пустая`).toBeGreaterThan(500);
    }
  });

  it('keeps arrow markers unique per diagram', () => {
    const first = renderToStaticMarkup(<TechniqueDiagramView id="bend" />);
    const second = renderToStaticMarkup(<TechniqueDiagramView id="vibrato" />);
    expect(first).not.toBe(second);
    expect(first).toContain('<marker');
  });
});
