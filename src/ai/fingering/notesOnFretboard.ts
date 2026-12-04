import {
  DEFAULT_FINGERING_OPTIONS,
  resolveFingeringOptions,
  type FingeringOptions,
  type ResolvedFingeringOptions,
} from '../../config/fingering';
import type { FretboardPosition } from './types';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const ENHARMONIC_MAP: Record<string, string> = {
  Db: 'C#',
  Eb: 'D#',
  Gb: 'F#',
  Ab: 'G#',
  Bb: 'A#',
};

/** Имя ноты → питч-класс (0..11) или `null`, если имя не разобрано. */
export function noteNameToPitchClass(name: string | undefined | null): number | null {
  if (!name) return null;
  const clean = name.trim().replace(/[0-9]/g, '');
  if (!clean) return null;
  const normalized = ENHARMONIC_MAP[clean] ?? clean;
  const index = NOTE_NAMES.indexOf(normalized);
  return index === -1 ? null : index;
}

/** MIDI-нота → имя ноты (без октавы). */
export function midiToNoteName(midi: number): string {
  return NOTE_NAMES[((Math.round(midi) % 12) + 12) % 12];
}

/**
 * Все физически возможные пары «струна + лад» для конкретной MIDI-ноты.
 *
 * Учитывает строй, капо, диапазон ладов и запрет открытых струн.
 * Если нота вне диапазона инструмента — возвращается пустой массив
 * (решение о drop/snap принимает вызывающий код).
 */
export function getPossiblePositions(
  pitch: number,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): FretboardPosition[] {
  const resolved = resolveFingeringOptions(options);
  return positionsFor((candidate) => candidate.midi === pitch, resolved);
}

/**
 * Все пары «струна + лад» для питч-класса (любая октава).
 *
 * Нужна, когда известен только класс высоты (например, из имени ноты
 * `C#`), но не конкретная MIDI-октава.
 */
export function getPossiblePositionsByPitchClass(
  pitchClass: number,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): FretboardPosition[] {
  const resolved = resolveFingeringOptions(options);
  const normalized = ((Math.round(pitchClass) % 12) + 12) % 12;
  return positionsFor((candidate) => candidate.midi % 12 === normalized, resolved);
}

function positionsFor(
  predicate: (candidate: FretboardPosition) => boolean,
  resolved: ResolvedFingeringOptions,
): FretboardPosition[] {
  const result: FretboardPosition[] = [];
  const capo = resolved.capoFret;
  const maxRelative = resolved.maxFret - capo;

  resolved.tuning.forEach((openMidi, stringIndex) => {
    for (let relative = 0; relative <= maxRelative; relative++) {
      if (relative === 0 && !resolved.allowOpenStrings) continue;
      if (relative < resolved.minFret - capo) continue;

      const fret = capo + relative;
      const midi = openMidi + fret;
      const candidate: FretboardPosition = { string: stringIndex, fret, midi };
      if (predicate(candidate)) result.push(candidate);
    }
  });

  return result.sort((left, right) => left.fret - right.fret || left.string - right.string);
}

/**
 * Graceful degradation: ищет ближайшую по полутонам играбельную высоту.
 *
 * 1. Если исходная нота играбельна — возвращается она же.
 * 2. Иначе перебираются отклонения −1, +1, −2, +2, … до ±12 полутонов.
 * 3. Если ничего не найдено — `null`, нота отбрасывается вызывающим кодом.
 */
export function snapToPlayable(
  pitch: number,
  options: FingeringOptions = DEFAULT_FINGERING_OPTIONS,
): number | null {
  const resolved = resolveFingeringOptions(options);
  if (getPossiblePositions(pitch, resolved).length > 0) return pitch;

  for (let delta = 1; delta <= 12; delta++) {
    const lower = pitch - delta;
    if (getPossiblePositions(lower, resolved).length > 0) return lower;

    const upper = pitch + delta;
    if (getPossiblePositions(upper, resolved).length > 0) return upper;
  }

  return null;
}
