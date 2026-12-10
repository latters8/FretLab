// src/utils/numberInput.ts
//
// Числовые поля ввода: темп практики и BPM генератора соло.
//
// Поле — управляемое, и значение в нём нельзя обрезать на лету: React тут же
// переписывал бы поле, и следующая цифра дописывалась бы к уже обрезанному
// числу (ввод «120» превращался в «220»). Поэтому набираемое число живёт в
// черновике, а само значение применяется только когда число допустимо.

export interface NumberRange {
  min: number;
  max: number;
}

/** Диапазон темпа в практике импровизации. */
export const PRACTICE_TEMPO_RANGE: NumberRange = { min: 40, max: 220 };

/**
 * Диапазон BPM генератора соло.
 *
 * Перекрывает жанровые диапазоны (70…210) с запасом: узкий диапазон жанра
 * всё равно применяется при генерации.
 */
export const SOLO_BPM_RANGE: NumberRange = { min: 40, max: 240 };

/**
 * Значение для применения.
 *
 * Пустое или нечисловое поле оставляет прежнее значение, число за пределами
 * диапазона обрезается по краям.
 */
export function normalizeNumberInput(raw: string, current: number, range: NumberRange): number {
  const parsed = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(parsed)) return current;
  return Math.max(range.min, Math.min(range.max, parsed));
}

/**
 * Значение, которое можно применить сразу, не трогая черновик поля.
 *
 * Возвращает `null`, если число ещё не дописано или выходит за диапазон.
 */
export function numberInputInRange(raw: string, range: NumberRange): number | null {
  const parsed = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(parsed)) return null;
  if (parsed < range.min || parsed > range.max) return null;
  return parsed;
}
