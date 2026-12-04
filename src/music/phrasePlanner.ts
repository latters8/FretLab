/**
 * Планировщик фраз.
 *
 * Собирает мелодию из фигур «базы» ({@link ./phraseLibrary}) и проверяет их
 * теорией ({@link ./melodyTheory}):
 *
 *  - на сильной доле стоит аккордовая точка — опора гармонии;
 *  - на проходных долях живут ступени гаммы, синие ноты и подходные ноты;
 *  - фраза разрешается на терцию, квинту или корень аккорда;
 *  - перед сменой гармонии последняя нота фразы подходит к целевой ноте
 *    следующей фразы.
 *
 * Планировщик работает в «абсолютных» MIDI-высотах: фигура задаёт ход
 * в полутонах, а гриф и аппликатуру подбирает уже генератор.
 */

import type { ChordBeatEvent, FretLabGenre } from '../types/song';
import type { StyleRule } from './styleRules';
import {
  figuresForStyle,
  libraryRhythmCells,
  strongFiguresForStyle,
  type MelodicFigure,
  type RhythmCell,
} from './phraseLibrary';
import { NOTE_NAMES } from './melodyTheory';
import {
  approachNoteClasses,
  createHarmonyContext,
  figureFits,
  isUsablePitch,
  pitchClassesOf,
  resolveTargetClass,
  type HarmonicContext,
} from './melodyTheory';

/**
 * Границы мелодического диапазона (MIDI).
 *
 * Снизу — E3: арпеджио и пентатоника должны уметь лечь в нижнюю
 * половину грифа, а не тянуться к 12-му ладу. Сверху — A5: выше гитара
 * в соло не играет.
 */
const MELODY_LOW = 52;
const MELODY_HIGH = 81;

/**
 * Высота, вокруг которой живёт мелодия, пока не задана опорная нота.
 *
 * A3 — это середина «соло-регистра» на грифе: ноты отсюда ложатся
 * на 5–12 ладов верхних струн, а не на 14–17. На гитаре такая позиция
 * называется «первой позицией» — её берут чаще всего.
 */
const DEFAULT_BASE_MIDI = 57;

/** Нота, запланированная внутри фразы. */
export interface PlannedNote {
  /** Питч-класс ноты (0–11). */
  pitchClass: number;
  /** MIDI-высота ноты. */
  midi: number;
  /** Длительность в долях. */
  durationBeats: number;
  /** Акцент (нота попадает на сильную долю). */
  accent: boolean;
  /** Переход к этой ноте играется легато. */
  legato: boolean;
  /** Начало ноты в абсолютных долях. */
  beatStart: number;
  /** Id фигуры базы, из которой взята нота — для проверок и отладки. */
  figureId?: string;
}

export interface PhrasePlanOptions {
  genre: FretLabGenre;
  style: StyleRule;
  /** Ступени гаммы (имена нот). */
  scale: string[];
  /** Аккорды аранжировки. */
  chords: ChordBeatEvent[];
  /** Долей в такте. */
  beatsPerBar: number;
  /** Начало фразы в абсолютных долях. */
  phraseStartBeat: number;
  /** Конец фразы в абсолютных долях (без паузы). */
  phraseEndBeat: number;
  /** Длительность паузы после фразы. */
  pauseBeats: number;
  /** Фраза-ответ (вторая половина формы). */
  isAnswer: boolean;
  /** Последняя фраза аранжировки — завершается на корне. */
  isFinal: boolean;
  /** Высота последней ноты предыдущей фразы — для плавного перехода. */
  previousMidi: number | null;
  /**
   * Позиция (лад), в которой фраза живёт.
   *
   * Игрок держит руку в одной позиции и не ползает по грифу: от этого
   * лада фигуры и раскладываются по струнам.
   */
  homeFret: number;
  /** Максимум нот в такте (плотность стиля). */
  maxNotesPerBar: number;
  /**
   * Ритмическая сетка такта (если ритм задан вручную).
   *
   * Когда сетка есть, она определяет доли и их длительности, а фигура
   * даёт только высоты: игрок выбрал ритм — играем ноты фигуры в него.
   */
  slotsForBar?: (bar: number) => Array<{ beat: number; durationBeats: number; accent: boolean }>;
  /**
   * Держать ноты в тональности.
   *
   * В режиме импровизации это включено: ни синяя нота (♭5), ни хроматическая
   * подходная нота не появляются — только ступени гаммы и ноты аккорда.
   */
  keepInKey?: boolean;
  random: () => number;
}

