import type {
  BassBeatEvent,
  DrumBeatEvent,
  FretLabArrangement,
  FretLabGenre,
  GuitarTechnique,
  MelodyBeatEvent,
} from '../types/song';
import { getStyleRule, type StyleRule } from './styleRules';
import {
  ENABLE_FINGERING_SOLVER,
  applyFingeringToNotes,
  detectLegatoFromPositions,
} from '../ai/fingering';
import { MELODY_FINGERING_OPTIONS } from '../config/fingering';
import { normalizePitch, pitchClass } from './melodyTheory';
import { noteNameForClass, planPhrase } from './phrasePlanner';

export type MelodyRhythm = 'style' | 'eighths' | 'syncopated' | 'triplets' | 'dotted' | 'long';

export interface GeneratedMelodyEvent extends MelodyBeatEvent {
  accent: boolean;
  duration: string;
}

export interface TechniqueGenerationConfig {
  enableTechniques?: boolean;
  minimumTechniqueRatio?: number;
  techniqueProbabilities?: Partial<Record<GuitarTechnique['type'], number>>;
}

export const DEFAULT_TECHNIQUE_CONFIG: Required<TechniqueGenerationConfig> = {
  enableTechniques: true,
  minimumTechniqueRatio: 0.2,
  techniqueProbabilities: {
    bend: 0.32,
    vibrato: 0.32,
    'hammer-on': 0.42,
    'pull-off': 0.42,
    slide: 0.4,
    harmonic: 0.18,
    'palm-mute': 0.3,
    legato: 0.45,
  },
};

interface RhythmSlot {
  beat: number;
  durationBeats: number;
  accent: boolean;
  cadence?: boolean;
}

/**
 * Ритмическая сетка такта для ритма, выбранного вручную.

 * В «стилевом» режиме ритм задаёт сама фигура из базы: у блюзового бокса
 * это шатфл, у фанка — шестнадцатые, у панка — пульс. Здесь собрана сетка
 * для ручного выбора ритма: доли и их длительности.

 * @param resolvedRhythm разновидность ритма, вычисленная для стиля
 * @param rhythm ритм, выбранный пользователем
 * @param style правило стиля (плотность нот)
 * @param beatsPerBar долей в такте
 */
function buildRhythmGrid(
  resolvedRhythm: ReturnType<typeof resolveRhythm>,
  rhythm: MelodyRhythm,
  style: StyleRule,
  beatsPerBar: number,
): RhythmSlot[] {
  const beatScale = beatsPerBar / 4;

  if (resolvedRhythm === 'shuffle') {
    return [
      { beat: 0, durationBeats: 0.7, accent: true },
      { beat: 0.75, durationBeats: 0.28, accent: false },
      { beat: 2, durationBeats: 0.7, accent: true },
      { beat: 3, durationBeats: 0.7, accent: true },
    ].map(slot => ({ ...slot, beat: slot.beat * beatScale, durationBeats: slot.durationBeats * beatScale }));
  }

  if (resolvedRhythm === 'syncopated') {
    return [
      { beat: 0, durationBeats: 0.35, accent: true },
      { beat: 0.75, durationBeats: 0.25, accent: false },
      { beat: 1.5, durationBeats: 0.35, accent: false },
      { beat: 2, durationBeats: 0.35, accent: true },
      { beat: 2.75, durationBeats: 0.25, accent: false },
      { beat: 3.5, durationBeats: 0.35, accent: false },
    ].map(slot => ({ ...slot, beat: slot.beat * beatScale, durationBeats: slot.durationBeats * beatScale }));
  }

  if (resolvedRhythm === 'triplets') {
    return [0, 1, 2, 3].flatMap(beat => [
      { beat, durationBeats: 0.28, accent: beat === 0 || beat === 2 },
      { beat: beat + 2 / 3, durationBeats: 0.28, accent: false },
    ]).map(slot => ({ ...slot, beat: slot.beat * beatScale, durationBeats: slot.durationBeats * beatScale }));
  }

  if (rhythm === 'eighths') {
    return [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]
      .filter(beat => beat * beatScale < beatsPerBar)
      .map((beat, index) => ({
        beat: beat * beatScale,
        durationBeats: 0.46 * beatScale,
        accent: index % 2 === 0,
      }));
  }

  if (rhythm === 'dotted') {
    return [0, 0.75, 1, 1.75, 2, 2.75, 3, 3.75]
      .filter(beat => beat * beatScale < beatsPerBar)
      .map((beat, index) => ({
        beat: beat * beatScale,
        durationBeats: (index % 2 === 0 ? 0.68 : 0.22) * beatScale,
        accent: index % 2 === 0,
      }));
  }

  if (rhythm === 'long') {
    return [
      { beat: 0, durationBeats: 1.4, accent: true },
      { beat: 2, durationBeats: 1.2, accent: true },
    ].map(slot => ({ ...slot, beat: slot.beat * beatScale, durationBeats: slot.durationBeats * beatScale }));
  }

  if (style.melodyDensity === 'high') {
    return [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]
      .filter(beat => beat * beatScale < beatsPerBar)
      .map((beat, index) => ({
        beat: beat * beatScale,
        durationBeats: 0.42 * beatScale,
        accent: index % 4 === 0,
      }));
  }

  if (style.melodyDensity === 'medium') {
    return [0, 1, 2, 2.75, 3.5]
      .filter(beat => beat * beatScale < beatsPerBar)
      .map((beat, index) => ({
        beat: beat * beatScale,
        durationBeats: (index === 4 ? 0.4 : 0.72) * beatScale,
        accent: beat === 0 || beat === 2,
      }));
  }

  return [
    { beat: 0, durationBeats: 0.8, accent: true },
    { beat: 1.5, durationBeats: 0.65, accent: false },
    { beat: 3, durationBeats: 0.85, accent: true },
  ].map(slot => ({ ...slot, beat: slot.beat * beatScale, durationBeats: slot.durationBeats * beatScale }));
}

