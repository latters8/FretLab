/**
 * Сравнение игры ученика с эталоном.
 *
 * Эталон — фраза соло в секундах от начала фрагмента; игра — распознанные
 * ноты из записи с микрофона. Сравнение идёт по времени и высоте: какая
 * нота ожидалась, какую сыграл ученик и насколько опоздал.
 *
 * Модуль чистый: та же запись всегда даёт один и тот же отчёт, поэтому его
 * можно проверить тестами.
 */

/** Нота эталона. */
export interface ReferenceNote {
  /** Время начала от начала фрагмента, в секундах. */
  time: number;
  /** Длительность, в секундах. */
  duration: number;
  /** MIDI-нота. */
  pitch: number;
}

/** Нота, распознанная в записи ученика. */
export interface PlayedNote {
  /** Время начала от начала записи, в секундах. */
  time: number;
  /** Длительность, в секундах. */
  duration: number;
  /** MIDI-нота. */
  pitch: number;
}

export type DivergenceKind = 'wrong-pitch' | 'missed';

/** Расхождение между эталоном и игрой. */
export interface Divergence {
  kind: DivergenceKind;
  /** Когда ожидалась нота, в секундах. */
  time: number;
  /** Ожидаемая высота. */
  expectedPitch: number;
  /** Что сыграл ученик; `null` — тишина. */
  playedPitch: number | null;
  /** Ошибка по времени в секундах; `null` — ноты нет. */
  timeDelta: number | null;
}

export interface PracticeResult {
  /** Сколько нот в эталоне. */
  referenceCount: number;
  /** Сколько нот распознано в записи. */
  playedCount: number;
  /** Сколько нот сыграно верно (высота и время). */
  matched: number;
  /** Доля верно сыгранных нот, 0..1. */
  accuracy: number;
  /** Доля эталонных нот, на которые что-то сыграно, 0..1. */
  coverage: number;
  /** Средняя ошибка по времени, мс. */
  timingErrorMs: number | null;
  /** Сдвиг записи относительно эталона, мс. */
  offsetMs: number;
  /** Расхождения по порядку игры. */
  divergences: Divergence[];
  /** Ноты, которых не было в эталоне. */
  extras: number;
  /**
   * Октава, на которой, судя по записи, играл ученик: 0 — та же октава,
   * ±12 — на октаву выше или ниже.
   */
  octaveHint: number;
}

export interface CompareOptions {
  /** Минимальный допуск по времени, секунды. */
  minTolerance?: number;
  /** Допуск как доля длительности ноты. */
  toleranceRatio?: number;
  /** Максимальный сдвиг записи относительно эталона, мс. */
  maxOffsetMs?: number;
  /** Шаг подбора сдвига, мс. */
  offsetStepMs?: number;
}

const DEFAULTS = {
  minTolerance: 0.16,
  toleranceRatio: 1.1,
  maxOffsetMs: 400,
  offsetStepMs: 10,
};

interface MatchResult {
  matched: number;
  hits: number;
  extras: number;
  timeErrors: number[];
  divergences: Divergence[];
  octaveDeltas: number[];
}

/**
 * Сравнить игру с эталоном.
 *
 * Запись может начаться чуть раньше или позже эталонного отсчёта — поэтому
 * сдвиг подбирается автоматически: выбирается тот, при котором совпадений
 * больше, а при равенстве — ошибка по времени меньше.
 */
export function comparePerformance(
  reference: ReferenceNote[],
  played: PlayedNote[],
  options: CompareOptions = {},
): PracticeResult {
  const settings = { ...DEFAULTS, ...options };

  if (reference.length === 0) {
    return {
      referenceCount: 0,
      playedCount: played.length,
      matched: 0,
      accuracy: 0,
      coverage: 0,
      timingErrorMs: null,
      offsetMs: 0,
      divergences: [],
      extras: played.length,
      octaveHint: 0,
    };
  }

  const maxOffset = settings.maxOffsetMs / 1000;
  const step = settings.offsetStepMs / 1000;

  let best: (MatchResult & { offset: number }) | null = null;
  for (let offset = -maxOffset; offset <= maxOffset + 1e-9; offset += step) {
    const candidate = { ...matchAt(reference, played, offset, settings), offset };
    if (best === null || isBetter(candidate, best)) best = candidate;
  }

  const result = best!;
  const timingErrorMs =
    result.timeErrors.length > 0
      ? (result.timeErrors.reduce((sum, value) => sum + value, 0) / result.timeErrors.length) * 1000
      : null;

  const octaveHint = dominantOctave(result.octaveDeltas);

  return {
    referenceCount: reference.length,
    playedCount: played.length,
    matched: result.matched,
    accuracy: result.matched / reference.length,
    coverage: result.hits / reference.length,
    timingErrorMs,
    offsetMs: Math.round(result.offset * 1000),
    divergences: result.divergences,
    extras: result.extras,
    octaveHint,
  };
}

/** Бонусы при сопоставлении нот: верная высота важнее совпадения по времени. */
const MATCHED_BONUS = 10_000;
const HIT_BONUS = 100;

