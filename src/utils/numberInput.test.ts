import { describe, expect, it } from 'vitest';
import {
  PRACTICE_TEMPO_RANGE,
  SOLO_BPM_RANGE,
  normalizeNumberInput,
  numberInputInRange,
} from './numberInput';

describe('number input', () => {
  it('keeps a typed value as is', () => {
    expect(normalizeNumberInput('120', 70, PRACTICE_TEMPO_RANGE)).toBe(120);
    expect(normalizeNumberInput('92', 70, PRACTICE_TEMPO_RANGE)).toBe(92);
    expect(normalizeNumberInput('128', 120, SOLO_BPM_RANGE)).toBe(128);
  });

  it('keeps the previous value when the field is empty or broken', () => {
    expect(normalizeNumberInput('', 70, PRACTICE_TEMPO_RANGE)).toBe(70);
    expect(normalizeNumberInput('   ', 70, PRACTICE_TEMPO_RANGE)).toBe(70);
    expect(normalizeNumberInput('abc', 70, PRACTICE_TEMPO_RANGE)).toBe(70);
  });

  it('cuts a value out of range', () => {
    expect(normalizeNumberInput('25', 70, PRACTICE_TEMPO_RANGE)).toBe(PRACTICE_TEMPO_RANGE.min);
    expect(normalizeNumberInput('300', 70, PRACTICE_TEMPO_RANGE)).toBe(PRACTICE_TEMPO_RANGE.max);
    expect(normalizeNumberInput('10', 120, SOLO_BPM_RANGE)).toBe(SOLO_BPM_RANGE.min);
    expect(normalizeNumberInput('999', 120, SOLO_BPM_RANGE)).toBe(SOLO_BPM_RANGE.max);
  });

  it('applies a value only when it is already in range', () => {
    expect(numberInputInRange('120', PRACTICE_TEMPO_RANGE)).toBe(120);
    expect(numberInputInRange('40', PRACTICE_TEMPO_RANGE)).toBe(PRACTICE_TEMPO_RANGE.min);
    expect(numberInputInRange('220', PRACTICE_TEMPO_RANGE)).toBe(PRACTICE_TEMPO_RANGE.max);
  });

  it('does not apply a half-typed value', () => {
    // «1» и «12» — это первые шаги набора «120», применять их нельзя,
    // иначе поле обрежется прямо во время ввода.
    expect(numberInputInRange('1', PRACTICE_TEMPO_RANGE)).toBeNull();
    expect(numberInputInRange('12', PRACTICE_TEMPO_RANGE)).toBeNull();
    expect(numberInputInRange('', PRACTICE_TEMPO_RANGE)).toBeNull();
    expect(numberInputInRange('300', PRACTICE_TEMPO_RANGE)).toBeNull();
  });

  it('keeps the zero tempo away', () => {
    // Ноль ломает секвенсор: длительность доли становится бесконечной.
    expect(normalizeNumberInput('0', 120, SOLO_BPM_RANGE)).toBe(SOLO_BPM_RANGE.min);
    expect(numberInputInRange('0', SOLO_BPM_RANGE)).toBeNull();
  });
});