interface BassPatternSlot {
  beat: number;
  tone: 0 | 1 | 2;
  duration: number;
}

interface DrumGroove {
  kick: number[];
  snare: number[];
  ghostSnare?: number[];
  hats: number[];
  ride?: number[];
}

const GUITAR_OPEN_MIDI = [64, 59, 55, 50, 45, 40];

/**
 * Лад, выше которого позиция считается неудобной.
 *
 * Совпадает с `comfortFret` в настройках солвера: в пределах 2–12 ладов
 * рука работает свободно, выше — это осознанно выбранная верхняя позиция.
 */
const COMFORT_FRET = 12;

const NATURAL_HARMONIC_SEMITONES: Record<number, number> = {
  3: 31,
  4: 28,
  5: 24,
  7: 19,
  12: 12,
};

function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000;
  };
}

const MAJOR_PROGRESSIONS = [
  [0, 4, 5, 3],
  [0, 5, 3, 4],
  [1, 4, 0, 5],
  [0, 3, 1, 4],
  [5, 3, 0, 4],
];
const MINOR_PROGRESSIONS = [
  [0, 5, 2, 6],
  [0, 3, 6, 5],
  [0, 4, 5, 3],
  [0, 5, 3, 4],
  [3, 6, 0, 5],
];
const SHORT_SCALE_PROGRESSIONS = [
  [0, 3, 2, 1],
  [0, 2, 3, 1],
  [2, 3, 0, 1],
  [0, 1, 2, 3],
  [0, 3, 1, 2],
];
// Блюзовая форма I–IV–V (индексы в наборе [I, IV, V]).
const BLUES_PROGRESSIONS = [
  [0, 1, 0, 2], // I – IV – I – V (12-тактовый блюз по такту)
  [0, 0, 1, 2], // I – I – IV – V
  [0, 2, 1, 0], // I – V – IV – I
];

export function generateProgressionIndices(seed: number, chordCount: number, mode: string): number[] {
  const count = Math.max(1, Math.floor(chordCount));
  const random = seededRandom(seed + 83);
  const isMajorMode = mode === 'major' || mode === 'lydian' || mode === 'mixolydian';
  const isBluesMode = mode === 'blues';
  const templates = count >= 7
    ? isMajorMode ? MAJOR_PROGRESSIONS : MINOR_PROGRESSIONS
    : isBluesMode ? BLUES_PROGRESSIONS : SHORT_SCALE_PROGRESSIONS;
  const template = templates[Math.floor(random() * templates.length)];

  return template.map(degree => degree % count);
}

function resolveRhythm(genre: FretLabGenre, rhythm: MelodyRhythm): 'eighths' | 'syncopated' | 'triplets' | 'dotted' | 'long' | 'shuffle' {
  if (rhythm !== 'style') return rhythm;

  const rule = getStyleRule(genre);
  if (rule.feel === 'shuffle' || rule.feel === 'swing') return 'shuffle';
  if (genre === 'Funk' || genre === 'Groove Metal') return 'syncopated';
  return 'eighths';
}


/** Позиция ноты на грифе: струна (0 = высокая E), лад и MIDI-высота. */
export interface GuitarPosition {
  string: number;
  fret: number;
  midi: number;
}

/** Кандидат аппликатуры с посчитанной базовой стоимостью. */
interface PositionCandidate extends GuitarPosition {
  /** Стоимость без учёта положения руки относительно прошлой ноты. */
  baseCost: number;
  /** Шаг по ладам относительно прошлой ноты (на той же струне). */
  step: number;
}

/**
 * Штраф за неудобную высоту позиции.
 *
 * В пределах 2–12 ладов рука работает свободно, выше — это уже верхняя
 * позиция, до которой дотягиваются осознанно. Без этого штрафа «удержание
 * позиции» уводило руку всё выше по грифу: высота ноты та же, а табулатура
 * выглядит так, будто играют на 15-м ладу.
 */
function comfortCost(fret: number): number {
  if (fret <= 2) return (2 - fret) * 0.35;
  if (fret <= COMFORT_FRET) return 0;
  return (fret - COMFORT_FRET) * 0.6;
}

