import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MelodyNote } from '../../engines/PhraseEchoEngine';
import { startPhrasePlayback, type PhrasePlaybackDeps } from './phrasePlayback';

const makeNote = (partial: Partial<MelodyNote>): MelodyNote => ({
  pitch: 'A4',
  pitchClass: 'A',
  midi: 69,
  string: 5,
  fret: 5,
  durationBeats: 1,
  isRest: false,
  ...partial,
});

const setup = () => {
  const played: Array<{ pitch: string; duration: number; time: number }> = [];
  const highlights: number[] = [];
  const released: string[][] = [];
  let finished = 0;

  const deps: PhrasePlaybackDeps = {
    now: () => 0,
    playNote: (pitch, duration, time) => { played.push({ pitch, duration, time }); },
    highlightNote: index => { highlights.push(index); },
    releaseNotes: pitches => { released.push([...pitches]); },
    onFinish: () => { finished += 1; },
    schedule: (callback, delayMs) => globalThis.setTimeout(callback, delayMs) as unknown as number,
    cancel: handle => globalThis.clearTimeout(handle as unknown as ReturnType<typeof globalThis.setTimeout>),
  };

  return { played, highlights, released, deps, finished: () => finished };
};

describe('phrase playback', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('schedules the notes in time and keeps rests silent', () => {
    const { played, deps } = setup();
    startPhrasePlayback([
      makeNote({ pitch: 'A4' }),
      makeNote({ pitch: '', pitchClass: '', midi: 0, string: -1, fret: -1, isRest: true }),
      makeNote({ pitch: 'C5' }),
    ], 60, deps);

    expect(played).toEqual([
      { pitch: 'A4', duration: 1, time: 0.05 },
      { pitch: 'C5', duration: 1, time: 2.05 },
    ]);
  });

  it('highlights the playing note and finishes at the end', () => {
    const { highlights, deps, finished } = setup();
    startPhrasePlayback([
      makeNote({ pitch: 'A4' }),
      makeNote({ pitch: 'C5' }),
    ], 60, deps);

    vi.advanceTimersByTime(50);
    expect(highlights).toEqual([0]);

    vi.advanceTimersByTime(1000);
    expect(highlights).toEqual([0, 1]);

    vi.advanceTimersByTime(2000);
    expect(finished()).toBe(1);
  });

  it('stops the phrase: releases the notes and cancels the timers', () => {
    const { played, highlights, released, deps, finished } = setup();
    const playback = startPhrasePlayback([
      makeNote({ pitch: 'A4' }),
      makeNote({ pitch: 'C5' }),
    ], 60, deps);

    vi.advanceTimersByTime(50);
    expect(highlights).toEqual([0]);

    playback.stop();

    // Запланированные ноты сняты — включая ту, что ещё не прозвучала.
    expect(released).toEqual([['A4', 'C5']]);

    vi.advanceTimersByTime(5000);
    expect(highlights).toEqual([0]);
    expect(finished()).toBe(0);
    // Ноты после остановки не планируются заново.
    expect(played).toHaveLength(2);
  });

  it('releases every played note only once', () => {
    const { released, deps } = setup();
    const playback = startPhrasePlayback([
      makeNote({ pitch: 'A4' }),
      makeNote({ pitch: 'A4' }),
    ], 60, deps);

    playback.stop();
    expect(released).toEqual([['A4']]);
  });
});