/** Аккорд, звучащий в указанный момент. */
function chordAt(chords: ChordBeatEvent[], beat: number, beatsPerBar: number): ChordBeatEvent | undefined {
  const bar = Math.floor(beat / beatsPerBar);
  return chords.find(chord =>
    chord.beatStart <= beat && chord.beatStart + chord.durationBeats > beat,
  ) ?? chords[Math.min(bar, Math.max(0, chords.length - 1))];
}

/** MIDI-ноты открытых струн (индекс 0 = высокая E). */
const OPEN_STRING_MIDI = [64, 59, 55, 50, 45, 40];

/** Лад, выше которого позиция считается неудобной. */
const COMFORT_HIGH_FRET = 12;

/** Предельный лад для мелодической линии. */
const MAX_MELODY_FRET = 18;

/** Где именно лежит фигура на грифе. */
interface FigurePlacement {
  /** MIDI-высота первой ноты фигуры. */
  startMidi: number;
  /** Лад, на котором стоит рука в начале фигуры. */
  centerFret: number;
  /** Насколько позиция далека от домашней позиции фразы. */
  cost: number;
}

/**
 * Раскладка фигуры по грифу.
 *
 * Фигура **не обязана** помещаться на одной струне: широкие ходы
 * (арпеджио, октавный скачок, джазовая «шестая–септима») на одной струне
 * физически не берутся — их играют через гриф, перенося руку. Раньше такая
 * фигура просто не помещалась, и планировщик выбирал единственную
 * возможность — поднять её на верхние лады.
 *
 * Теперь позицию задаёт первая нота: рука встаёт на её лад, а остальные
 * ноты фигуры уходят на соседние струны. Ноты, не поместившиеся на
 * выбранной струне, учитываются штрафом — чем больше их, тем дальше
 * фигура «размазана» по грифу.
 */
function placementFor(
  startMidi: number,
  figure: MelodicFigure,
  homeFret: number,
): FigurePlacement | null {
  let best: FigurePlacement | null = null;

  OPEN_STRING_MIDI.forEach(openMidi => {
    const frets = figure.offsets.map(offset => startMidi + offset - openMidi);
    const firstFret = frets[0];
    if (firstFret < 1 || firstFret > MAX_MELODY_FRET) return;

    // Ноты, не поместившиеся на этой струне, уйдут на соседние.
    const spread = frets.filter(fret => fret < 1 || fret > MAX_MELODY_FRET).length;
    const centerFret = firstFret;
    const cost = Math.abs(centerFret - homeFret) + spread * 0.35;
    // Верхние лады — сознательное решение, а не то, что получается само.
    // Учитывается не только первая нота фигуры, но и её вершина: хват
    // на октаву вверх иначе уводил фразу на 15–17-й лад, где её уже
    // невозможно играть. Минимальный лад верхней ноты — на высшей струне.
    const topFret = startMidi + Math.max(...figure.offsets) - OPEN_STRING_MIDI[0];
    const highFretPenalty = Math.max(0, Math.max(centerFret, topFret) - COMFORT_HIGH_FRET) * 1.2;
    if (!best || cost + highFretPenalty < best.cost) {
      best = { startMidi, centerFret, cost: cost + highFretPenalty };
    }
  });

  return best;
}

/**
 * MIDI-высота для питч-класса.
 *
 * Выбирается октава, в которой **вся** фигура помещается в мелодический
 * диапазон — иначе фигура обрывается на середине.
 *
 * Дальше два критерия, и они тянут в разные стороны:
 *
 *  - **позиция** — фигура должна ложиться в ту же часть грифа, где живёт
 *    фраза, иначе рука уезжает в верхние лады;
 *  - **связность** — фигура должна начинаться рядом с предыдущей нотой,
 *    иначе фраза распадается на отдельные куски.
 *
 * Позиция важнее: разорвать фразу хуже, чем немного переложить её на
 * другой лад.
 */
