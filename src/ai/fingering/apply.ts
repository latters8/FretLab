import {
  DEFAULT_FINGERING_OPTIONS,
  resolveFingeringOptions,
  type FingeringOptions,
  type ResolvedFingeringOptions,
} from '../../config/fingering';
import {
  getPossiblePositionsByPitchClass,
  noteNameToPitchClass,
} from './notesOnFretboard';
import {
  computePositions,
  solveWithCandidates,
} from './viterbi';
import type { FingeringEntry } from './viterbi';
import type { FretboardPosition } from './types';

/**
 * Минимальный структурный контракт ноты, которую умеет переаппликатурировать солвер.
 *
 * Совместим и с `LickNote`, и с `MelodyBeatEvent`: у обоих есть `string`,
 * `fret` и имя ноты. Имя ноты (`pitch`) — источник истины о высоте;
 * `string`/`fret` — то, что солвер переписывает.
 */
export interface ApplicatureTarget {
  string: number;
  fret: number | null;
  isRest?: boolean;
  /** Имя ноты (например, 'C#'). */
  pitch?: string;
  /** Техника одной строкой (старый формат `LickNote`). */
  technique?: string;
  /** Техники списком (новый формат `MelodyBeatEvent`). */
  techniques?: Array<{ type: string }>;
}

/** Результат переаппликатурыровки. */
export interface ApplyFingeringResult<T> {
  /** Ноты с новыми `string` / `fret` / `position`. */
  notes: T[];
  /** Сколько нот не удалось разместить на грифе. */
  dropped: number;
}

/**
 * Переаппликатурировка нот репозиторных типов.
 *
 * Высота каждой ноты берётся из её имени (`pitch`), а исходная октава
 * используется как «якорь»: солвер подбирает струну в той же октаве,
 * поэтому музыкальный материал не меняется — меняется только играбельность.
 *
 * @param notes исходные ноты (не мутируются)
 * @param options опции солвера
 * @param legatoDetector определяет, звучит ли переход в ноту как легато
 */
export function applyFingeringToNotes<T extends ApplicatureTarget>(
  notes: T[],
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
  legatoDetector: (note: T, previous: T | undefined) => boolean = () => false,
): ApplyFingeringResult<T> {
  const resolved = resolveFingeringOptions(options);
  const result: T[] = [];
  const entries: Array<FingeringEntry & { source: number }> = [];
  let dropped = 0;
  // Индекс последней звучащей ноты. Пауза (рест) обрывает цепочку:
  // после неё игрок берёт новую ноту щипком, а не легато.
  let lastSoundingIndex: number | null = null;

  notes.forEach((note, index) => {
    if (note.isRest || note.fret === null) {
      // Пауза обрывает цепочку легато: после неё игрок берёт новую ноту
      // щипком. Саму паузу в `result` не кладём — итоговый сборник ниже
      // проходит по всем нотам и кладёт каждую ровно один раз.
      lastSoundingIndex = null;
      return;
    }

    const pitchClass = resolvePitchClass(note, resolved);
    if (pitchClass === null) {
      dropped += 1;
      return;
    }

    let candidates = getPossiblePositionsByPitchClass(pitchClass, resolved);
    const anchorMidi = resolveAnchorMidi(note, resolved);
    if (!resolved.allowOctaveShift && anchorMidi !== null) {
      const sameOctave = candidates.filter(candidate => candidate.midi === anchorMidi);
      if (sameOctave.length > 0) candidates = sameOctave;
    }

    if (candidates.length === 0) {
      dropped += 1;
      return;
    }

    const previous = lastSoundingIndex !== null ? notes[lastSoundingIndex] : undefined;
    entries.push({
      source: index,
      candidates,
      context: { legato: legatoDetector(note, previous) },
    });
    lastSoundingIndex = index;
  });

  if (entries.length === 0) {
    return { notes: notes.map(note => ({ ...note })), dropped };
  }

  const solved = solveWithCandidates(entries, resolved);
  const positions = computePositions(solved.map(item => item.position));

  // Собираем результат: ноты на месте, паузы и пропущенные — без изменений.
  const assignments = new Map<number, { position: FretboardPosition; positionIndex: number }>();
  solved.forEach((item, index) => {
    assignments.set(item.source, { position: item.position, positionIndex: index });
  });

  notes.forEach((note, index) => {
    const assignment = assignments.get(index);
    if (!assignment) {
      result.push({ ...note });
      return;
    }
    result.push({
      ...note,
      string: assignment.position.string,
      fret: assignment.position.fret,
      position: positions[assignment.positionIndex],
    } as T);
  });

  return { notes: result, dropped };
}

/**
 * Легато для нот, у которых техники проставлены заранее
 * (`LickNote.technique` / `LickNote.techniques`).
 *
 * Цепочка легато продолжается: если предыдущая нота была хаммер-оном или
 * пул-оффом, текущая нота тоже играется легато.
 */
export function detectLegatoFromTechniques<T extends ApplicatureTarget>(
  note: T,
  previous: T | undefined,
): boolean {
  if (note.technique === 'hammer' || note.technique === 'pull' || note.technique === 'slide') {
    return true;
  }
  if ((note.techniques ?? []).some(technique =>
    technique.type === 'hammer-on'
    || technique.type === 'pull-off'
    || technique.type === 'slide'
    || technique.type === 'legato')) {
    return true;
  }
  return previous !== undefined
    && (previous.technique === 'hammer' || previous.technique === 'pull');
}

/**
 * Легато для нот, у которых техники назначаются позже (`MelodyBeatEvent`).
 *
 * Переход считается легато, если соседние ноты стоят на одной струне
 * с шагом 1–4 лада — именно это правило потом использует генератор техник
 * (хаммер-он / пул-офф). Солверу такой переход нужно удержать на струне,
 * поэтому перенос на другую струну получает штраф.
 */
export function detectLegatoFromPositions<T extends ApplicatureTarget>(
  note: T,
  previous: T | undefined,
): boolean {
  if (!previous || previous.fret === null || note.fret === null) return false;
  if (previous.string !== note.string) return false;
  const delta = Math.abs(note.fret - previous.fret);
  return delta >= 1 && delta <= 4;
}

/** Питч-класс ноты: из имени, а если его нет — из текущей струны и лада. */
function resolvePitchClass(
  note: ApplicatureTarget,
  resolved: ResolvedFingeringOptions,
): number | null {
  const fromName = noteNameToPitchClass(note.pitch);
  if (fromName !== null) return fromName;

  if (note.fret !== null && note.fret >= 0 && note.string >= 0 && note.string < resolved.tuning.length) {
    return (resolved.tuning[note.string] + note.fret) % 12;
  }

  return null;
}

/** MIDI-нота текущей аппликатуры — «якорь» октавы. */
function resolveAnchorMidi(
  note: ApplicatureTarget,
  resolved: ResolvedFingeringOptions,
): number | null {
  if (note.fret === null || note.fret < 0) return null;
  if (note.string < 0 || note.string >= resolved.tuning.length) return null;
  return resolved.tuning[note.string] + note.fret;
}
