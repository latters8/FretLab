// src/utils/audioEngine.ts

/**
 * Служебные звуки интерфейса: нота на грифе, гамма, аккорд.
 *
 * Играют они образцами гитары текущей звуковой схемы: в схеме №2 —
 * электрогитара, в №1 — акустика. Высота всегда точная: Tone.js переносит
 * ближайший образец на нужную ноту, меняя скорость воспроизведения.
 *
 * Раньше здесь был отдельный звуковой движок на Web Audio API с треугольными
 * осцилляторами — он не знал про звуковые схемы и звучал не как гитара.
 */

import { audioManager } from '../services/AudioManager';

const ALL_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const noteToFreq = (note: string): number => {
  const match = note.match(/^([A-G][#b]?)(\d+)?$/);
  if (!match) return 440;

  const [, baseNote, octaveStr] = match;
  const octave = octaveStr ? parseInt(octaveStr) : 4;
  const noteIndex = ALL_NOTES.indexOf(baseNote);
  if (noteIndex === -1) return 440;

  // ⚠️ FIX: было `+ 9` — ноты поднимались на большую сексту, и служебный
  // звук играл не ту ноту: «C» звучал как A, аккорд «Em» — как D#m.
  const midi = noteIndex + (octave + 1) * 12;
  return 440 * Math.pow(2, (midi - 69) / 12);
};

/**
 * Воспроизведение одной ноты.
 *
 * Высота — точная: образец переносится на запрошенную ноту изменением
 * скорости, поэтому C звучит как C, а не как ближайшая доступная струна.
 *
 * `velocity` — сила удара. Образец звучит в гитарном канале микшера (+6 дБ),
 * поэтому для той же громкости, что и у прежнего треугольного осциллятора,
 * сила удара меньше: 0.2 вместо 0.35.
 */
export const playNote = (note: string, duration: number = 1.0, velocity: number = 0.2): void => {
  audioManager.playServiceNote(noteToFreq(note), duration, velocity);
};

/**
 * Воспроизведение гаммы (последовательно)
 */
export const playScale = (notes: string[], delay: number = 150): void => {
  if (notes.length === 0) return;
  audioManager.playServiceSequence(
    notes.map(noteToFreq),
    0.4,
    0.12,
    delay / 1000,
  );
};

/**
 * Воспроизведение аккорда по имени
 */
export const playChordByName = (chordName: string): void => {
  const match = chordName.match(/^([A-G][b#]?)(.*)$/);
  if (!match) return;

  const root = match[1];
  const quality = match[2].toLowerCase();
  const rootIndex = ALL_NOTES.indexOf(root);
  if (rootIndex === -1) return;

  let intervals: number[] = [];

  if (quality === '' || quality === 'maj') {
    intervals = [0, 4, 7];
  } else if (quality === 'm' || quality === 'min') {
    intervals = [0, 3, 7];
  } else if (quality === '7') {
    intervals = [0, 4, 7, 10];
  } else if (quality === 'maj7') {
    intervals = [0, 4, 7, 11];
  } else if (quality === 'm7') {
    intervals = [0, 3, 7, 10];
  } else if (quality === 'dim') {
    intervals = [0, 3, 6];
  } else if (quality === 'aug') {
    intervals = [0, 4, 8];
  } else {
    intervals = [0, 4, 7];
  }

  const notes = intervals.map(i => {
    const idx = (rootIndex + i) % 12;
    return ALL_NOTES[idx] + '4';
  });

  audioManager.playServiceChord(notes.map(noteToFreq), 2.0, 0.2);
};