/**
 * Позиция для точной MIDI-высоты.
 *
 * Когда высоту задаёт фигура из базы, нота должна прозвучать ровно на
 * указанной высоте — выбор струны не должен её менять. Выбирается та
 * струна, на которой играть удобнее всего.
 */
function chooseGuitarPositionForMidi(midi: number, previous: GuitarPosition | null): GuitarPosition {
  const candidates: PositionCandidate[] = [];

  GUITAR_OPEN_MIDI.forEach((openMidi, string) => {
    const fret = midi - openMidi;
    if (fret < 0 || fret > 18) return;
    candidates.push({
      string,
      fret,
      midi,
      baseCost: Math.abs(fret - 7) * 0.08 + (fret === 0 ? 3 : 0) + comfortCost(fret),
      step: previous === null ? 0 : fret - previous.fret,
    });
  });

  return pickBestPosition(candidates, previous);
}

/**
 * Выбор лучшей позиции из кандидатов с учётом удержания позиции.
 *
 * Кандидат на прежней струне получает бонус, тем больший, чем меньше шаг
 * по ладам: так фраза остаётся связной и появляется легато. Но бонус не
 * бесконечен — неудобная позиция всё же уступает удобной.
 */
function pickBestPosition(candidates: PositionCandidate[], previous: GuitarPosition | null): GuitarPosition {
  if (candidates.length === 0) {
    return { string: 2, fret: 0, midi: GUITAR_OPEN_MIDI[2] };
  }

  // Есть ли вариант, который игрок берёт не срывая позиции (шаг 1–4 лада
  // — это классический хаммер-он/пул-офф) или хотя бы рядом (1–7 ладов)?
  const onSameString = previous
    ? candidates.filter(candidate => candidate.string === previous.string)
    : [];
  const holdsPosition = onSameString.some(candidate => {
    const step = Math.abs(candidate.step);
    return step >= 1 && step <= 4;
  });
  const staysClose = onSameString.some(candidate => {
    const step = Math.abs(candidate.step);
    return step >= 1 && step <= 7;
  });

  let best = candidates[0];
  let bestCost = Number.POSITIVE_INFINITY;

  candidates.forEach(candidate => {
    let cost = candidate.baseCost;

    if (previous) {
      if (candidate.string === previous.string) {
        const step = Math.abs(candidate.step);
        // Шаг 1–4 лада: та же струна, связная фраза — самая естественная
        // аппликатура. 5–7 ладов — рука ещё дотягивается, но уже не точно.
        if (step >= 1 && step <= 4) cost -= 1.2;
        else if (step >= 1 && step <= 7) cost -= 0.5;
      } else if (holdsPosition) {
        // Ушли на другую струну, хотя могли остаться — рвём фразу.
        cost += 0.7;
      } else if (staysClose) {
        cost += 0.3;
      }
    }

    if (cost < bestCost) {
      bestCost = cost;
      best = candidate;
    }
  });

  return { string: best.string, fret: best.fret, midi: best.midi };
}


function durationName(durationBeats: number): string {
  if (durationBeats <= 0.3) return '16n';
  if (durationBeats <= 0.55) return '8n';
  if (durationBeats <= 0.8) return '8n.';
  if (durationBeats <= 1.2) return '4n';
  if (durationBeats <= 2.1) return '2n';
  return '1n';
}

/**
 * Пауза короче этого — не пауза, а связка.
 *
 * Живой музыкант не поднимает палец заранее: короткая пауза между нотами
 * означает, что нота просто держится дольше. Более длинные паузы остаются
 * паузами — это «вдох» перед следующей мыслью.
 */
const LEGATO_GAP = 0.3;

/**
 * Закрывает малые паузы внутри фразы.
 *
 * Пауза до 0.3 доли поглощается: предыдущая нота держится до начала
 * следующей. Так фраза звучит слитно, а в нотации не появляется
 * «дыр» между нотами.
 */
function closeSmallGaps(
  events: GeneratedMelodyEvent[],
  fromIndex: number,
  threshold: number,
): void {
  let held: GeneratedMelodyEvent | undefined;

  for (let index = fromIndex; index < events.length; index++) {
    const event = events[index];
    if (event.isRest) {
      held = undefined;
      continue;
    }
    if (!held) {
      held = event;
      continue;
    }
    const gap = event.beatStart - (held.beatStart + held.durationBeats);
    if (gap > 0 && gap <= threshold) {
      held.durationBeats += gap;
      held.duration = durationName(held.durationBeats);
    }
    held = event;
  }
}

const TECHNIQUE_ARTICULATIONS: Record<GuitarTechnique['type'], NonNullable<MelodyBeatEvent['articulation']>> = {
  bend: 'bend',
  vibrato: 'vibrato',
  'hammer-on': 'hammer',
  'pull-off': 'pull',
  slide: 'slide',
  harmonic: 'harmonic',
  'palm-mute': 'palm-mute',
  legato: 'hammer',
};

