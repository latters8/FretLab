// src/components/fretboard/tempoInput.ts
//
// Ввод темпа в поле практики импровизации.
//
// Поле — управляемое, и значение в нём нельзя обрезать на лету: React тут же
// переписывал бы поле, и следующая цифра дописывалась бы к уже обрезанному
// числу (ввод «120» превращался в «220»). Поэтому набираемое число живёт в
// черновике, а само значение темпа обновляется только когда число допустимо.

export const TEMPO_MIN = 40;
export const TEMPO_MAX = 220;

/**
 * Значение темпа для применения.
 *
 * Пустое или нечисловое поле оставляет прежнее значение, число за пределами
 * диапазона обрезается по краям.
 */
export function normalizeTempo(raw: string, current: number): number {
  const parsed = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(parsed)) return current;
  return Math.max(TEMPO_MIN, Math.min(TEMPO_MAX, parsed));
}

/**
 * Значение темпа, которое можно применить сразу, не трогая черновик поля.
 *
 * Возвращает `null`, если число ещё не дописано или выходит за диапазон.
 */
export function tempoInRange(raw: string): number | null {
  const parsed = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(parsed)) return null;
  if (parsed < TEMPO_MIN || parsed > TEMPO_MAX) return null;
  return parsed;
}
