import { describe, expect, it, vi, beforeEach } from 'vitest';

// Аудиослой в тестах не нужен: проверяем, какие частоты уходят в него.
vi.mock('../services/AudioManager', () => ({
  audioManager: {
    playServiceNote: vi.fn(),
    playServiceSequence: vi.fn(),
    playServiceChord: vi.fn(),
  },
}));

import { audioManager } from '../services/AudioManager';
import { playNote, playScale, playChordByName } from './audioEngine';

const mocked = vi.mocked(audioManager);

describe('служебные звуки', () => {
  beforeEach(() => {
    mocked.playServiceNote.mockClear();
    mocked.playServiceSequence.mockClear();
    mocked.playServiceChord.mockClear();
  });

  it('переводит ноту в частоту без смещения', () => {
    playNote('A4');
    expect(mocked.playServiceNote).toHaveBeenCalledTimes(1);
    const [freq] = mocked.playServiceNote.mock.calls[0];
    expect(freq).toBeCloseTo(440, 3);
  });

  it('играет ноту на её настоящей высоте', () => {
    // Раньше здесь был сдвиг на большую сексту: «C» звучал как A.
    playNote('C');
    const [freq] = mocked.playServiceNote.mock.calls[0];
    expect(freq).toBeCloseTo(261.626, 3);
  });

  it('подставляет четвёртую октаву, если октавы нет', () => {
    playNote('C', 0.8, 0.2);
    const [freq, duration, velocity] = mocked.playServiceNote.mock.calls[0];
    expect(freq).toBeCloseTo(261.626, 3);
    expect(duration).toBe(0.8);
    expect(velocity).toBe(0.2);
  });

  it('играет ноту с октавой на той высоте, что указана', () => {
    // Лад грифа знает октаву: шестая струна звучит как E2, а не как E4.
    playNote('E2');
    const [freq] = mocked.playServiceNote.mock.calls[0];
    expect(freq).toBeCloseTo(82.407, 3);
  });

  it('играет гамму по порядку с шагом из аргумента', () => {
    playScale(['C4', 'D4'], 150);
    expect(mocked.playServiceSequence).toHaveBeenCalledTimes(1);
    const [freqs, noteDuration, velocity, spacing] = mocked.playServiceSequence.mock.calls[0];
    expect(freqs[0]).toBeCloseTo(261.626, 3);
    expect(freqs[1]).toBeCloseTo(293.665, 3);
    expect(noteDuration).toBe(0.4);
    expect(velocity).toBe(0.12);
    expect(spacing).toBeCloseTo(0.15, 5);
  });

  it('играет аккорд теми нотами, которых он назван', () => {
    playChordByName('Em');
    expect(mocked.playServiceChord).toHaveBeenCalledTimes(1);
    const [freqs, duration, velocity] = mocked.playServiceChord.mock.calls[0];
    expect(freqs[0]).toBeCloseTo(329.628, 3);
    expect(freqs[1]).toBeCloseTo(392.0, 2);
    expect(freqs[2]).toBeCloseTo(493.883, 3);
    expect(duration).toBe(2);
    expect(velocity).toBe(0.2);
  });

  it('собирает септаккорд из четырёх нот', () => {
    playChordByName('Cmaj7');
    const [freqs] = mocked.playServiceChord.mock.calls[0];
    expect(freqs).toHaveLength(4);
    expect(freqs[0]).toBeCloseTo(261.626, 3);
    expect(freqs[3]).toBeCloseTo(493.883, 3);
  });
});
