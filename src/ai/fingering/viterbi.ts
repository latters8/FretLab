import {
  DEFAULT_FINGERING_OPTIONS,
  resolveFingeringOptions,
  type FingeringOptions,
  type ResolvedFingeringOptions,
} from '../../config/fingering';
import {
  getPossiblePositions,
  snapToPlayable,
} from './notesOnFretboard';
import {
  initialPositionCost,
  transitionCost,
} from './costs';
import type { FingeringNote, FretboardPosition, TransitionContext } from './types';

/** Кандидат аппликатуры для одной ноты. */
export interface FingeringCandidate {
  /** Позиция на грифе. */
  position: FretboardPosition;
  /** MIDI-нота после снапа (может отличаться от исходной). */
  pitch: number;
}

/** Одна нота вместе с набором допустимых аппликатур. */
export interface FingeringEntry {
  /** Исходная нота (любого типа). */
  source: unknown;
  /** Кандидаты аппликатуры. */
  candidates: FretboardPosition[];
  /** Контекст перехода *в* эту ноту (легато и т.п.). */
  context?: TransitionContext;
}

/** Отчёт о решении: что получилось и что пришлось отбросить. */
export interface FingeringReport {
  /** Ноты, получившие аппликатуру. */
  notes: FingeringNote[];
  /** Сколько нот отброшено как неиграбельные. */
  dropped: number;
  /** Сколько нот было «подтянуто» к играбельной высоте снапом. */
  snapped: number;
}

/**
 * Алгоритм Витерби по заранее подготовленным кандидатам.
 *
 * Возвращает выбранную позицию для каждой ноты в том же порядке.
 * Функция детерминирована: `Math.random` не используется, при равных
 * стоимостях выбирается первый кандидат в отсортированном порядке.
 */
export function solveWithCandidates<T>(
  entries: Array<FingeringEntry & { source: T }>,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): Array<{ source: T; position: FretboardPosition }> {
  const resolved = resolveFingeringOptions(options);
  const usable = entries.filter(entry => entry.candidates.length > 0);
  if (usable.length === 0) return [];

  let previousCosts = usable[0].candidates.map(candidate =>
    initialPositionCost(candidate, resolved));

  // backPointers[i][j] — индекс кандидата слоя i-1, из которого пришли в кандидат j слоя i.
  const backPointers: number[][] = [];

  for (let index = 1; index < usable.length; index++) {
    const previous = usable[index - 1];
    const current = usable[index];
    const costs: number[] = [];
    const layerBackPointers: number[] = [];

    current.candidates.forEach(candidate => {
      let bestCost = Number.POSITIVE_INFINITY;
      let bestIndex = 0;

      previous.candidates.forEach((previousCandidate, previousIndex) => {
        const cost = previousCosts[previousIndex]
          + transitionCost(previousCandidate, candidate, resolved, current.context);
        if (cost < bestCost) {
          bestCost = cost;
          bestIndex = previousIndex;
        }
      });

      costs.push(bestCost);
      layerBackPointers.push(bestIndex);
    });

    backPointers.push(layerBackPointers);
    previousCosts = costs;
  }

  // Восстановление пути: от последней ноты к первой по обратным указателям.
  let bestFinal = 0;
  previousCosts.forEach((cost, index) => {
    if (cost < previousCosts[bestFinal]) bestFinal = index;
  });

  const chosen: FretboardPosition[] = new Array(usable.length);
  let cursor = bestFinal;
  for (let index = usable.length - 1; index >= 0; index--) {
    chosen[index] = usable[index].candidates[cursor];
    if (index > 0) cursor = backPointers[index - 1][cursor];
  }

  return usable.map((entry, index) => ({
    source: entry.source,
    position: chosen[index],
  }));
}