function midiForFigure(
  noteClass: number,
  figure: MelodicFigure,
  reference: number | null,
  homeFret: number,
): FigurePlacement | null {
  const base = reference ?? DEFAULT_BASE_MIDI;
  const delta = ((noteClass - base) % 12 + 12) % 12;
  // Опора берётся в ближайшей октаве — и выше, и ниже. Раньше округление
  // всегда шло вверх, и линия ползла к верхнему краю грифа.
  const anchor = base + (delta > 6 ? delta - 12 : delta);
  const candidates = [anchor, anchor - 12, anchor + 12, anchor - 24, anchor + 24];

  const inRange = candidates.filter(candidate => {
    const lowest = candidate + Math.min(...figure.offsets);
    const highest = candidate + Math.max(...figure.offsets);
    return lowest >= MELODY_LOW && highest <= MELODY_HIGH;
  });
  if (inRange.length === 0) return null;

  const distance = (candidate: number) => reference === null
    ? Math.abs(candidate - DEFAULT_BASE_MIDI)
    : Math.abs(candidate - reference);

  let best: FigurePlacement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  inRange.forEach(candidate => {
    const placement = placementFor(candidate, figure, homeFret);
    if (!placement) return;
    // Позиция главнее: играбельность и комфорт грифа важнее, чем точное
    // сшивание двух соседних фигур. Связность весит как треть лада.
    const score = placement.cost * 2 + distance(candidate) * 0.3;
    if (score < bestScore) {
      bestScore = score;
      best = placement;
    }
  });

  return best;
}

/**
 * Рандомная импровизация: ноты не берутся из базы фигур, а выбираются на ходу.
 *
 * Правила те же, что и у планировщика фигур: на сильной доле — аккордовая
 * точка, каждая нота уместна в гармонии, фраза разрешается на аккордовой
 * точке. Отличается только источник материала: вместо готового хода движок
 * импровизирует — поэтому фраза не повторяется от раза к разу.
 *
 * Стиль при этом не снимается: он задаёт плотность, длину фразы, «вдох»
 * и то, как фраза разрешается. Ритм берётся из **всей** базы фигур: так
 * длительности не заперты в одном ходу, а на сетке шестнадцатых, и такт
 * заполняется без дыр.
 */
export function planImprovisedPhrase(options: PhrasePlanOptions): PlannedNote[] {
  const {
    style, scale, chords, beatsPerBar, phraseStartBeat, phraseEndBeat,
    pauseBeats, random,
  } = options;
  const planned: PlannedNote[] = [];
  let beat = phraseStartBeat;
  let previousMidi = options.previousMidi;
  let previousClass = previousMidi === null ? null : previousMidi % 12;
  const cells = rhythmCellsForGenre(options.genre);

  while (beat < phraseEndBeat - 0.05) {
    const bar = Math.floor(beat / beatsPerBar);
    const barStart = bar * beatsPerBar;
    const isLastBar = barStart + beatsPerBar >= phraseEndBeat;
    // В последнем такте место под паузу резервируется заранее.
    const barLimit = isLastBar ? phraseEndBeat - pauseBeats : barStart + beatsPerBar;
    const chord = chordAt(chords, beat, beatsPerBar);
    const context = createHarmonyContext(scale, chord?.notes ?? [], style.allowBlueNotes);

    let cursor = beat;
    let notesInBar = 0;

    while (cursor < barLimit - 0.05 && notesInBar < options.maxNotesPerBar) {
      const remaining = barLimit - cursor;
      const durations = pickRhythmCell(cells, remaining, options.maxNotesPerBar - notesInBar, random);
      if (durations.length === 0) break;

      let placed = 0;
      for (const duration of durations) {
        if (notesInBar >= options.maxNotesPerBar) break;
        const onBeat = Math.abs(cursor - Math.round(cursor)) < 0.01;
        const pitchClass = pickImprovisedPitch(context, onBeat, previousClass, random);
        const midi = midiForImprovised(pitchClass, previousMidi);
        if (midi === null) break;

        planned.push({
          pitchClass,
          midi,
          durationBeats: duration,
          accent: onBeat,
          legato: previousMidi !== null && Math.abs(midi - previousMidi) <= 4,
          beatStart: cursor,
        });

        previousMidi = midi;
        previousClass = pitchClass;
        cursor += duration;
        placed++;
        notesInBar++;
      }
      if (placed === 0) break;
    }

    // Ни одна нота не подошла — такт остаётся пустым, но генератор
    // не должен зациклиться.
    if (cursor <= beat) cursor = barLimit;
    beat = barStart + beatsPerBar;
  }

  applyResolution(planned, { ...options, keepInKey: true }, random);
  extendLastNote(planned, phraseEndBeat - pauseBeats, beatsPerBar);
  return planned;
}

