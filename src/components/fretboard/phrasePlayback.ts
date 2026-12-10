// src/components/fretboard/phrasePlayback.ts
//
// Воспроизведение фразы на грифе: расписание нот, подсветка играющей ноты
// и остановка.
//
// Отдельный модуль, а не логика прямо в компоненте, потому что у фразы
// есть два требования, которые легко сломать:
//   1) ноты планируются на будущее — их надо уметь снять до того, как
//      они прозвучат;
//   2) подсветка идёт по таймеру, и после остановки таймеры должны быть
//      отменены, иначе гриф продолжит «играть» молчащую фразу.

import type { MelodyNote } from '../../engines/PhraseEchoEngine';

export interface PhrasePlaybackDeps {
  /** Текущее время в секундах (в приложении — Tone.now()). */
  now: () => number;
  /** Запланировать ноту: высота, длительность в секундах, время старта. */
  playNote: (pitch: string, durationSeconds: number, time: number) => void;
  /** Подсветить ноту на грифе; индекс -1 означает «ничего не играет». */
  highlightNote: (index: number) => void;
  /** Снять запланированные ноты (в приложении — audioManager.releaseGuitarNotes). */
  releaseNotes: (pitches: string[]) => void;
  /** Фраза доиграла. */
  onFinish: () => void;
  /** Планировщик отложенных действий (в приложении — window.setTimeout). */
  schedule: (callback: () => void, delayMs: number) => number;
  /** Отменить отложенное действие (в приложении — window.clearTimeout). */
  cancel: (handle: number) => void;
}

export interface PhrasePlayback {
  /** Остановить фразу: снять ноты, отменить таймеры, погасить подсветку. */
  stop: () => void;
  /** Высоты нот, которые сейчас запланированы. */
  pitches: string[];
}

/** Отступ перед первой нотой, чтобы звук успел встать на место. */
const LEAD_IN_SECONDS = 0.05;

/**
 * Запланировать фразу.
 *
 * Ноты играют начиная с `now()`, каждая — через `60 / bpm` секунд после
 * предыдущей; паузы в счёт не входят, но занимают место во времени.
 */
export function startPhrasePlayback(
  notes: MelodyNote[],
  bpm: number,
  deps: PhrasePlaybackDeps,
): PhrasePlayback {
  const timers: number[] = [];
  const pitches: string[] = [];
  let stopped = false;

  const start = deps.now();
  const beatSeconds = 60 / bpm;
  let elapsedBeats = 0;

  notes.forEach((note, index) => {
    if (!note.isRest) {
      const time = start + LEAD_IN_SECONDS + elapsedBeats * beatSeconds;
      deps.playNote(note.pitch, note.durationBeats * beatSeconds, time);
      if (!pitches.includes(note.pitch)) pitches.push(note.pitch);
      // Подсветка ноты идёт вместе со звуком.
      const delay = Math.max(0, (time - deps.now()) * 1000);
      timers.push(deps.schedule(() => {
        if (!stopped) deps.highlightNote(index);
      }, delay));
    }
    elapsedBeats += note.durationBeats;
  });

  const totalMs = elapsedBeats * beatSeconds * 1000;
  timers.push(deps.schedule(() => {
    if (!stopped) deps.onFinish();
  }, totalMs + 100));
  timers.push(deps.schedule(() => {
    if (!stopped) deps.highlightNote(-1);
  }, totalMs + 150));

  return {
    pitches,
    stop() {
      if (stopped) return;
      stopped = true;
      timers.forEach(deps.cancel);
      // Ноты, которые ещё не прозвучали, снимаем вместе с теми, что звучат.
      deps.releaseNotes(pitches);
    },
  };
}