/**
 * Основной публичный API солвера.
 *
 * Для каждой ноты подбирается физически удобная пара «струна + лад»:
 * без невозможных растяжек и резких скачков руки по грифу.
 *
 * - Нота вне диапазона гитары снапится к ближайшей играбельной высоте
 *   (см. {@link snapToPlayable}); если и это невозможно — отбрасывается.
 * - Входной массив не мутируется.
 * - `string` / `fret` / `position` проставляются в копии ноты.
 */
export function solveFingering(
  notes: FingeringNote[],
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): FingeringNote[] {
  return solveFingeringDetailed(notes, options).notes;
}

/**
 * То же, что {@link solveFingering}, но с отчётом о потерянных нотах.
 * Отчёт нужен UI, чтобы предупредить пользователя о пропущенных нотах.
 */
export function solveFingeringDetailed(
  notes: FingeringNote[],
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): FingeringReport {
  const resolved = resolveFingeringOptions(options);
  const entries: Array<FingeringEntry & { source: FingeringNote }> = [];
  let dropped = 0;
  let snapped = 0;

  notes.forEach(note => {
    if (!note || !Number.isFinite(note.pitch)) {
      dropped += 1;
      return;
    }

    let pitch = note.pitch;
    let candidates = getPossiblePositions(pitch, resolved);

    if (candidates.length === 0) {
      const snappedPitch = snapToPlayable(pitch, resolved);
      if (snappedPitch === null) {
        dropped += 1;
        return;
      }
      pitch = snappedPitch;
      snapped += 1;
      candidates = getPossiblePositions(pitch, resolved);
      if (candidates.length === 0) {
        dropped += 1;
        return;
      }
    }

    entries.push({
      source: { ...note, pitch },
      candidates: limitCandidates(candidates, resolved),
      context: { legato: isLegatoNote(note) },
    });
  });

  const solved = solveWithCandidates(entries, resolved);
  if (solved.length === 0) {
    return { notes: [], dropped, snapped };
  }

  const positions = computePositions(solved.map(item => item.position));

  return {
    notes: solved.map((item, index) => ({
      ...(item.source as FingeringNote),
      string: item.position.string,
      fret: item.position.fret,
      position: positions[index],
    })),
    dropped,
    snapped,
  };
}

/**
 * Позиция левой руки для каждой ноты — нижняя медиана ладов в окне ±3 ноты.
 */
export function computePositions(positions: FretboardPosition[]): number[] {
  return positions.map((_, index) => {
    const start = Math.max(0, index - 3);
    const end = Math.min(positions.length - 1, index + 3);
    const frets = positions
      .slice(start, end + 1)
      .map(position => position.fret)
      .sort((left, right) => left - right);
    return frets[Math.floor(frets.length / 2)];
  });
}

/**
 * Ограничивает количество кандидатов на ноту, чтобы удержать
 * вычислительную сложность в разумных рамках.
 * Отбор детерминированный: по близости к «родной» позиции, при равенстве — по порядку.
 */
function limitCandidates(
  candidates: FretboardPosition[],
  resolved: ResolvedFingeringOptions,
): FretboardPosition[] {
  const maxCandidates = Math.max(1, resolved.maxCandidates);
  if (candidates.length <= maxCandidates) return candidates;

  const preferred = resolved.preferredPositions;
  const anchor = preferred.length > 0 ? preferred[Math.floor(preferred.length / 2)] : 5;

  const scored = candidates.map((candidate, index) => ({
    candidate,
    index,
    score: Math.abs(candidate.fret - anchor) + (candidate.fret === 0 ? -1 : 0),
  }));
  scored.sort((left, right) => left.score - right.score || left.index - right.index);

  return scored
    .slice(0, maxCandidates)
    .map(item => item.candidate)
    .sort((left, right) => left.fret - right.fret || left.string - right.string);
}

/** Ноты с техниками легато требуют непрерывного движения по грифу. */
function isLegatoNote(note: FingeringNote): boolean {
  return (note.techniques ?? []).some(technique =>
    technique.type === 'hammer-on'
    || technique.type === 'pull-off'
    || technique.type === 'slide'
    || technique.type === 'legato');
}
