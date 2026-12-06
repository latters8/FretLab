/**
 * Гамма в табулатуре: одна позиция (бокс) на грифе.
 *
 * Фраза отвечает на вопрос «что играть», гамма — «где это играть»: те же
 * звуки в одной позиции, в той форме, в какой их учат.
 *
 * Позиция строится «по ладам»: гамма идёт вверх по грифу, пока хватает
 * струн, а рука не уезжает из окна позиции. Так получается классический
 * бокс — например, минорная пентатоника в ля (лады 5–8) или ми-минор в
 * ми (лады 0–4).
 *
 * Модуль чистый: на входе ноты гаммы, на выходе — список нот для
 * табулатуры. Ни React, ни звука.
 */

import { STANDARD_TUNING } from '../config/fingering';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const ENHARMONIC: Record<string, string> = {
  Db: 'C#',
  Eb: 'D#',
  Gb: 'F#',
  Ab: 'G#',
  Bb: 'A#',
};

/** Лад, к которому тяготеет рука, когда позиция не задана. */
const HOME_FRET = 5;

/**
 * Ширина позиции в ладах.
 *
 * Перебираются от самой узкой к самой широкой: берётся первая, в которой
 * гамма помещается целиком. У пяти- и шестизвучных гамм это четыре лада,
 * у семизвучных — пять.
 */
const SPAN_CANDIDATES = [3, 4, 5];

export interface ScaleTabNote {
  /** Индекс струны: 0 = высокая E, 5 = низкая E. */
  string: number;
  fret: number;
  /** Название звука без октавы. */
  noteName: string;
  /** Длительность в формате Tone.js. */
  duration: string;
}

export interface ScaleTabOptions {
  /** Ноты гаммы без октав, начиная с тоники. */
  scaleNotes: string[];
  /** Лад, на котором тоника стоит на 6-й струне: он задаёт позицию. */
  position?: number;
  /** Максимальный лад грифа. */
  maxFret?: number;
}

/** Имя звука → питч-класс (0..11) или `null`, если имя не разобрано. */
export function noteToPitchClass(name: string | undefined | null): number | null {
  if (!name) return null;
  const clean = name.trim().replace(/[0-9]/g, '');
  if (!clean) return null;
  const normalized = ENHARMONIC[clean] ?? clean;
  const index = NOTE_NAMES.indexOf(normalized);
  return index === -1 ? null : index;
}

/**
 * Позиция гаммы: лад, на котором тоника стоит на 6-й струне.
 *
 * Из двух октав выбирается та, что ближе к «домашнему» ладу, — так рука не
 * уезжает на край грифа.
 */
export function scalePosition(root: string, maxFret = 12): number {
  const pitchClass = noteToPitchClass(root);
  if (pitchClass === null) return 0;

  const openPitchClass = STANDARD_TUNING[STANDARD_TUNING.length - 1] % 12;
  const base = (pitchClass - openPitchClass + 12) % 12;

  const candidates = [base, base + 12].filter((fret) => fret <= maxFret);
  if (candidates.length === 0) return base;

  return candidates.reduce((best, fret) =>
    Math.abs(fret - HOME_FRET) < Math.abs(best - HOME_FRET) ? fret : best,
  );
}

/**
 * Ноты гаммы в одной позиции — от толстой струны к тонкой.
 *
 * Гамма поднимается по грифу: на каждой струне берутся те звуки, что
 * помещаются в окно позиции, а когда струна кончается — заканчивается и
 * позиция. Порядок нот (толстая струна → тонкая) и есть форма бокса.
 */