/**
 * Шанс хаммер-она/пул-оффа в зависимости от шага по ладам.
 *
 * Полутон и целая — самые естественные шаги, их играют чаще всего.
 * Малая терция требует уверенного пальца, большая терция — уже «широкий»
 * приём, который берут заметно реже.
 */
const LEGATO_CHANCE_BY_INTERVAL = [1, 1, 1, 0.85, 0.55, 0.25];

function addTechnique(event: GeneratedMelodyEvent, technique: GuitarTechnique): void {
  const techniques = event.techniques ?? [];
  if (techniques.some(existing => existing.type === technique.type)) return;
  event.techniques = [...techniques, technique];
  if (!event.articulation || event.articulation === 'none') {
    event.articulation = TECHNIQUE_ARTICULATIONS[technique.type];
  }
}

/**
 * Назначение приёмов.
 *
 * Остались только те приёмы, которые **честно звучат**: нота играется на
 * своей высоте, а приём — это способ её взять. Бенд, слайд и вибрато
 * убраны: на семпле гитары их не сыграть (частоту семпла не тянуть),
 * и синтетическая имитация звучала «не по гитаре». Их место занимают
 * настоящие приёмы:
 *
 *  - **хаммер-он / пул-офф** — та же струна, шаг 1–4 лада, нота без паузы
 *    перед собой. Целая и малая терция — самые естественные шаги;
 *  - **гармоника** — натуральная (3, 4, 5, 7, 12 лад) или искусственная;
 *  - **palm-mute** — приглушение ладонью на низких струнах.
 *
 * Приёмов «ради процента» не бывает: если подходящей ноты нет — приёма
 * нет. Добор техник — только честная нотация легато (слив между нотами
 * на одной струне).
 */
function applyMelodyTechniques(
  events: GeneratedMelodyEvent[],
  arrangement: FretLabArrangement,
  style: StyleRule,
  config: TechniqueGenerationConfig,
): GeneratedMelodyEvent[] {
  if (!config.enableTechniques) {
    return events.map(event => ({ ...event, articulation: 'none', techniques: [] }));
  }

  const probabilities = {
    ...DEFAULT_TECHNIQUE_CONFIG.techniqueProbabilities,
    ...config.techniqueProbabilities,
  };
  const minimumRatio = Math.max(0, Math.min(1,
    config.minimumTechniqueRatio ?? DEFAULT_TECHNIQUE_CONFIG.minimumTechniqueRatio,
  ));
  const random = seededRandom(arrangement.seed + 907);
  const result = events.map(event => ({ ...event, techniques: [...(event.techniques ?? [])] }));
  const soundingNotes = result.filter(event => !event.isRest && event.fret !== null);
  let previous: GeneratedMelodyEvent | undefined;
  const beatsPerBar = Math.max(1, arrangement.timeSignature.beats);
  const phraseBeats = beatsPerBar * style.phraseLengthBars;

  for (const event of result) {
    if (event.isRest || event.fret === null) {
      previous = undefined;
      continue;
    }

    const midi = GUITAR_OPEN_MIDI[event.string] + event.fret;

    // ── Легато по одной струне: хаммер-он, пул-офф ────────────────────────
    // Легато возможно, только если предыдущая нота ещё звучит: пауза или
    // рест означают новую щипку, а не хаммер-он.
    const continues = previous !== undefined
      && event.beatStart - (previous.beatStart + previous.durationBeats) <= 0.02;

    if (previous && previous.fret !== null && previous.string === event.string && continues) {
      const fretDelta = event.fret - previous.fret;
      const interval = Math.abs(fretDelta);
      if (interval >= 1 && interval <= 4) {
        const chance = probabilities.legato * LEGATO_CHANCE_BY_INTERVAL[interval];
        if (random() < chance) {
          addTechnique(event, { type: fretDelta > 0 ? 'hammer-on' : 'pull-off' });
          addTechnique(event, { type: 'legato' });
        }
      }
    }

    const phraseProgress = (event.beatStart % phraseBeats) / phraseBeats;
    const naturalHarmonicFret = [3, 4, 5, 7, 12].includes(event.fret);
    if (
      arrangement.genre === 'Classical' &&
      ((naturalHarmonicFret && random() < probabilities.harmonic) ||
        (phraseProgress >= 0.55 && phraseProgress <= 0.75 && random() < probabilities.harmonic))
    ) {
      addTechnique(event, {
        type: 'harmonic',
        kind: naturalHarmonicFret ? 'natural' : 'artificial',
        fret: naturalHarmonicFret ? event.fret : 12,
        semitoneOffset: naturalHarmonicFret
          ? (NATURAL_HARMONIC_SEMITONES[event.fret] ?? event.fret) - event.fret
          : 12,
      });
    }

    if (
      ['Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Punk Rock'].includes(arrangement.genre) &&
      event.string >= 3 &&
      midi <= 64 &&
      event.durationBeats <= 1 &&
      random() < probabilities['palm-mute']
    ) {
      addTechnique(event, { type: 'palm-mute' });
    }

    previous = event;
  }

  if (arrangement.genre === 'Classical' && !soundingNotes.some(event =>
    event.techniques?.some(technique => technique.type === 'harmonic'),
  )) {
    const target = soundingNotes[Math.floor(soundingNotes.length / 2)];
    if (target) addTechnique(target, {
      type: 'harmonic',
      kind: 'artificial',
      fret: 12,
      semitoneOffset: 12,
    });
  }

  // Добор техник — только честной нотацией: слив (легато) между нотами
  // на одной струне. Никаких выдуманных приёмов.
  const targetCount = Math.ceil(soundingNotes.length * minimumRatio);
  let notesWithTechniques = soundingNotes.filter(event => (event.techniques?.length ?? 0) > 0).length;
  for (let index = 1; index < soundingNotes.length && notesWithTechniques < targetCount; index++) {
    const event = soundingNotes[index];
    const previousNote = soundingNotes[index - 1];
    if ((event.techniques?.length ?? 0) > 0) continue;
    if (event.isRest || event.fret === null || previousNote.fret === null) continue;
    if (previousNote.string !== event.string) continue;
    if (event.beatStart - (previousNote.beatStart + previousNote.durationBeats) > 0.02) continue;

    addTechnique(event, { type: 'legato' });
    notesWithTechniques++;
  }

  return result;
}