/**
 * Ритмические ячейки для жанра.
 *
 * Ячейки берутся из всей базы, но стилевые звучат чаще: жанр слышен, а ритм
 * при этом не заперт в одном ходу.
 */
function rhythmCellsForGenre(genre: FretLabGenre): RhythmCell[] {
  const cached = RHYTHM_CELLS_BY_GENRE.get(genre);
  if (cached) return cached;

  const cells = LIBRARY_CELLS.map(cell => ({
    ...cell,
    weight: cell.weight * (cell.styles.includes(genre) ? 3 : 1),
  }));
  RHYTHM_CELLS_BY_GENRE.set(genre, cells);
  return cells;
}

/** Все ритмические ячейки базы — считаются один раз. */
const LIBRARY_CELLS = libraryRhythmCells();

/** Ячейки базы, посчитанные один раз на жанр. */
const RHYTHM_CELLS_BY_GENRE = new Map<FretLabGenre, RhythmCell[]>();

/**
 * Можно ли закрыть оставшееся место ячейками.
 *
 * Проверка идёт вперёд по остатку: если место закрывается ячейками, не
 * выходя за бюджет нот, — такт заполнится целиком, без дыры на конце.
 * Результат запоминается: остатки и бюджеты повторяются от такта к такту.
 */
function canFillCells(remaining: number, budget: number): boolean {
  if (remaining <= 0.001) return true;
  if (budget <= 0) return false;

  const key = `${remaining.toFixed(3)}|${budget}`;
  const cached = FILLABILITY.get(key);
  if (cached !== undefined) return cached;

  const result = LIBRARY_CELLS.some(cell =>
    cell.durations.length <= budget
    && cell.total <= remaining + 0.001
    && canFillCells(remaining - cell.total, budget - cell.durations.length));

  FILLABILITY.set(key, result);
  return result;
}

/** Запоминание проверок заполняемости. */
const FILLABILITY = new Map<string, boolean>();

/**
 * Ритмическая ячейка, которая заполняет оставшееся место в такте.
 *
 * Ячейка обрезается по границе доли: если места не хватает, последняя нота
 * укорачивается, а лишние отбрасываются. Так в такте не остаётся дыр, а
 * длительности стоят на сетке шестнадцатых.
 *
 * Из кандидатов выбираются те, после которых остаток ещё можно закрыть
 * ячейками: иначе в такте осталась бы дыра на конце.
 */
function pickRhythmCell(
  cells: RhythmCell[],
  remaining: number,
  noteBudget: number,
  random: () => number,
): number[] {
  // Ячейка должна помещаться по времени и по числу нот: иначе такт
  // пришлось бы обрывать на середине.
  const fitting = cells.filter(cell =>
    cell.total <= remaining + 0.001 && cell.durations.length <= noteBudget);

  const good = fitting.filter(cell =>
    canFillCells(remaining - cell.total, noteBudget - cell.durations.length));
  const pool = good.length > 0 ? good : fitting;

  if (pool.length === 0) {
    // Ни одна ячейка не влезает по числу нот — остаток закрывает одна нота.
    return remaining >= 0.25 && noteBudget >= 1 ? [remaining] : [];
  }

  const weighted = pool.flatMap(cell =>
    Array.from({ length: Math.max(1, Math.round(cell.weight)) }, () => cell),
  );
  const chosen = weighted[Math.floor(random() * weighted.length)];
  return fitDurations(chosen.durations, remaining);
}

/**
 * Длительности ячейки, урезанные по месту в такте.
 *
 * Сумма всегда равна месту (или длине ячейки, если она короче): ни одна
 * нота не выходит за границу доли.
 */
function fitDurations(durations: number[], remaining: number): number[] {
  const result: number[] = [];
  let left = remaining;

  for (const duration of durations) {
    if (left <= 0.001) break;
    const fitted = Math.min(duration, left);
    result.push(fitted);
    left -= fitted;
  }

  return result;
}

/**
 * Нота импровизации.
 *
 * На сильной доле — опора: аккордовая точка. В остальных местах берётся
 * любая уместная нота, но вес зависит от расстояния до предыдущей: живая
 * линия идёт ступенями, скачки — редкость.
 *
 * Набор нот — ступени гаммы и ноты звучащего аккорда. Вне тональности
 * импровизация не заходит: синяя нота (♭5) и хроматические подходы здесь
 * не появляются.
 */
