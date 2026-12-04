/**
 * Фингеринг-солвер: перевод нот в физически удобные пары «струна + лад».
 *
 * Основной вход: {@link solveFingering} — работает с MIDI-нотами.
 * Для репозиторных типов (`LickNote`, `MelodyBeatEvent`) есть адаптеры
 * в `apply.ts`: {@link applyFingeringToNotes}.
 */

export {
  DEFAULT_FINGERING_OPTIONS,
  ENABLE_FINGERING_SOLVER,
  STANDARD_TUNING,
  resolveFingeringOptions,
  type FingeringOptions,
  type ResolvedFingeringOptions,
} from '../../config/fingering';

export type {
  FingeringNote,
  FretboardPosition,
  TransitionContext,
} from './types';

export {
  getPossiblePositions,
  getPossiblePositionsByPitchClass,
  midiToNoteName,
  noteNameToPitchClass,
  snapToPlayable,
} from './notesOnFretboard';

export {
  FINGERING_WEIGHTS,
  handSpanCost,
  initialPositionCost,
  octaveShiftCost,
  openStringBonus,
  positionJumpCost,
  preferredPositionBonus,
  sameStringBonus,
  stringChangeCost,
  transitionCost,
  type FingeringWeights,
} from './costs';

export {
  computePositions,
  solveFingering,
  solveFingeringDetailed,
  solveWithCandidates,
  type FingeringCandidate,
  type FingeringEntry,
  type FingeringReport,
} from './viterbi';

export {
  applyFingeringToNotes,
  detectLegatoFromPositions,
  detectLegatoFromTechniques,
  type ApplicatureTarget,
  type ApplyFingeringResult,
} from './apply';
