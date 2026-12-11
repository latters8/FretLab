// src/services/sampleLevels.ts
//
// Громкость образцов внутри набора.
//
// Записи сделаны в разное время и на разной громкости: открытая струна
// пишется громко, двенадцатый лад — тихо (у грифа слабее сигнал). Если
// оставить как есть, верхние ноты на грифе почти не слышно: они в пять-
// девять раз тише открытых струн.
//
// Поэтому образцы внутри набора выравниваются: тихие подтягиваются к
// громкости самого громкого, громкие не трогаются вовсе. Считается это
// по самим файлам, поэтому новая запись подхватится сама.

/** Замер одного образца. */
export interface SampleLevel {
  /** Пик сигнала, 0…1. */
  peak: number;
  /** Среднеквадратичный уровень, 0…1. */
  rms: number;
}

/** Насколько можно поднять образец, даже если он записан совсем тихо. */
const MAX_BOOST = 12;

/**
 * Разница уровней, ниже которой образцы считаются одинаковыми.
 *
 * Два раза по громкости — это примерно 6 дБ: такую разницу человек не
 * слышит, и трогать её незачем.
 */
const LEVEL_TOLERANCE = 2;

/** Потолок сигнала после усиления: чуть ниже единицы, чтобы не клиппить. */
const PEAK_LIMIT = 0.95;

/** Замерить пик и средний уровень буфера. */
export function measureLevel(buffer: AudioBuffer): SampleLevel {
  let peak = 0;
  let sum = 0;
  let count = 0;

  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) {
      const value = data[i];
      const absolute = value < 0 ? -value : value;
      if (absolute > peak) peak = absolute;
      sum += value * value;
      count += 1;
    }
  }

  return { peak, rms: count > 0 ? Math.sqrt(sum / count) : 0 };
}

/**
 * Подобрать усиление каждого образца набора.
 *
 * Ориентир — самый громкий образец: он остаётся как есть, остальные
 * подтягиваются к нему. Разница меньше 6 дБ не трогается вовсе, слишком
 * тихие образцы не поднимаются выше потолка по пику, а уже громкие записи
 * не приглушаются.
 */
export function equalizeLevels(levels: Record<string, SampleLevel>): Record<string, number> {
  const gains: Record<string, number> = {};
  const entries = Object.entries(levels);
  const reference = entries.reduce((max, [, level]) => Math.max(max, level.rms), 0);

  entries.forEach(([note, level]) => {
    if (reference <= 0 || level.rms <= 0 || level.peak <= 0) {
      gains[note] = 1;
      return;
    }

    const ratio = reference / level.rms;
    let gain = ratio < LEVEL_TOLERANCE ? 1 : Math.min(ratio, MAX_BOOST);

    // После усиления сигнал не должен упираться в единицу.
    const peakGain = PEAK_LIMIT / level.peak;
    if (peakGain > 1) gain = Math.min(gain, peakGain);

    gains[note] = gain;
  });

  return gains;
}

/** Умножить сигнал буфера на усиление. */
export function applyGain(buffer: AudioBuffer, gain: number): void {
  if (gain === 1) return;

  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) {
      data[i] *= gain;
    }
  }
}