function pickImprovisedPitch(
  context: HarmonicContext,
  onBeat: boolean,
  previousClass: number | null,
  random: () => number,
): number {
  const chordClasses = Array.from(context.chordClasses);
  const usable = Array.from(new Set([
    ...context.scaleClasses,
    ...chordClasses,
  ]));
  if (usable.length === 0) return context.scaleClasses.values().next().value ?? 0;

  const pool = onBeat && chordClasses.length > 0 ? chordClasses : usable;
  const weighted = pool.flatMap(pitchClass => {
    const distance = previousClass === null
      ? 0
      : Math.min(
        (pitchClass - previousClass + 12) % 12,
        (previousClass - pitchClass + 12) % 12,
      );
    const weight = distance === 0 ? 1 : distance <= 2 ? 6 : distance <= 4 ? 3 : 1;
    return Array.from({ length: weight }, () => pitchClass);
  });
  return weighted[Math.floor(random() * weighted.length)];
}

/**
 * Высота импровизированной ноты.
 *
 * Берётся ближайшая октава к предыдущей ноте — и выше, и ниже: так линия
 * не ползёт вверх и не падает вниз. Если ни одна октава не попадает в
 * диапазон соло, нота не ставится.
 */
function midiForImprovised(pitchClass: number, previousMidi: number | null): number | null {
  const base = previousMidi ?? DEFAULT_BASE_MIDI;
  const delta = ((pitchClass - base) % 12 + 12) % 12;
  const anchor = base + (delta > 6 ? delta - 12 : delta);
  const candidates = [anchor, anchor + 12, anchor - 12]
    .filter(midi => midi >= MELODY_LOW && midi <= MELODY_HIGH);
  return candidates.length > 0 ? candidates[0] : null;
}

/**
 * Подбор фигуры под текущую гармонию, регистр и свободное место в такте.
 *
 * Сначала берутся фигуры, которые целиком помещаются в оставшиеся доли и
 * ноты: обрезанный на ходу бокс или пентатоника звучат обрывками. Если
 * в такт помещается только часть фигуры, а сам такт ещё пуст, берётся
 * самая короткая — музыкант в конце такта тоже «дожимает» фразу.
 *
 * Дальше фигура должна встать в тройку условий: все её ноты уместны в
 * гармонии, она помещается в регистр (иначе фраза «прыгает» по октавам)
 * и её можно взять на одной позиции (иначе рука мечется по струнам).
 *
 * Из подходящих берутся те, что начинаются ближе всего к предыдущей ноте:
 * связность фразы важнее, чем редкость хода. Окно «близости» каждый раз
 * немного разное — иначе контур фразы выходил бы одинаковым при любом
 * сиде: то фраза идёт вплотную к предыдущей ноте, то делает шаг в сторону.
 *
 * Вес фигуры сохраняется — чаще встречаются те ходы, которые чаще играют,
 * — но одна и та же фигура не повторяется дважды подряд, а внутри фразы
 * предпочитаются ходы, которые ещё не звучали: иначе фраза топчется на
 * одном и том же ритмическом рисунке.
 */
