/**
 * Теоретический слой генерации мелодии.
 *
 * Здесь собраны правила, по которым нота «имеет право» звучать в данной
 * тональности и гармонии:
 *
 *  - какие ступени гаммы доступны;
 *  - где допустима «синяя нота» (полутон между двумя ступенями) — это и есть
 *    звучание блюза, а не ошибка;
 *  - какие ноты годятся для сильной доли, а какие — для проходной;
 *  - как подойти к целевой ноте (гармонический ход);
 *  - на что фраза должна разрешаться.
 *
 * Эти правила применяются к фигурам из {@link ../music/phraseLibrary}:
 * фигура — скелет, теория — проверка того, что скелет стоит на месте.
 */

import type { MelodicFigure } from './phraseLibrary';

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const ENHARMONIC_MAP: Record<string, string> = {
  Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#',
};

/** Приводит имя ноты к каноничному виду (`Bb` → `A#`, `C#5` → `C#`). */
export function normalizePitch(note: string): string {
  const match = note.trim().match(/^[A-G](?:#|b)?/i);
  if (!match) return '';
  const pitch = match[0][0].toUpperCase() + match[0].slice(1);
  return ENHARMONIC_MAP[pitch] ?? pitch;
}

/** Питч-класс ноты (0–11) или −1, если имя не разобрать. */
export function pitchClass(note: string): number {
  return NOTE_NAMES.indexOf(normalizePitch(note));
}

/** Питч-классы набора нот (без повторов). */
export function pitchClassesOf(notes: string[]): Set<number> {
  const result = new Set<number>();
  notes.forEach(note => {
    const value = pitchClass(note);
    if (value >= 0) result.add(value);
  });
  return result;
}

/**
 * Синяя нота — пониженная квинта (♭5).
 *
 * В до мажоре это F♯, в ми миноре — B♭: полутон ниже квинты гаммы.
 * Именно она даёт блюзовый характер: без неё блюз звучит как минорная
 * пентатоника, а с ней — как блюз.
 *
 * Важно: «синяя нота» — это именно ♭5, а не любая хроматическая нота.
 * Иначе в мажорной гамме синими считались бы ещё и ♭2, ♭3, ♭6, ♭7.
 */
export function blueNoteClass(scale: string[]): number | null {
  if (scale.length < 5) return null;
  const fifth = pitchClass(scale[4]);
  if (fifth < 0) return null;
  return (fifth + 11) % 12;
}

/** Проверка: является ли нота синей (♭5) для указанной гаммы. */
export function isBlueNote(noteClass: number, scale: string[]): boolean {
  const blue = blueNoteClass(scale);
  return blue !== null && noteClass === blue;
}

/** Всё, что нужно знать о гармонии, чтобы решить, уместна ли нота. */
export interface HarmonicContext {
  /** Ступени гаммы. */
  scaleClasses: Set<number>;
  /** Ноты звучащего аккорда. */
  chordClasses: Set<number>;
  /** Синяя нота (♭5) этой гаммы. */
  blueNoteClass: number | null;
  /** Разрешена ли синяя нота в стиле. */
  allowBlueNotes: boolean;
}

/** Собирает контекст гармонии для гаммы и аккорда. */
export function createHarmonyContext(
  scale: string[],
  chordNotes: string[],
  allowBlueNotes: boolean,
): HarmonicContext {
  return {
    scaleClasses: pitchClassesOf(scale),
    chordClasses: pitchClassesOf(chordNotes),
    blueNoteClass: blueNoteClass(scale),
    allowBlueNotes,
  };
}

/**
 * Можно ли использовать ноту в данной гармонии.
 *
 * Допускается:
 *  - ступень гаммы;
 *  - аккордовая нота (даже если она вне гаммы — так играют септаккорды);
 *  - синяя нота (♭5), если стиль это допускает.
 */
export function isUsablePitch(noteClass: number, context: HarmonicContext): boolean {
  if (context.scaleClasses.has(noteClass)) return true;
  if (context.chordClasses.has(noteClass)) return true;
  return context.allowBlueNotes
    && context.blueNoteClass !== null
    && noteClass === context.blueNoteClass;
}

/** Питч-классы всех нот фигуры при заданной начальной ноте. */
function figurePitchClasses(figure: MelodicFigure, startClass: number): number[] {
  return figure.offsets.map(offset => ((startClass + offset) % 12 + 12) % 12);
}

/**
 * Стоит ли фигура на месте в данной гармонии.
 *
 * Проверяется каждая нота фигуры: все они должны быть допустимы.
 */
export function figureFits(
  figure: MelodicFigure,
  startClass: number,
  context: HarmonicContext,
): boolean {
  return figurePitchClasses(figure, startClass).every(noteClass =>
    isUsablePitch(noteClass, context),
  );
}

/**
 * Подходные ноты к целевой ноте.
 *
 * `chromatic` — полутон снизу (джазовая «enclosure»-подкатка);
 * `diatonic` — соседняя ступень гаммы;
 * `none` — подходных нот нет.
 */
export function approachNoteClasses(
  targetClass: number,
  scaleClasses: Set<number>,
  kind: 'chromatic' | 'diatonic' | 'none',
): number[] {
  if (kind === 'none') return [];

  const below = (targetClass + 11) % 12;
  const above = (targetClass + 1) % 12;

  if (kind === 'chromatic') {
    return [below, above];
  }
  return [below, above].filter(noteClass => scaleClasses.has(noteClass));
}

/**
 * Нота, на которой фраза должна разрешиться.
 *
 * Разрешение — это аккордовая точка: корень, терция или квинта. Терция
 * звучит устойчивее корня, квинта — открытее, корень — самая устойчивая.
 */
export function resolveTargetClass(
  chordClasses: number[],
  prefer: 'third' | 'fifth' | 'root' = 'third',
): number | null {
  if (chordClasses.length === 0) return null;
  const root = chordClasses[0];
  const third = chordClasses[1] ?? root;
  const fifth = chordClasses[2] ?? third;

  if (prefer === 'root') return root;
  if (prefer === 'fifth') return fifth;
  return third;
}
