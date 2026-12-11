import { describe, expect, it } from 'vitest';
import { applyGain, equalizeLevels, measureLevel } from './sampleLevels';

/** Буфер-заглушка: в тестах настоящий AudioBuffer недоступен. */
const stubBuffer = (channels: Float32Array[]): AudioBuffer => ({
  numberOfChannels: channels.length,
  getChannelData: (channel: number) => channels[channel],
} as unknown as AudioBuffer);

describe('measureLevel', () => {
  it('measures the peak and the average level', () => {
    const level = measureLevel(stubBuffer([new Float32Array([0.5, -0.25, 0.25])]));
    expect(level.peak).toBeCloseTo(0.5, 5);
    expect(level.rms).toBeCloseTo(Math.sqrt((0.25 + 0.0625 + 0.0625) / 3), 5);
  });

  it('survives a silent buffer', () => {
    const level = measureLevel(stubBuffer([new Float32Array(4)]));
    expect(level.peak).toBe(0);
    expect(level.rms).toBe(0);
  });
});

describe('equalizeLevels', () => {
  it('leaves equally loud samples alone', () => {
    const gains = equalizeLevels({
      E2: { peak: 0.8, rms: 0.19 },
      A2: { peak: 0.8, rms: 0.19 },
    });
    expect(gains).toEqual({ E2: 1, A2: 1 });
  });

  it('keeps a small difference as it is', () => {
    // В полтора раза — это меньше 6 дБ, такую разницу не слышно.
    const gains = equalizeLevels({
      E2: { peak: 0.8, rms: 0.2 },
      A2: { peak: 0.8, rms: 0.14 },
    });
    expect(gains.A2).toBe(1);
  });

  it('pulls a quiet sample up to the loudest one', () => {
    // Запись двенадцатого лада в семь раз тише открытой струны.
    const gains = equalizeLevels({
      E2: { peak: 0.86, rms: 0.19 },
      E3: { peak: 0.12, rms: 0.03 },
    });
    expect(gains.E2).toBe(1);
    expect(gains.E3).toBeCloseTo(0.19 / 0.03, 5);
  });

  it('never pushes the signal past the peak limit', () => {
    const gains = equalizeLevels({
      E2: { peak: 0.86, rms: 0.19 },
      E5: { peak: 0.077, rms: 0.018 },
    });
    expect(gains.E5 * 0.077).toBeLessThanOrEqual(0.95 + 1e-9);
  });

  it('never makes a loud sample quieter', () => {
    const gains = equalizeLevels({
      E2: { peak: 1.05, rms: 0.2 },
      E5: { peak: 0.08, rms: 0.018 },
    });
    expect(gains.E2).toBe(1);
  });

  it('survives empty and silent sets', () => {
    expect(equalizeLevels({})).toEqual({});
    expect(equalizeLevels({ E2: { peak: 0, rms: 0 } })).toEqual({ E2: 1 });
  });
});

describe('applyGain', () => {
  it('scales the signal', () => {
    const data = new Float32Array([0.1, -0.2]);
    applyGain(stubBuffer([data]), 4);
    expect(data[0]).toBeCloseTo(0.4, 5);
    expect(data[1]).toBeCloseTo(-0.8, 5);
  });

  it('keeps the signal as it is without a gain', () => {
    const data = new Float32Array([0.1]);
    applyGain(stubBuffer([data]), 1);
    expect(data[0]).toBeCloseTo(0.1, 5);
  });
});