function pickFigure(
  pool: MelodicFigure[],
  context: HarmonicContext,
  maxNotes: number,
  reference: number | null,
  homeFret: number,
  random: () => number,
  usedIds: Set<string>,
  lastId: string | null,
): { figure: MelodicFigure; startClass: number; startMidi: number; centerFret: number } | null {
  const fitting = pool.filter(figure => figure.offsets.length <= maxNotes);
  const candidates = fitting.length > 0
    ? fitting
    : pool.length > 0
      ? [pool.reduce((shortest, figure) =>
        (figure.offsets.length < shortest.offsets.length ? figure : shortest))]
      : [];
  if (candidates.length === 0) return null;

  // Лучшая раскладка каждой фигуры: стартовая нота — та, что ближе всего
  // к предыдущей ноте и при этом уместна в гармонии.
  const placements = new Map<string, {
    figure: MelodicFigure;
    startClass: number;
    startMidi: number;
    centerFret: number;
    distance: number;
  }>();

  candidates.forEach(figure => {
    const starts = figure.origin === 'chordTone'
      ? Array.from(context.chordClasses)
      : Array.from(context.scaleClasses);
    starts
      .filter(startClass => figureFits(figure, startClass, context))
      .forEach(startClass => {
        const placement = midiForFigure(startClass, figure, reference, homeFret);
        if (!placement) return;
        const distance = reference === null ? 0 : Math.abs(placement.startMidi - reference);
        const known = placements.get(figure.id);
        if (!known || distance < known.distance) {
          placements.set(figure.id, {
            figure,
            startClass,
            startMidi: placement.startMidi,
            centerFret: placement.centerFret,
            distance,
          });
        }
      });
  });

  const options = Array.from(placements.values());
  if (options.length === 0) return null;

  const bestDistance = Math.min(...options.map(placement => placement.distance));
  // Окно близости к предыдущей ноте: иногда фраза идёт вплотную, иногда
  // делает шаг в сторону — так контур фразы меняется от сида к сиду.
  const reach = 3 + Math.floor(random() * 5);
  const close = options.filter(placement => placement.distance <= bestDistance + reach);
  let choice = close.length > 0 ? close : options;

  // Одна и та же фигура дважды подряд не звучит.
  const withoutLast = choice.filter(placement => placement.figure.id !== lastId);
  if (withoutLast.length > 0) choice = withoutLast;

  // Внутри фразы предпочитаем фигуры, которые ещё не звучали.
  const fresh = choice.filter(placement => !usedIds.has(placement.figure.id));
  if (fresh.length > 0) choice = fresh;

  // Тяжёлые фигуры попадают в выборку чаще — так «характерные» ходы звучат
  // чаще прочих.
  const weighted = choice.flatMap(placement =>
    Array.from({ length: Math.max(1, Math.round(placement.figure.weight)) }, () => placement),
  );
  const chosen = weighted[Math.floor(random() * weighted.length)];

  return {
    figure: chosen.figure,
    startClass: chosen.startClass,
    startMidi: chosen.startMidi,
    centerFret: chosen.centerFret,
  };
}

/**
 * Планирует фразу: возвращает ноты по порядку.
 *
 * Фраза заполняется тактами. В каждом такте фигуры укладываются в
 * оставшееся время; последняя нота фразы приводится к аккордовой точке
 * (разрешению) и, если стиль это допускает, подходит к следующей фразе.
 */