export function buildScaleTab(options: ScaleTabOptions): ScaleTabNote[] {
  const { scaleNotes, maxFret = 24 } = options;
  const root = scaleNotes?.[0];
  if (!root) return [];

  const rootPitchClass = noteToPitchClass(root);
  if (rootPitchClass === null) return [];

  const degrees = scaleNotes
    .map(noteToPitchClass)
    .filter((pitchClass): pitchClass is number => pitchClass !== null)
    .map((pitchClass) => (pitchClass - rootPitchClass + 12) % 12)
    .sort((left, right) => left - right);
  if (degrees.length === 0) return [];

  const position = options.position ?? scalePosition(root, maxFret);
  const rootPitch = STANDARD_TUNING[STANDARD_TUNING.length - 1] + position;

  for (const span of SPAN_CANDIDATES) {
    const walk = walkScale(degrees, rootPitch, position, span, maxFret);
    if (!walk.failed) return walk.notes;
  }

  // Ни одна ширина не вместила гамму целиком — отдаём самую широкую позицию.
  return walkScale(
    degrees,
    rootPitch,
    position,
    SPAN_CANDIDATES[SPAN_CANDIDATES.length - 1],
    maxFret,
  ).notes;
}

interface ScaleWalk {
  notes: ScaleTabNote[];
  /** Гамма не поместилась в позицию: окно слишком узкое. */
  failed: boolean;
}

/**
 * Проход по грифу: гамма поднимается, пока хватает струн.
 *
 * Нота кладётся на текущую струну, если её лад входит в окно позиции и не
 * ниже предыдущей ноты на этой струне. Иначе рука переходит на следующую
 * (более тонкую) струну. Если нота ниже открытой струны — позиция слишком
 * узкая, гамма не помещается.
 */
function walkScale(
  degrees: number[],
  rootPitch: number,
  position: number,
  span: number,
  maxFret: number,
): ScaleWalk {
  const notes: ScaleTabNote[] = [];
  let string = STANDARD_TUNING.length - 1;
  let lastFret = -1;

  for (let octave = 0; octave < 4; octave += 1) {
    for (const offset of degrees) {
      const pitch = rootPitch + 12 * octave + offset;
      let placed = false;
      let tooLow = false;

      for (let candidate = string; candidate >= 0; candidate -= 1) {
        const fret = pitch - STANDARD_TUNING[candidate];
        if (fret < 0) {
          // Ниже открытой струны: тонкие струны ещё выше — дальше некуда.
          tooLow = true;
          break;
        }
        if (fret > maxFret) continue;

        const minFret = candidate === string ? lastFret : position - 1;
        if (fret < Math.max(minFret, position) || fret > position + span) continue;

        notes.push({
          string: candidate,
          fret,
          noteName: NOTE_NAMES[pitch % 12],
          duration: '8n',
        });
        string = candidate;
        lastFret = fret;
        placed = true;
        break;
      }

      if (!placed) {
        // Струны кончились — это конец позиции, а не обрыв гаммы.
        if (tooLow) return { notes, failed: true };
        return { notes, failed: false };
      }
    }
  }

  return { notes, failed: false };
}

/** Диапазон ладов позиции — по нему подписывается бокс. */
export function scaleTabRange(notes: ScaleTabNote[]): { from: number; to: number } | null {
  if (notes.length === 0) return null;
  const frets = notes.map((note) => note.fret);
  return { from: Math.min(...frets), to: Math.max(...frets) };
}

/** Шаг проигрывания: нота и её индекс в табулатуре. */
export interface ScalePlaybackStep {
  note: ScaleTabNote;
  /** Индекс ноты в табулатуре — по нему идёт подсветка. */
  index: number;
}

/**
 * Проигрывание гаммы: вверх и обратно.
 *
 * Вниз ноты идут в обратном порядке, но индексы в табулатуре остаются
 * прежними: подсветка идёт по нарисованной форме, а не по ряду.
 */
export function scalePlayback(notes: ScaleTabNote[]): ScalePlaybackStep[] {
  const up = notes.map((note, index) => ({ note, index }));
  const down = notes
    .slice(0, -1)
    .reverse()
    .map((note, offset) => ({ note, index: notes.length - 2 - offset }));
  return [...up, ...down];
}