export function generateMelodyEvents(
  arrangement: FretLabArrangement,
  scaleNotes: string[],
  rhythm: MelodyRhythm = 'style',
  techniqueConfig: TechniqueGenerationConfig = {},
): GeneratedMelodyEvent[] {
  const beatsPerBar = Math.max(1, arrangement.timeSignature.beats);
  const scale = scaleNotes.map(normalizePitch).filter(note => pitchClass(note) >= 0);
  const safeScale = scale.length > 0 ? scale : [normalizePitch(arrangement.key) || 'C'];
  const random = seededRandom(arrangement.seed + 47);
  const style = getStyleRule(arrangement.genre);
  const resolvedRhythm = resolveRhythm(arrangement.genre, rhythm);
  const events: GeneratedMelodyEvent[] = [];
  let previousPosition: GuitarPosition | null = null;
  let previousMidi: number | null = null;

  // Ритмическая сетка такта. Если игрок выбрал ритм вручную — он главный,
  // а фигуры базы дают только высоты. В «стилевом» режиме ритм задаёт
  // сама фигура: у блюзового бокса это шатфл, у фанка — шестнадцатые.
  const slotsForBar = rhythm === 'style'
    ? undefined
    : () => buildRhythmGrid(resolvedRhythm, rhythm, style, beatsPerBar);

  const phraseLength = style.phraseLengthBars;
  const phraseCount = Math.ceil(arrangement.bars / phraseLength);

  for (let phraseIndex = 0; phraseIndex < phraseCount; phraseIndex++) {
    const phraseStartBar = phraseIndex * phraseLength;
    const phraseBars = Math.min(phraseLength, arrangement.bars - phraseStartBar);
    const phraseStartBeat = phraseStartBar * beatsPerBar;
    const phraseEndBeat = (phraseStartBar + phraseBars) * beatsPerBar;
    const hasFollowingPhrase = phraseStartBar + phraseBars < arrangement.bars;
    // Пауза между фразами — «вдох» перед следующей мыслью.
    const pauseBeats = hasFollowingPhrase ? style.pauseAfterPhraseBeats : 0;

    const planned = planPhrase({
      genre: arrangement.genre,
      style,
      scale: safeScale,
      chords: arrangement.chords,
      beatsPerBar,
      phraseStartBeat,
      phraseEndBeat,
      pauseBeats,
      isAnswer: phraseIndex % 2 === 1,
      isFinal: phraseIndex === phraseCount - 1,
      previousMidi,
      homeFret: previousPosition?.fret ?? 7,
      maxNotesPerBar: style.melodyDensityPerBar.max,
      slotsForBar,
      random,
    });

    const phraseEventStart = events.length;

    planned.forEach(note => {
      const position = chooseGuitarPositionForMidi(note.midi, previousPosition);
      previousPosition = position;
      previousMidi = note.midi;

      const phraseProgress = (note.beatStart - phraseStartBeat)
        / Math.max(1, phraseEndBeat - phraseStartBeat);
      const dynamicArc = phraseProgress <= 0.65
        ? 0.7 + 0.3 * (phraseProgress / 0.65)
        : 1 - 0.3 * ((phraseProgress - 0.65) / 0.35);
      const baseVelocity = note.accent ? 0.82 : 0.62;

      events.push({
        track: 'melody',
        pitch: noteNameForClass(note.pitchClass),
        string: position.string,
        fret: position.fret,
        isRest: false,
        beatStart: note.beatStart,
        durationBeats: note.durationBeats,
        velocity: Math.max(0.35, baseVelocity * dynamicArc),
        articulation: 'none',
        accent: note.accent,
        duration: durationName(note.durationBeats),
      });
    });

    // Связываем фразу: живой музыкант не поднимает палец заранее, поэтому
    // малые паузы закрываются — нота держится до начала следующей. Паузы
    // длиннее остаются: это «вдох» перед следующей мыслью.
    closeSmallGaps(events, phraseEventStart, LEGATO_GAP);

    if (hasFollowingPhrase && pauseBeats > 0) {
      // «Вдох» начинается сразу после последней ноты фразы: между концом
      // фразы и паузой не должно быть мёртвой тишины.
      const contentEnd = events.slice(phraseEventStart).reduce(
        (end, event) => Math.max(end, event.beatStart + event.durationBeats),
        phraseStartBeat,
      );
      const restStart = Math.min(phraseEndBeat - 0.01, contentEnd);
      const restDuration = phraseEndBeat - restStart;

      if (restDuration > 0.01) {
        events.push({
          track: 'melody',
          pitch: safeScale[0],
          string: 2,
          fret: null,
          isRest: true,
          beatStart: restStart,
          durationBeats: restDuration,
          velocity: 0,
          articulation: 'none',
          accent: false,
          duration: durationName(restDuration),
        });
      }
    }
  }

  // 🎸 Фингеринг-солвер: пересчитывает аппликатуру так, чтобы мелодию
  // было физически удобно играть (без невозможных растяжек и скачков).
  // Высота нот при этом не меняется — солвер меняет только струну и лад.
  // Солвер работает до назначения техник, чтобы приёмы получили
  // корректные MIDI-значения уже по итоговой аппликатуре.
  const fingeredEvents = ENABLE_FINGERING_SOLVER
    ? applyFingeringToNotes(events, MELODY_FINGERING_OPTIONS, detectLegatoFromPositions).notes
    : events;

  const withTechniques = applyMelodyTechniques(fingeredEvents, arrangement, style, {
    ...DEFAULT_TECHNIQUE_CONFIG,
    ...techniqueConfig,
    techniqueProbabilities: {
      ...DEFAULT_TECHNIQUE_CONFIG.techniqueProbabilities,
      ...techniqueConfig.techniqueProbabilities,
    },
  });

  // Живая динамика: сильная доля громче, проходные ноты — «живее» в
  // зависимости от стиля. Тайминг при этом точный: ритмическая сетка
  // должна читаться в табулатуре.
  return clampToArrangement(
    humanizeDynamics(withTechniques, style, seededRandom(arrangement.seed + 613)),
    arrangement.bars * beatsPerBar,
  );
}