export function planPhrase(options: PhrasePlanOptions): PlannedNote[] {
  const {
    genre, style, scale, chords, beatsPerBar, phraseStartBeat, phraseEndBeat,
    pauseBeats, random, slotsForBar,
  } = options;
  const allFigures = figuresForStyle(genre);
  const strongFigures = strongFiguresForStyle(genre);
  // На сильной доле нужна опора — аккордовая точка. Фигуры, которые
  // начинаются со ступени гаммы, на ударную долю не ставятся: фраза
  // должна стоять на гармонии, а не висеть над ней.
  const strongChordFigures = strongFigures.filter(figure => figure.origin === 'chordTone');
  const planned: PlannedNote[] = [];

  let previousMidi = options.previousMidi;
  /**
   * «Дом» фразы — позиция на грифе, в которой она живёт.
   *
   * Живой игрок держит руку в одном месте: он не перескакивает с позиции
   * на позицию между фразами, а перемещается внутри неё. Поэтому каждая
   * фигура ищется рядом с домом, а сам дом за фразу смещается не больше
   * чем на пару ладов — так линия остаётся связной и играбельной.
   */
  let homeFret = options.homeFret;
  let beat = phraseStartBeat;
  /**
   * Фигуры, которые уже звучали в этой фразе, и последняя из них.
   *
   * Фраза не должна топтаться на одном ходе: одна и та же фигура дважды
   * подряд не повторяется, а из оставшихся предпочитаются те, что ещё не
   * звучали. Иначе при любом сиде получается один и тот же ритмический
   * рисунок — меняются только лады.
   */
  const usedFigureIds = new Set<string>();
  let lastFigureId: string | null = null;

  while (beat < phraseEndBeat - 0.05) {
    const bar = Math.floor(beat / beatsPerBar);
    const barStart = bar * beatsPerBar;
    const isLastBar = barStart + beatsPerBar >= phraseEndBeat;
    // В последнем такте место под паузу резервируется заранее.
    const barLimit = isLastBar ? phraseEndBeat - pauseBeats : barStart + beatsPerBar;
    const chord = chordAt(chords, beat, beatsPerBar);
    // Контекст гармонии собирается на каждый такт: под ним аккорд может
    // смениться, и вместе с ним меняются допустимые ноты.
    const context = createHarmonyContext(scale, chord?.notes ?? [], style.allowBlueNotes);
    const grid = slotsForBar?.(bar) ?? null;

    let cursor = beat;
    let gridUsed = false;
    let notesInBar = 0;

    while (cursor < barLimit - 0.05) {
      if (notesInBar >= options.maxNotesPerBar) break;
      const onBeat = Math.abs(cursor - Math.round(cursor)) < 0.01;
      // На сильной доле нужна опора: аккордовая точка или устойчивая ступень.
      const pool = onBeat
        ? (strongChordFigures.length > 0 ? strongChordFigures : strongFigures)
        : allFigures;
      const remaining = options.maxNotesPerBar - notesInBar;
      const choice = pickFigure(
        pool,
        context,
        Math.max(1, remaining),
        previousMidi,
        homeFret,
        random,
        usedFigureIds,
        lastFigureId,
      );
      if (!choice) break;

      const { figure, startClass, startMidi, centerFret } = choice;
      usedFigureIds.add(figure.id);
      lastFigureId = figure.id;

      if (grid) {
        // Ритм задан вручную: доли сетки определяют длительности,
        // фигура — только высоты.
        let placed = 0;
        for (let index = 0; index < grid.length && index < figure.offsets.length; index++) {
          if (notesInBar >= options.maxNotesPerBar) break;
          const slot = grid[index];
          const slotStart = barStart + slot.beat;
          if (slotStart >= barLimit) break;
          const duration = Math.min(slot.durationBeats, barLimit - slotStart);
          if (duration <= 0.05) break;
          const midi = startMidi + figure.offsets[index];
          if (midi < MELODY_LOW || midi > MELODY_HIGH) break;

          planned.push({
            pitchClass: ((startClass + figure.offsets[index]) % 12 + 12) % 12,
            midi,
            durationBeats: duration,
            accent: slot.accent,
            legato: figure.legato && index > 0,
            beatStart: slotStart,
            figureId: figure.id,
          });
          previousMidi = midi;
          placed++;
          notesInBar++;
        }
        if (placed === 0) break;
        cursor = barStart + grid[placed - 1].beat + grid[placed - 1].durationBeats;
        gridUsed = true;
        break;
      }

      let figureCursor = cursor;
      let placed = 0;

      for (let index = 0; index < figure.offsets.length; index++) {
        if (notesInBar >= options.maxNotesPerBar) break;
        const duration = figure.rhythm[index] ?? 0.5;
        if (figureCursor + duration > barLimit + 0.001) break;
        const midi = startMidi + figure.offsets[index];
        if (midi < MELODY_LOW || midi > MELODY_HIGH) break;

        planned.push({
          pitchClass: ((startClass + figure.offsets[index]) % 12 + 12) % 12,
          midi,
          durationBeats: duration,
          accent: Math.abs(figureCursor - Math.round(figureCursor)) < 0.01,
          legato: figure.legato && index > 0,
          beatStart: figureCursor,
          figureId: figure.id,
        });
        previousMidi = midi;
        figureCursor += duration;
        placed++;
        notesInBar++;
      }

      if (placed === 0) break;
      cursor = figureCursor;
      // Дом фразы подтягивается к позиции, в которой легла фигура, но не
      // больше чем на пару ладов: фраза может сместиться вверх или вниз,
      // но не перепрыгнуть в другую часть грифа.
      homeFret = Math.max(homeFret - 2, Math.min(homeFret + 2, centerFret));
    }

    // Такт закончен — дальше следующий. Незаполненное время — тишина.
    if (!gridUsed && cursor <= beat) {
      // Ни одна фигура не подошла: такт остаётся пустым, но генератор
      // не должен зациклиться.
      cursor = barLimit;
    }
    beat = barStart + beatsPerBar;
  }

  applyResolution(planned, options, random);
  // Фраза занимает отведённое время: последняя нота держится до конца
  // фразы. Иначе перед «вдохом» остаётся мёртвая тишина — так не играет
  // ни один гитарист: последняя нота звучит, пока рука ждёт следующую
  // мысль.
  extendLastNote(planned, phraseEndBeat - pauseBeats, beatsPerBar);
  return planned;
}

/**
 * Дотягивает последнюю ноту фразы до конца отведённого времени.
 *
 * Нота держится до границы фразы, но не перешагивает на следующий такт:
 * длинная нота через такт — это уже не «дотянуть», а забыть ноту.
 */