/**
 * Сопоставить ноты при фиксированном сдвиге.
 *
 * Сопоставление идёт выравниванием: эталон и запись — две последовательности
 * во времени, и разметка выбирается целиком, а не нота за нотой. Иначе
 * пропущенная нота «забирает» соседнюю: ученик сыграл правильную ноту, а
 * приложение решило бы, что он ошибся на полтона.
 */
function matchAt(
  reference: ReferenceNote[],
  played: PlayedNote[],
  offset: number,
  settings: typeof DEFAULTS,
): MatchResult {
  const n = reference.length;
  const m = played.length;
  const width = m + 1;
  const size = (n + 1) * width;

  const scores = new Float64Array(size);
  // 0 — эталонная нота осталась без ответа, 1 — сыгранная нота лишняя,
  // 2 — пара «эталон ↔ запись».
  const back = new Int8Array(size);

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      // Эталонная нота осталась без ответа.
      let best = scores[(i - 1) * width + j];
      let kind = 0;

      // Сыгранная нота лишняя.
      const skipPlayed = scores[i * width + j - 1];
      if (skipPlayed > best) {
        best = skipPlayed;
        kind = 1;
      }

      // Пара: обе ноты звучат в одно время.
      const expected = reference[i - 1].time + offset;
      const delta = played[j - 1].time - expected;
      const tolerance = Math.max(
        settings.minTolerance,
        settings.toleranceRatio * reference[i - 1].duration,
      );
      if (Math.abs(delta) <= tolerance) {
        const samePitch = played[j - 1].pitch === reference[i - 1].pitch;
        const pairScore =
          scores[(i - 1) * width + j - 1] +
          HIT_BONUS +
          (samePitch ? MATCHED_BONUS : 0) -
          Math.abs(delta);
        if (pairScore > best) {
          best = pairScore;
          kind = 2;
        }
      }

      scores[i * width + j] = best;
      back[i * width + j] = kind;
    }
  }

  // Разворачиваем выравнивание обратно.
  const partner = new Int32Array(n).fill(-1);
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const kind = back[i * width + j];
    if (kind === 2) {
      partner[i - 1] = j - 1;
      i -= 1;
      j -= 1;
    } else if (kind === 1) {
      j -= 1;
    } else if (i > 0) {
      i -= 1;
    } else {
      j -= 1;
    }
  }

  const timeErrors: number[] = [];
  const divergences: Divergence[] = [];
  const octaveDeltas: number[] = [];
  let matched = 0;
  let hits = 0;

  for (let index = 0; index < n; index++) {
    const note = reference[index];
    const playedIndex = partner[index];
    if (playedIndex < 0) {
      divergences.push({
        kind: 'missed',
        time: note.time + offset,
        expectedPitch: note.pitch,
        playedPitch: null,
        timeDelta: null,
      });
      continue;
    }

    hits += 1;
    const playedNote = played[playedIndex];
    const delta = playedNote.time - (note.time + offset);
    if (playedNote.pitch === note.pitch) {
      matched += 1;
      timeErrors.push(Math.abs(delta));
    } else {
      const semitones = playedNote.pitch - note.pitch;
      if (semitones === 12 || semitones === -12) octaveDeltas.push(semitones);
      divergences.push({
        kind: 'wrong-pitch',
        time: note.time + offset,
        expectedPitch: note.pitch,
        playedPitch: playedNote.pitch,
        timeDelta: delta,
      });
    }
  }

  return {
    matched,
    hits,
    extras: m - hits,
    timeErrors,
    divergences,
    octaveDeltas,
  };
}

/** Лучше ли новый результат прежнего. */
function isBetter(
  candidate: MatchResult & { offset: number },
  current: MatchResult & { offset: number },
): boolean {
  if (candidate.matched !== current.matched) return candidate.matched > current.matched;
  const candidateError = mean(candidate.timeErrors);
  const currentError = mean(current.timeErrors);
  if (candidateError !== currentError) return candidateError < currentError;
  if (candidate.hits !== current.hits) return candidate.hits > current.hits;
  // При полном равенстве берём сдвиг ближе к нулю: иначе пустая запись
  // показывала бы край диапазона поиска.
  return Math.abs(candidate.offset) < Math.abs(current.offset);
}

function mean(values: number[]): number {
  if (values.length === 0) return Number.POSITIVE_INFINITY;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Самая частая октава среди расхождений: 0, 12 или −12. */
function dominantOctave(deltas: number[]): number {
  if (deltas.length === 0) return 0;
  const counts = new Map<number, number>();
  for (const delta of deltas) counts.set(delta, (counts.get(delta) ?? 0) + 1);
  let best = 0;
  let bestCount = 0;
  for (const [delta, count] of counts) {
    if (count > bestCount) {
      best = delta;
      bestCount = count;
    }
  }
  return bestCount >= 2 ? best : 0;
}

/** MIDI-нота из названия и октавы. */
export function midiFromNoteName(note: string, octave: number): number {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const index = names.indexOf(note);
  if (index < 0) return 0;
  return (octave + 1) * 12 + index;
}

/** Название MIDI-ноты. */
export function noteNameFromMidi(pitch: number): string {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  return `${names[((pitch % 12) + 12) % 12]}${Math.floor(pitch / 12) - 1}`;
}