/**
 * Живая динамика.
 *
 * Ударные доли громче, проходные — мягче; сверху добавляется небольшой
 * разброс, заданный стилем. Тайминг не трогаем: микро-сдвиги ломали бы
 * ритмическую сетку, а значит и табулатуру.
 */
function humanizeDynamics(
  events: GeneratedMelodyEvent[],
  style: StyleRule,
  random: () => number,
): GeneratedMelodyEvent[] {
  const spread = style.humanization;
  if (spread <= 0) return events;

  return events.map(event => {
    if (event.isRest) return event;
    const jitter = (random() - 0.5) * 2 * spread;
    const velocity = Math.max(0.2, Math.min(1, event.velocity * (1 + jitter)));
    return { ...event, velocity };
  });
}

/**
 * Удерживает ноты внутри аранжировки.
 *
 * Последняя нота может оказаться на самом краю: сдвиг тайминга или
 * «закрытие» малой паузы иногда выносят её за конец такта. Такую ноту
 * подрезаем по длине, а вышедшую за границу — убираем.
 */
function clampToArrangement(
  events: GeneratedMelodyEvent[],
  totalBeats: number,
): GeneratedMelodyEvent[] {
  return events
    .filter(event => event.beatStart < totalBeats - 0.001)
    .map(event => {
      if (event.beatStart + event.durationBeats <= totalBeats + 0.001) return event;
      const durationBeats = Math.max(0.05, totalBeats - event.beatStart);
      return { ...event, durationBeats, duration: durationName(durationBeats) };
    });
}


