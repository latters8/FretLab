import { describe, expect, it } from 'vitest';
import { TEMPO_MAX, TEMPO_MIN, normalizeTempo, tempoInRange } from './tempoInput';

describe('tempo input', () => {
  it('keeps a typed tempo as is', () => {
    expect(normalizeTempo('120', 70)).toBe(120);
    expect(normalizeTempo('92', 70)).toBe(92);
  });

  it('keeps the previous tempo when the field is empty or broken', () => {
    expect(normalizeTempo('', 70)).toBe(70);
    expect(normalizeTempo('   ', 70)).toBe(70);
    expect(normalizeTempo('abc', 70)).toBe(70);
  });

  it('cuts a tempo out of range', () => {
    expect(normalizeTempo('25', 70)).toBe(TEMPO_MIN);
    expect(normalizeTempo('300', 70)).toBe(TEMPO_MAX);
  });

  it('applies a value only when it is already in range', () => {
    expect(tempoInRange('120')).toBe(120);
    expect(tempoInRange('40')).toBe(TEMPO_MIN);
    expect(tempoInRange('220')).toBe(TEMPO_MAX);
  });

  it('does not apply a half-typed tempo', () => {
    // «1» и «12» — это первые шаги набора «120», применять их нельзя,
    // иначе поле обрежется прямо во время ввода.
    expect(tempoInRange('1')).toBeNull();
    expect(tempoInRange('12')).toBeNull();
    expect(tempoInRange('')).toBeNull();
    expect(tempoInRange('300')).toBeNull();
  });
});