function extendLastNote(
  planned: PlannedNote[],
  limit: number,
  beatsPerBar: number,
): void {
  const last = planned[planned.length - 1];
  if (!last) return;

  const end = last.beatStart + last.durationBeats;
  if (end >= limit - 0.01) return;

  const barStart = Math.floor(last.beatStart / beatsPerBar) * beatsPerBar;
  const target = Math.min(limit, barStart + beatsPerBar);
  if (target <= end) return;

  last.durationBeats = target - last.beatStart;
}

/**
 * Разрешение фразы и подход к следующей гармонии.
 *
 * Последняя нота фразы должна звучать в гармонии (терция, квинта или
 * корень) — это то, на чём фраза «стоит». Если стиль допускает
 * подходные ноты, перед разрешением добавляется подход к целевой ноте:
 * так гармония меняется плавно, а не «сверху».
 */
function applyResolution(
  planned: PlannedNote[],
  options: PhrasePlanOptions,
  random: () => number,
): void {
  if (planned.length === 0) return;
  const { style, chords, beatsPerBar, phraseEndBeat } = options;

  const last = planned[planned.length - 1];
  const chord = chordAt(chords, phraseEndBeat - 0.01, beatsPerBar);
  const chordClasses = Array.from(pitchClassesOf(chord?.notes ?? []));
  if (chordClasses.length === 0) return;
  const context = createHarmonyContext(options.scale, chord?.notes ?? [], style.allowBlueNotes);

  // 1. Разрешение: последняя нота приводится к аккордовой точке.
  //    Финальная фраза — на корне: это точка, где музыка приходит к
  //    гармонии и останавливается. Остальные фразы разрешаются на ближайшую
  //    аккордовую точку — так фраза не дёргается на терцию или квинту.
  const target = options.isFinal
    ? chordClasses[0]
    : (chordClasses.includes(last.pitchClass) ? last.pitchClass : undefined)
      ?? chordClasses
        .map(noteClass => ({
          noteClass,
          distance: Math.min(
            Math.abs(noteClass - last.pitchClass),
            12 - Math.abs(noteClass - last.pitchClass),
          ),
        }))
        .sort((left, right) => left.distance - right.distance)[0]?.noteClass;

  if (target !== undefined && target !== last.pitchClass) {
    last.midi += target - last.pitchClass;
    last.pitchClass = target;
  }

  if (style.approachNotes === 'none') return;

  // В ручном режиме ритм задан игроком — сетка долей главнее, поэтому
  // подходную ноту не вставляем: она сдвинула бы ноты с сетки.
  if (options.slotsForBar) return;

  // 2. Подходная нота перед разрешением — но не каждый раз: иначе
  //    каждая фраза заканчивается одинаково.
  if (random() > 0.45) return;

  // Финальная фраза аранжировки разрешается на корне — это точка, где
  // музыка приходит к гармонии и останавливается.
  const preference = options.isFinal ? 'root' : style.resolvePreference;
  const approachTarget = resolveTargetClass(chordClasses, preference) ?? target ?? last.pitchClass;
  const approaches = approachNoteClasses(approachTarget, context.scaleClasses, style.approachNotes)
    .filter(noteClass => noteClass !== last.pitchClass)
    .filter(noteClass => style.approachNotes === 'chromatic'
      || isUsablePitch(noteClass, context))
    // В тональности остаёмся: хроматический подход заменяется ступенью гаммы.
    .filter(noteClass => !options.keepInKey || context.scaleClasses.has(noteClass));
  if (approaches.length === 0) return;

  const chosen = approaches[Math.floor(random() * approaches.length)];
  // Подходная нота — шестнадцатая: она должна стоять на той же сетке, что и
  // остальные ноты фразы.
  const duration = 0.25;
  const previousNote = planned.length > 1 ? planned[planned.length - 2] : undefined;
  const earliest = (previousNote?.beatStart ?? last.beatStart) + (previousNote?.durationBeats ?? 0);
  const start = Math.max(earliest, last.beatStart - duration);
  if (start >= last.beatStart) return;

  // Разрешающая нота сдвигается, чтобы подход не наложился на неё.
  last.beatStart = start + duration;
  last.durationBeats = Math.max(0.25, last.durationBeats - duration);

  planned.splice(planned.length - 1, 0, {
    pitchClass: chosen,
    midi: last.midi - 1,
    durationBeats: last.beatStart - start,
    accent: false,
    legato: false,
    beatStart: start,
  });
}

/** Имя ноты по питч-классу. */
export function noteNameForClass(noteClass: number): string {
  return NOTE_NAMES[((noteClass % 12) + 12) % 12];
}