export function generateBassEvents(arrangement: FretLabArrangement): BassBeatEvent[] {
  const random = seededRandom(arrangement.seed + 17);
  const rule = getStyleRule(arrangement.genre);
  const events: BassBeatEvent[] = [];
  const beatsPerBar = Math.max(1, arrangement.timeSignature.beats);
  const beatScale = beatsPerBar / 4;
  const patterns: Record<StyleRule['bassPattern'], BassPatternSlot[][]> = {
    'root-fifth': [
      [{ beat: 0, tone: 0, duration: 1 }, { beat: 2, tone: 2, duration: 1 }],
      [{ beat: 0, tone: 0, duration: 0.8 }, { beat: 1, tone: 2, duration: 0.8 }, { beat: 2, tone: 0, duration: 0.8 }, { beat: 3, tone: 2, duration: 0.8 }],
      [{ beat: 0, tone: 0, duration: 0.8 }, { beat: 1.5, tone: 2, duration: 0.45 }, { beat: 2, tone: 0, duration: 0.8 }, { beat: 3.25, tone: 1, duration: 0.45 }],
    ],
    eighths: [
      Array.from({ length: 8 }, (_, index) => ({ beat: index * 0.5, tone: (index % 2 === 0 ? 0 : 2) as 0 | 2, duration: 0.42 })),
      Array.from({ length: 8 }, (_, index) => ({ beat: index * 0.5, tone: ([0, 2, 1, 2][index % 4]) as 0 | 1 | 2, duration: 0.42 })),
    ],
    walking: [
      [0, 1, 2, 1].map((tone, beat) => ({ beat, tone: tone as 0 | 1 | 2, duration: 0.88 })),
      [0, 2, 1, 2].map((tone, beat) => ({ beat, tone: tone as 0 | 1 | 2, duration: 0.88 })),
    ],
    syncopated: [
      [{ beat: 0, tone: 0, duration: 0.55 }, { beat: 0.75, tone: 2, duration: 0.35 }, { beat: 1.5, tone: 1, duration: 0.4 }, { beat: 2, tone: 0, duration: 0.55 }, { beat: 2.75, tone: 2, duration: 0.35 }, { beat: 3.5, tone: 1, duration: 0.35 }],
      [{ beat: 0, tone: 0, duration: 0.65 }, { beat: 1.25, tone: 1, duration: 0.35 }, { beat: 2, tone: 2, duration: 0.55 }, { beat: 3, tone: 0, duration: 0.4 }, { beat: 3.5, tone: 2, duration: 0.35 }],
    ],
    pedal: [
      [0, 1, 2, 3].map(beat => ({ beat, tone: 0 as const, duration: 0.82 })),
      [0, 1, 2, 3].map((beat, index) => ({ beat, tone: (index === 2 ? 2 : 0) as 0 | 2, duration: 0.82 })),
    ],
    gallop: [
      [{ beat: 0, tone: 0, duration: 0.62 }, { beat: 0.75, tone: 0, duration: 0.2 }, { beat: 1, tone: 0, duration: 0.2 }, { beat: 2, tone: 2, duration: 0.62 }, { beat: 2.75, tone: 0, duration: 0.2 }, { beat: 3, tone: 0, duration: 0.2 }],
      [{ beat: 0, tone: 0, duration: 0.62 }, { beat: 0.75, tone: 0, duration: 0.2 }, { beat: 1, tone: 2, duration: 0.2 }, { beat: 2, tone: 0, duration: 0.62 }, { beat: 2.75, tone: 0, duration: 0.2 }, { beat: 3, tone: 2, duration: 0.2 }],
    ],
  };

  arrangement.chords.forEach(chord => {
    if (chord.locked) return;
    const chordTones = chord.notes.length > 0
      ? chord.notes.slice(0, 3).map(normalizePitch)
      : [normalizePitch(chord.chord.match(/^[A-G](?:#|b)?/i)?.[0] ?? arrangement.key)];
    const tones = [chordTones[0], chordTones[1] ?? chordTones[0], chordTones[2] ?? chordTones[0]];
    const barStart = chord.beatStart;
    const pattern = patterns[rule.bassPattern][Math.floor(random() * patterns[rule.bassPattern].length)];
    const slots = pattern.filter(slot => slot.beat * beatScale < chord.durationBeats);

    slots.forEach((slot, index) => {
      const beatOffset = slot.beat * beatScale;
      const nextBeatOffset = (slots[index + 1]?.beat ?? 4) * beatScale;
      const availableDuration = Math.max(0.125, Math.min(chord.durationBeats - beatOffset, nextBeatOffset - beatOffset));
      const durationBeats = Math.min(slot.duration * beatScale, availableDuration * 0.9);
      const technique: BassBeatEvent['technique'] = slot.tone === 0
        ? rule.bassPattern === 'pedal' ? 'pedal' : 'root'
        : slot.tone === 2 ? 'fifth' : rule.bassPattern === 'walking' ? 'walking' : 'passing';

      events.push({
        track: 'bass',
        pitch: `${tones[slot.tone] || arrangement.key}1`,
        beatStart: barStart + beatOffset,
        durationBeats,
        velocity: (index === 0 ? 0.86 : 0.68) + random() * 0.14,
        technique,
      });
    });
  });

  return events;
}

export function generateDrumEvents(arrangement: FretLabArrangement): DrumBeatEvent[] {
  const random = seededRandom(arrangement.seed + 31);
  const rule = getStyleRule(arrangement.genre);
  const events: DrumBeatEvent[] = [];
  if (rule.drumPattern === 'none') return events;
  const beatsPerBar = Math.max(1, arrangement.timeSignature.beats);
  const beatScale = beatsPerBar / 4;
  const eighths = Array.from({ length: 8 }, (_, index) => index * 0.5);
  const shuffleRide = Array.from({ length: 4 }, (_, beat) => [beat, beat + 2 / 3]).flat();
  const grooves: Record<StyleRule['drumPattern'], DrumGroove[]> = {
    rock: [
      { kick: [0, 2], snare: [1, 3], hats: eighths },
      { kick: [0, 1.5, 2], snare: [1, 3], hats: eighths },
      { kick: [0, 2, 3.5], snare: [1, 3], hats: [0, 0.5, 1, 1.5, 2, 2.5, 3] },
    ],
    'hard-rock': [
      { kick: [0, 1.5, 2, 3.5], snare: [1, 3], hats: eighths },
      { kick: [0, 2, 2.5], snare: [1, 3], hats: eighths },
      { kick: [0, 1, 2, 3], snare: [1, 3], hats: [0, 0.5, 1, 1.5, 2, 2.5, 3] },
    ],
    metal: [
      { kick: eighths, snare: [1, 3], hats: eighths },
      { kick: [0, 0.5, 1.5, 2, 2.5, 3.5], snare: [1, 3], hats: eighths },
      { kick: [0, 1, 1.5, 2, 3, 3.5], snare: [1, 3], hats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
    ],
    thrash: [
      { kick: eighths, snare: [1, 3], hats: eighths },
      { kick: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], snare: [1, 2.5], hats: eighths },
      { kick: [0, 0.5, 1.5, 2, 2.5, 3, 3.5], snare: [1, 3], hats: [0, 0.5, 1, 1.5, 2, 2.5, 3] },
    ],
    groove: [
      { kick: [0, 1.5, 2.5, 3.5], snare: [1, 3], ghostSnare: [0.5, 2.5], hats: eighths },
      { kick: [0, 1, 2.5, 3], snare: [1, 3], ghostSnare: [0.75, 2.75], hats: [0, 0.5, 1, 1.5, 2, 2.5, 3] },
      { kick: [0, 1.5, 2, 3.25], snare: [1, 3], ghostSnare: [0.5, 2.75], hats: eighths },
    ],
    blues: [
      { kick: [0, 2], snare: [1, 3], hats: [], ride: shuffleRide },
      { kick: [0, 1.5, 2], snare: [1, 3], hats: [], ride: shuffleRide },
      { kick: [0, 2, 3], snare: [1, 3], hats: [], ride: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
    ],
    funk: [
      { kick: [0, 0.75, 1.5, 2, 2.75, 3.5], snare: [1, 3], ghostSnare: [0.5, 2.5], hats: eighths },
      { kick: [0, 1.5, 2.5, 3.25], snare: [1, 3], ghostSnare: [0.75, 2.5], hats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
      { kick: [0, 0.5, 1.75, 2.5, 3], snare: [1, 3], ghostSnare: [0.5, 2.75], hats: eighths },
    ],
    none: [],
  };

  for (let bar = 0; bar < arrangement.bars; bar++) {
    const barStart = bar * beatsPerBar;
    const grooveBank = grooves[rule.drumPattern];
    const groove = grooveBank[Math.floor(random() * grooveBank.length)];
    const drumDuration = 0.22 * beatScale;
    const append = (hit: DrumBeatEvent['hit'], offset: number, velocity: number, ghost = false) => {
      const scaledOffset = offset * beatScale;
      if (scaledOffset >= beatsPerBar) return;
      events.push({
        track: 'drums',
        hit,
        beatStart: barStart + scaledOffset,
        durationBeats: Math.min(drumDuration, beatsPerBar - scaledOffset),
        velocity,
        ...(ghost ? { ghost: true } : {}),
      });
    };

    groove.kick.forEach(offset => {
      if (offset === 0 || random() > 0.1) append('kick', offset, 0.78 + random() * 0.2);
    });
    groove.snare.forEach(offset => append('snare', offset, 0.82 + random() * 0.16));
    groove.ghostSnare?.forEach(offset => {
      if (random() > 0.25) append('snare', offset, 0.28 + random() * 0.18, true);
    });
    groove.hats.forEach(offset => {
      if (offset === 0 || random() > 0.12) append('hihat', offset, 0.38 + random() * 0.28);
    });
    groove.ride?.forEach(offset => {
      if (offset === 0 || random() > 0.08) append('ride', offset, 0.44 + random() * 0.3);
    });

    if ((bar === 0 || bar % 2 === 0) && random() > 0.25) {
      append('crash', 0, 0.72 + random() * 0.24);
    }

    if ((bar + 1) % 4 === 0 || bar === arrangement.bars - 1) {
      const fill = random() < 0.5 ? [2.5, 3, 3.5] : [2, 2.75, 3.25, 3.5];
      fill.forEach((offset, index) => {
        append(index % 2 === 0 ? 'tom' : 'snare', offset, 0.58 + random() * 0.3);
      });
      append('crash', 3.75, 0.78 + random() * 0.2);
    }
  }

  return events;
}

export function getGenreNames(): FretLabGenre[] {
  return [
    'Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal',
    'Blues', 'Blues Rock', 'Funk', 'Classical',
    'Jazz', 'Country', 'Punk Rock', 'Neo Soul',
  ];
}
