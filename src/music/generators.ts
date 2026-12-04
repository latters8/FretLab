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
import { MODE_INTERVALS, type Mode } from './tonic';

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

const rhythmTemplate = (
  beats: number[],
  durations: number[],
  accents: number[],
): RhythmSlot[] => beats.map((beat, index) => ({
  beat,
  durationBeats: durations[index],
  accent: accents.includes(index),
}));

const SHUFFLE_RHYTHMS = [
  rhythmTemplate([0, 0.75, 2, 3], [0.65, 0.28, 0.65, 0.85], [0, 2, 3]),
  rhythmTemplate([0, 1, 2.25, 3.25], [0.8, 0.35, 0.55, 0.55], [0, 2]),
  rhythmTemplate([0, 0.5, 1.5, 2.5], [0.65, 0.28, 0.5, 0.7], [0, 3]),
  rhythmTemplate([0, 1.25, 2, 3], [0.75, 0.4, 0.65, 0.65], [0, 2, 3]),
];

function varyRhythmSlots(
  slots: RhythmSlot[],
  beatsPerBar: number,
  minCount: number,
  maxCount: number,
  random: () => number,
): RhythmSlot[] {
  const result = slots.map(slot => ({ ...slot }));
  const weakSlots = result.filter(slot => !slot.accent && slot.beat > 0);
  const variation = random();

  if (variation < 0.25 && result.length > minCount && weakSlots.length > 0) {
    const target = weakSlots[Math.floor(random() * weakSlots.length)];
    result.splice(result.indexOf(target), 1);
  } else if (variation < 0.65 && weakSlots.length > 0) {
    const target = weakSlots[Math.floor(random() * weakSlots.length)];
    const beatScale = beatsPerBar / 4;
    const candidates = [target.beat - 0.25 * beatScale, target.beat + 0.25 * beatScale]
      .filter(beat => beat > 0 && beat < beatsPerBar)
      .filter(beat => result.every(slot => slot === target || Math.abs(slot.beat - beat) >= 0.2 * beatScale));
    if (candidates.length > 0) {
      target.beat = candidates[Math.floor(random() * candidates.length)];
    }
  } else if (result.length < maxCount) {
    const beatScale = beatsPerBar / 4;
    const candidates = [0.5, 1.5, 2.5, 3.5]
      .map(beat => beat * beatScale)
      .filter(beat => beat < beatsPerBar)
      .filter(beat => result.every(slot => Math.abs(slot.beat - beat) >= 0.2 * beatScale));
    if (candidates.length > 0) {
      const beat = candidates[Math.floor(random() * candidates.length)];
      result.push({ beat, durationBeats: 0.35 * beatScale, accent: false });
    }
  }

  return result.sort((left, right) => left.beat - right.beat);
}

const STYLE_RHYTHM_TEMPLATES: Record<FretLabGenre, RhythmSlot[][]> = {
  Rock: [
    rhythmTemplate([0, 1.5, 2.5, 3.25], [0.85, 0.65, 0.45, 0.55], [0, 2, 3]),
    rhythmTemplate([0, 1, 2, 3.5], [0.75, 0.4, 0.75, 0.35], [0, 2]),
    rhythmTemplate([0, 0.75, 2, 2.75], [0.65, 0.3, 0.75, 0.55], [0, 2]),
    rhythmTemplate([0, 1.75, 2.5], [0.85, 0.45, 0.9], [0, 2]),
  ],
  'Hard Rock': [
    rhythmTemplate([0, 1, 2, 3.25], [0.8, 0.42, 0.8, 0.5], [0, 2]),
    rhythmTemplate([0, 0.75, 2, 3], [0.7, 0.3, 0.8, 0.65], [0, 2, 3]),
    rhythmTemplate([0, 1.5, 2.5, 3.5], [0.8, 0.5, 0.7, 0.35], [0, 2]),
    rhythmTemplate([0, 0.5, 2, 2.75, 3.5], [0.4, 0.35, 0.75, 0.3, 0.35], [0, 2]),
  ],
  Metal: [
    rhythmTemplate([0, 0.75, 1.5, 2, 2.75, 3.5], [0.62, 0.22, 0.22, 0.62, 0.22, 0.22], [0, 3]),
    rhythmTemplate([0, 0.5, 1.25, 2, 2.5, 3.25], [0.4, 0.25, 0.3, 0.65, 0.25, 0.4], [0, 3]),
    rhythmTemplate([0, 0.75, 1.25, 2, 2.75, 3], [0.6, 0.2, 0.3, 0.6, 0.2, 0.55], [0, 3, 5]),
    rhythmTemplate([0, 0.5, 1, 1.75, 2, 3.5], [0.5, 0.25, 0.35, 0.2, 0.65, 0.3], [0, 4]),
  ],
  'Thrash Metal': [
    rhythmTemplate([0, 0.75, 1.5, 2, 2.75, 3.5], [0.62, 0.22, 0.22, 0.62, 0.22, 0.22], [0, 3]),
    rhythmTemplate([0, 0.5, 1.25, 2, 2.5, 3.25], [0.4, 0.25, 0.3, 0.65, 0.25, 0.4], [0, 3]),
    rhythmTemplate([0, 0.5, 1, 1.5, 2, 3], [0.5, 0.2, 0.25, 0.25, 0.6, 0.55], [0, 4, 5]),
    rhythmTemplate([0, 0.75, 1.25, 2, 2.5, 3.5], [0.6, 0.2, 0.3, 0.6, 0.25, 0.3], [0, 3]),
  ],
  'Groove Metal': [
    rhythmTemplate([0, 1.5, 2.25, 3], [0.75, 0.35, 0.45, 0.65], [0, 3]),
    rhythmTemplate([0, 0.75, 2, 3.25], [0.65, 0.3, 0.75, 0.5], [0, 2]),
    rhythmTemplate([0, 1.25, 2.5, 3], [0.8, 0.4, 0.5, 0.65], [0, 3]),
    rhythmTemplate([0, 1.5, 2.25, 3.5], [0.7, 0.35, 0.5, 0.35], [0, 2]),
  ],
  Blues: SHUFFLE_RHYTHMS,
  'Blues Rock': SHUFFLE_RHYTHMS,
  Funk: [
    rhythmTemplate([0, 0.75, 1.5, 2, 2.75, 3.5], [0.35, 0.25, 0.35, 0.35, 0.25, 0.35], [0, 3]),
    rhythmTemplate([0, 0.5, 1.25, 2, 2.5, 3.25], [0.35, 0.2, 0.3, 0.35, 0.25, 0.4], [0, 3]),
    rhythmTemplate([0, 1, 1.75, 2.5, 3, 3.5], [0.45, 0.25, 0.25, 0.35, 0.25, 0.3], [0, 3]),
    rhythmTemplate([0, 0.75, 1.5, 2, 3, 3.25], [0.35, 0.25, 0.35, 0.35, 0.3, 0.25], [0, 3]),
  ],
  Classical: [
    rhythmTemplate([0, 0.75, 1.5, 2.5, 3], [0.75, 0.35, 0.7, 0.4, 0.65], [0, 2, 4]),
    rhythmTemplate([0, 1, 1.5, 2.5, 3.5], [0.85, 0.35, 0.6, 0.4, 0.35], [0, 3]),
    rhythmTemplate([0, 0.5, 1.5, 2, 3], [0.4, 0.35, 0.75, 0.4, 0.8], [0, 2, 4]),
    rhythmTemplate([0, 1, 2, 2.75, 3.5], [0.9, 0.65, 0.55, 0.3, 0.35], [0, 2]),
  ],
};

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

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const ENHARMONIC_MAP: Record<string, string> = {
  Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#',
};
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
const MELODIC_CONTOURS = [
  [1, -1, 2, -1, 1, 2, -2, -1],
  [2, 1, -1, -2, 1, 2, -1, -2],
  [-1, 2, 1, -1, 2, -2, 1, -1],
  [1, 2, -1, 1, -2, -1, 2, -1],
  [-2, 1, 1, 2, -1, -2, 1, 2],
  [2, -2, 1, 1, -1, 2, -2, -1],
  [-1, -2, 2, 1, -1, 2, 1, -2],
  [1, -2, 1, 2, -1, 1, -2, 2],
  [2, -1, -2, 1, 2, -1, 1, -2],
  [-2, 2, -1, 1, 1, -2, 2, -1],
  [1, 1, -2, 2, -1, 2, -1, -2],
  [-1, 2, -2, 1, 2, -1, -2, 1],
];
const STYLE_CONTOUR_INDICES: Record<FretLabGenre, number[]> = {
  Rock: [0, 1, 3],
  'Hard Rock': [1, 3, 4, 5],
  Metal: [4, 5, 7, 9],
  'Thrash Metal': [5, 6, 8, 11],
  'Groove Metal': [2, 4, 6, 9],
  Blues: [0, 2, 8, 10],
  'Blues Rock': [0, 3, 9, 10],
  Funk: [2, 6, 7, 11],
  Classical: [0, 2, 3, 7, 10],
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

function normalizePitch(note: string): string {
  const match = note.trim().match(/^[A-G](?:#|b)?/i);
  if (!match) return '';
  const pitch = match[0][0].toUpperCase() + match[0].slice(1);
  return ENHARMONIC_MAP[pitch] ?? pitch;
}

function pitchClass(note: string): number {
  return NOTE_NAMES.indexOf(normalizePitch(note));
}

function nearestScaleDegree(note: string, scale: string[]): number {
  const noteClass = pitchClass(note);
  if (noteClass < 0) return 0;

  return scale.reduce((nearest, candidate, index) => {
    const candidateClass = pitchClass(candidate);
    const nearestClass = pitchClass(scale[nearest]);
    const candidateDistance = Math.min(
      (candidateClass - noteClass + 12) % 12,
      (noteClass - candidateClass + 12) % 12,
    );
    const nearestDistance = Math.min(
      (nearestClass - noteClass + 12) % 12,
      (noteClass - nearestClass + 12) % 12,
    );
    return candidateDistance < nearestDistance ? index : nearest;
  }, 0);
}

function resolveRhythm(genre: FretLabGenre, rhythm: MelodyRhythm): 'eighths' | 'syncopated' | 'triplets' | 'dotted' | 'long' | 'shuffle' {
  if (rhythm !== 'style') return rhythm;

  const rule = getStyleRule(genre);
  if (rule.feel === 'shuffle' || rule.feel === 'swing') return 'shuffle';
  if (genre === 'Funk' || genre === 'Groove Metal') return 'syncopated';
  return 'eighths';
}

function createRhythmSlots(beatsPerBar: number, rhythm: ReturnType<typeof resolveRhythm>): RhythmSlot[] {
  const slots: RhythmSlot[] = [];
  const add = (beat: number, durationBeats: number, accent: boolean) => {
    if (beat >= beatsPerBar) return;
    slots.push({ beat, durationBeats, accent });
  };

  if (rhythm === 'eighths') {
    for (let step = 0; step < Math.ceil(beatsPerBar * 2); step++) {
      add(step * 0.5, 0.46, step % 2 === 0);
    }
  } else if (rhythm === 'shuffle') {
    for (let beat = 0; beat < beatsPerBar; beat++) {
      add(beat, 0.62, true);
      add(beat + 2 / 3, 0.29, false);
    }
  } else if (rhythm === 'triplets') {
    for (let beat = 0; beat < beatsPerBar; beat++) {
      add(beat, 0.29, true);
      add(beat + 1 / 3, 0.29, false);
      add(beat + 2 / 3, 0.29, false);
    }
  } else if (rhythm === 'dotted') {
    for (let beat = 0; beat < beatsPerBar; beat++) {
      add(beat, 0.68, true);
      add(beat + 0.75, 0.22, false);
    }
  } else if (rhythm === 'syncopated') {
    const beatScale = beatsPerBar / 4;
    [0, 0.75, 1.5, 2, 2.75, 3.5].forEach((position, index) => {
      add(position * beatScale, index % 2 === 0 ? 0.36 : 0.24, index === 0 || index === 3);
    });
  } else {
    const step = beatsPerBar >= 4 ? 2 : beatsPerBar / 2;
    for (let beat = 0; beat < beatsPerBar; beat += step) {
      add(beat, Math.min(1.7, step * 0.88), beat === 0);
    }
  }

  return slots;
}

/** Позиция ноты на грифе: струна (0 = высокая E), лад и MIDI-высота. */
export interface GuitarPosition {
  string: number;
  fret: number;
  midi: number;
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
 * Выбор аппликатуры для очередной ноты.
 *
 * Живой игрок не «ищет» позицию заново на каждой ноте: он держит руку на
 * позиции и по возможности берёт следующую ноту на **той же струне** —
 * так линия остаётся связной и появляются легато (хаммер-он / пул-офф).
 * Поэтому варианты на прежней струне получают бонус, тем больший, чем
 * меньше шаг по ладам. Но бонус не бесконечен: если позиция ушла слишком
 * высоко, рука переезжает на другую струну — так она играет, а не ползёт
 * вверх по грифу.
 */
function chooseGuitarPosition(note: string, previous: GuitarPosition | null): GuitarPosition {
  const targetClass = pitchClass(note);
  const candidates: Array<GuitarPosition & { baseCost: number; step: number }> = [];

  GUITAR_OPEN_MIDI.forEach((openMidi, string) => {
    for (let fret = 0; fret <= 18; fret++) {
      const midi = openMidi + fret;
      if (midi < 55 || midi > 81 || midi % 12 !== targetClass) continue;

      const previousMidi = previous?.midi ?? null;
      const motionCost = previousMidi === null ? Math.abs(midi - 67) * 0.35 : Math.abs(midi - previousMidi);
      const leap = previousMidi === null ? 0 : Math.abs(midi - previousMidi);
      const leapCost = leap <= 7 ? 0 : leap <= 12 ? (leap - 7) * 4 : 30 + (leap - 12) * 8;
      const positionCost = Math.abs(fret - 7) * 0.08;
      // Открытая струна звучит иначе, чем зажатая, и рвёт легато —
      // в мелодической линии её почти не используют, поэтому штрафуем.
      const openStringCost = fret === 0 ? 3 : 0;
      const step = previous === null ? 0 : fret - previous.fret;

      candidates.push({
        string,
        fret,
        midi,
        baseCost: motionCost + leapCost + positionCost + openStringCost + comfortCost(fret),
        step,
      });
    }
  });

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

function pickChordTone(notes: string[], previous: GuitarPosition | null, random: () => number): string {
  const tones = notes.map(normalizePitch).filter(note => pitchClass(note) >= 0);
  if (tones.length === 0) return 'C';

  const previousMidi = previous?.midi ?? null;
  const candidates = tones.map(note => ({
    note,
    distance: previousMidi === null
      ? Math.abs(chooseGuitarPosition(note, null).midi - 67)
      : Math.abs(chooseGuitarPosition(note, previous).midi - previousMidi),
  }));
  const weights = candidates.map(candidate => 1 / (1 + candidate.distance * 0.12));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let choice = random() * totalWeight;

  for (let index = 0; index < candidates.length; index++) {
    choice -= weights[index];
    if (choice <= 0) return candidates[index].note;
  }

  return candidates[candidates.length - 1].note;
}

function durationName(durationBeats: number): string {
  if (durationBeats <= 0.3) return '16n';
  if (durationBeats <= 0.55) return '8n';
  if (durationBeats <= 0.8) return '8n.';
  if (durationBeats <= 1.2) return '4n';
  if (durationBeats <= 2.1) return '2n';
  return '1n';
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
 * Питч-классы гаммы тональности — чтобы проверять, что приём попадает
 * в гармонию, а не просто висит на ноте.
 */
function getModePitchClasses(key: string, mode: string): Set<number> {
  const root = pitchClass(key);
  if (root < 0) return new Set();
  const intervals = MODE_INTERVALS[mode as Mode] ?? MODE_INTERVALS.major;
  return new Set(intervals.map(interval => (root + interval) % 12));
}

/**
 * Назначение приёмов.
 *
 * Приём ставится только там, где он физически возможен и музыкально
 * оправдан:
 *
 *  - **вибрато** — на длинных нотах (от четверти и дольше). На коротких
 *    нотах вибрато превращается в треск, поэтому чем короче нота, тем
 *    меньше шанс;
 *  - **хаммер-он / пул-офф** — та же струна, шаг 1–4 лада, целевая нота
 *    входит в гамму. Целая и малая терция — самые естественные шаги;
 *  - **слайд** — та же струна, шаг 2–7 ладов, обе ноты в гамме;
 *  - **бенд** — лад от 5-го, нота длинная, а цель бенда (на тон или
 *    полутон выше) попадает в гамму или в аккорд.
 *
 * Приёмов «ради процента» не бывает: если подходящей ноты нет — приёма
 * нет. Это лучше, чем декоративные слайды из несуществующих нот.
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
  const scaleClasses = getModePitchClasses(arrangement.key, arrangement.mode);

  for (const event of result) {
    if (event.isRest || event.fret === null) {
      previous = undefined;
      continue;
    }

    const midi = GUITAR_OPEN_MIDI[event.string] + event.fret;
    const previousMidi = previous && previous.fret !== null
      ? GUITAR_OPEN_MIDI[previous.string] + previous.fret
      : null;
    const noteClass = midi % 12;
    const isScaleTone = scaleClasses.has(noteClass);

    // ── Вибрато: чем длиннее нота, тем естественнее вибрато ──────────────
    if (event.articulation === 'vibrato') {
      addTechnique(event, { type: 'vibrato', depth: 0.3, rate: 5.4 });
    } else if (event.durationBeats >= 1.5 && random() < probabilities.vibrato) {
      addTechnique(event, { type: 'vibrato', depth: 0.28, rate: 5.2 });
    } else if (event.durationBeats >= 0.75 && random() < probabilities.vibrato * 0.55) {
      addTechnique(event, { type: 'vibrato', depth: 0.24, rate: 5 });
    } else if (event.durationBeats >= 0.5 && random() < probabilities.vibrato * 0.25) {
      addTechnique(event, { type: 'vibrato', depth: 0.2, rate: 5 });
    }

    // ── Легато по одной струне: хаммер-он, пул-офф, слайд ────────────────
    // Легато возможно, только если предыдущая нота ещё звучит: пауза или
    // рест означают новую щипку, а не хаммер-он.
    const continues = previous !== undefined
      && event.beatStart - (previous.beatStart + previous.durationBeats) <= 0.02;

    if (previous && previous.fret !== null && previous.string === event.string && continues) {
      const fretDelta = event.fret - previous.fret;
      const interval = Math.abs(fretDelta);
      const bothInScale = previousMidi !== null
        && isScaleTone
        && scaleClasses.has(previousMidi % 12);

      // Хаммер-он / пул-офф — шаг 1–4 лада по той же струне.
      const legatoChance = interval >= 1 && interval <= 4 && isScaleTone
        ? probabilities.legato * LEGATO_CHANCE_BY_INTERVAL[interval]
        : 0;
      // Слайд — палец скользит по ладам: 2–7 ладов, обе ноты в гамме.
      const slideChance = interval >= 2 && interval <= 7 && bothInScale
        ? probabilities.slide
        : 0;

      if (legatoChance > 0 && random() < legatoChance) {
        addTechnique(event, { type: fretDelta > 0 ? 'hammer-on' : 'pull-off' });
        addTechnique(event, { type: 'legato' });
      } else if (slideChance > 0 && previousMidi !== null && random() < slideChance) {
        addTechnique(event, { type: 'slide', fromMidi: previousMidi, toMidi: midi });
      }
    }

    // ── Бенд: цель бенда должна звучать в гармонии ───────────────────────
    const chord = arrangement.chords.find(item =>
      item.beatStart <= event.beatStart &&
      item.beatStart + item.durationBeats > event.beatStart,
    );
    const chordTones = chord?.notes.map(normalizePitch) ?? [];
    const isChordTone = chordTones.some(note => pitchClass(note) === noteClass);
    const bendChance = style.bendUsage === 'frequent'
      ? probabilities.bend
      : style.bendUsage === 'rare'
        ? probabilities.bend * 0.25
        : 0;
    if (bendChance > 0 && event.fret >= 5 && event.fret <= 15 && event.durationBeats >= 0.5) {
      // Классика: бенд делают с 5-го лада и выше; чаще на тон, реже на полутон
      const amount = random() < 0.75 ? 2 : 1;
      const targetClass = (noteClass + amount) % 12;
      const targetIsScaleTone = scaleClasses.has(targetClass);
      const targetIsChordTone = chordTones.some(note => pitchClass(note) === targetClass);
      // Цель бенда должна звучать в гармонии, а сама нота — быть её частью
      // либо вести в неё.
      const landsInHarmony = targetIsScaleTone || targetIsChordTone;
      if (
        landsInHarmony &&
        (isChordTone || targetIsChordTone) &&
        random() < bendChance
      ) {
        addTechnique(event, { type: 'bend', amount, direction: 'up' });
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
      ['Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal'].includes(arrangement.genre) &&
      event.string >= 4 &&
      midi <= 62 &&
      event.durationBeats <= 1 &&
      random() < probabilities['palm-mute']
    ) {
      addTechnique(event, { type: 'palm-mute' });
    }

    previous = event;
  }

  if (style.bendUsage === 'frequent' && !soundingNotes.some(event =>
    event.techniques?.some(technique => technique.type === 'bend'),
  )) {
    // Блюз без бенда — не блюз: ищем ноту, где бенд попадёт в гармонию
    const bendCandidates = soundingNotes.filter(event =>
      event.fret !== null &&
      event.fret >= 5 &&
      event.durationBeats >= 0.5 &&
      arrangement.chords.some(chord =>
        chord.beatStart <= event.beatStart &&
        chord.beatStart + chord.durationBeats > event.beatStart &&
        chord.notes.some(note => normalizePitch(note) === event.pitch),
      ),
    );
    const target = bendCandidates[Math.floor(random() * bendCandidates.length)];
    if (target) addTechnique(target, { type: 'bend', amount: 2, direction: 'up' });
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

  if (arrangement.genre === 'Classical' && !soundingNotes.some(event =>
    event.techniques?.some(technique => technique.type === 'slide'),
  )) {
    // Слайд — только с реальной предыдущей ноты на той же струне
    for (const event of soundingNotes) {
      const index = soundingNotes.indexOf(event);
      const previousNote = index > 0 ? soundingNotes[index - 1] : undefined;
      if (!previousNote || previousNote.fret === null || previousNote.string !== event.string) continue;
      const interval = Math.abs((event.fret ?? 0) - previousNote.fret);
      if (interval < 2 || interval > 7) continue;
      const previousMidi = GUITAR_OPEN_MIDI[previousNote.string] + previousNote.fret;
      addTechnique(event, { type: 'slide', fromMidi: previousMidi, toMidi: GUITAR_OPEN_MIDI[event.string] + (event.fret ?? 0) });
      break;
    }
  }

  // Добор техник — только осмысленными: вибрато на нотах, которые
  // действительно тянутся. Никаких искусственных слайдов.
  const targetCount = Math.ceil(soundingNotes.length * minimumRatio);
  let notesWithTechniques = soundingNotes.filter(event => (event.techniques?.length ?? 0) > 0).length;
  for (const event of soundingNotes) {
    if (notesWithTechniques >= targetCount) break;
    if ((event.techniques?.length ?? 0) > 0) continue;
    if (event.durationBeats < 0.5) continue;

    addTechnique(event, { type: 'vibrato', depth: 0.24, rate: 5 });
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
  let previousScaleIndex = -1;

  const getChordAt = (bar: number, beat = 0) => {
    const absoluteBeat = bar * beatsPerBar + beat;
    return arrangement.chords.find(chord =>
      chord.beatStart <= absoluteBeat &&
      chord.beatStart + chord.durationBeats > absoluteBeat,
    ) ?? arrangement.chords[Math.min(bar, Math.max(0, arrangement.chords.length - 1))];
  };

  const phraseLength = style.phraseLengthBars;
  let motifContour: number[] | null = null;
  let contrastContour: number[] | null = null;
  let motifRotation = 0;
  let lastMotifIndex = -1;
  for (let phraseIndex = 0, phraseStart = 0; phraseStart < arrangement.bars; phraseIndex++, phraseStart += phraseLength) {
    const phraseBars = Math.min(phraseLength, arrangement.bars - phraseStart);
    const contourChoices = STYLE_CONTOUR_INDICES[arrangement.genre];
    const formPosition = phraseIndex % 4;
    if (formPosition === 0 || !motifContour || !contrastContour) {
      // Не повторяем один и тот же контур два раза подряд: иначе четыре
      // такта звучат как одна и та же мелодия, перенесённая по кругу.
      const available = contourChoices.filter(index => index !== lastMotifIndex);
      const pool = available.length > 0 ? available : contourChoices;
      const motifIndex = pool[Math.floor(random() * pool.length)];
      lastMotifIndex = motifIndex;
      const contrastChoices = contourChoices.filter(index => index !== motifIndex);
      motifContour = MELODIC_CONTOURS[motifIndex];
      contrastContour = MELODIC_CONTOURS[
        contrastChoices[Math.floor(random() * contrastChoices.length)] ?? motifIndex
      ];
      motifRotation = Math.floor(random() * motifContour.length);
    }
    const contour = formPosition === 2
      ? contrastContour
      : formPosition === 1
        ? motifContour.map((step, index) => index % 3 === 2 ? -step : step)
        : formPosition === 3
          ? motifContour.map((step, index) => index % 4 === 3 ? -step : step)
          : motifContour;
    const answerContour = [...contour].reverse().map(step => -step);
    const contourRotation = motifRotation;
    const rhythmTemplates = STYLE_RHYTHM_TEMPLATES[arrangement.genre];
    const rhythmPatternRotation = rhythm === 'style'
      ? Math.floor(random() * rhythmTemplates.length)
      : 0;

    const questionBars = Math.max(1, Math.floor(phraseBars / 2));
    for (let barOffset = 0; barOffset < phraseBars; barOffset++) {
      const bar = phraseStart + barOffset;
      const barStart = bar * beatsPerBar;
      const isAnswer = barOffset >= questionBars;
      const isPhraseEnd = barOffset === phraseBars - 1;
      const barChord = getChordAt(bar);
      const chordTones = barChord?.notes?.length
        ? barChord.notes.map(normalizePitch).filter(note => pitchClass(note) >= 0)
        : [normalizePitch(arrangement.key) || 'C'];

      let slots: RhythmSlot[];
      if (rhythm === 'style') {
        const pattern = rhythmTemplates[(rhythmPatternRotation + barOffset) % rhythmTemplates.length];
        const beatScale = beatsPerBar / 4;
        slots = pattern.map(slot => ({
          ...slot,
          beat: slot.beat * beatScale,
          durationBeats: slot.durationBeats * beatScale,
        }));
      } else if (resolvedRhythm === 'shuffle') {
        slots = [
          { beat: 0, durationBeats: 0.7, accent: true },
          { beat: 0.75, durationBeats: 0.28, accent: false },
          { beat: 2, durationBeats: 0.7, accent: true },
          { beat: 3, durationBeats: 0.7, accent: true },
        ];
      } else if (resolvedRhythm === 'syncopated') {
        slots = [
          { beat: 0, durationBeats: 0.35, accent: true },
          { beat: 0.75, durationBeats: 0.25, accent: false },
          { beat: 1.5, durationBeats: 0.35, accent: false },
          { beat: 2, durationBeats: 0.35, accent: true },
          { beat: 2.75, durationBeats: 0.25, accent: false },
          { beat: 3.5, durationBeats: 0.35, accent: false },
        ];
      } else if (resolvedRhythm === 'triplets') {
        slots = [0, 1, 2, 3].flatMap(beat => [
          { beat, durationBeats: 0.28, accent: beat === 0 || beat === 2 },
          { beat: beat + 2 / 3, durationBeats: 0.28, accent: false },
        ]);
      } else if (rhythm === 'eighths') {
        slots = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((beat, index) => ({
          beat,
          durationBeats: 0.46,
          accent: index % 2 === 0,
        }));
      } else if (rhythm === 'dotted') {
        slots = [0, 0.75, 1, 1.75, 2, 2.75, 3, 3.75].map((beat, index) => ({
          beat,
          durationBeats: index % 2 === 0 ? 0.68 : 0.22,
          accent: index % 2 === 0,
        }));
      } else if (rhythm === 'long') {
        slots = [
          { beat: 0, durationBeats: 1.4, accent: true },
          { beat: 2, durationBeats: 1.2, accent: true },
        ];
      } else if (style.melodyDensity === 'high') {
        slots = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((beat, index) => ({
          beat,
          durationBeats: 0.42,
          accent: index % 4 === 0,
        }));
      } else if (style.melodyDensity === 'medium') {
        slots = [0, 1, 2, 2.75, 3.5].map((beat, index) => ({
          beat,
          durationBeats: index === 4 ? 0.4 : 0.72,
          accent: beat === 0 || beat === 2,
        }));
      } else {
        slots = [
          { beat: 0, durationBeats: 0.8, accent: true },
          { beat: 1.5, durationBeats: 0.65, accent: false },
          { beat: 3, durationBeats: 0.85, accent: true },
        ];
      }

      const minCount = style.melodyDensityPerBar.min;
      const maxCount = style.melodyDensityPerBar.max;
      slots = slots.slice(0, Math.max(minCount, Math.min(maxCount, slots.length)));
      if (rhythm === 'style') {
        slots = varyRhythmSlots(slots, beatsPerBar, minCount, Math.min(maxCount, 6), random);
      }
      const hasFollowingPhrase = phraseStart + phraseBars < arrangement.bars;
      const pauseBeats = isPhraseEnd && hasFollowingPhrase
        ? Math.min(style.pauseAfterPhraseBeats, beatsPerBar)
        : 0;
      const phraseEndBeat = beatsPerBar - pauseBeats;
      if (isPhraseEnd) {
        slots = slots.filter(slot => slot.beat < phraseEndBeat);
        const lastSlot = slots[slots.length - 1];
        const cadenceStart = Math.max(0, phraseEndBeat - Math.min(0.75, phraseEndBeat / 2));
        if (lastSlot && lastSlot.beat > cadenceStart) {
          lastSlot.beat = cadenceStart;
          lastSlot.durationBeats = phraseEndBeat - cadenceStart;
        }
      }

      slots.forEach((slot, slotIndex) => {
        const strongBeat = slot.beat === 0 || slot.beat === 2;
        const isCadence = isPhraseEnd && slotIndex === slots.length - 1;
        let note: string;

        if (strongBeat || isCadence) {
          const tones = chordTones.length > 0 ? chordTones : [safeScale[0]];
          if (isCadence) {
            const rootTone = tones[0];
            note = rootTone;
          } else {
            note = pickChordTone(tones, previousPosition, random);
          }
        } else {
          const selectedContour = isAnswer ? answerContour : contour;
          const contourIndex = (slotIndex + barOffset * 2 + contourRotation) % selectedContour.length;
          const preferredStep = selectedContour[contourIndex];
          if (previousScaleIndex < 0) {
            previousScaleIndex = nearestScaleDegree(chordTones[0], safeScale);
          }
          const stepDirection = preferredStep >= 0 ? 1 : -1;
          const contourStep = Math.abs(preferredStep) <= 1 ? 1 : 2;
          const expandedStep = contourStep + (random() < (formPosition === 2 ? 0.38 : 0.24) ? 1 : 0);
          const candidateIndices = [
            previousScaleIndex + stepDirection * expandedStep,
            previousScaleIndex + stepDirection * contourStep,
            previousScaleIndex + stepDirection,
            previousScaleIndex - stepDirection,
            previousScaleIndex,
          ].map(index => (index + safeScale.length) % safeScale.length);
          const uniqueCandidates = candidateIndices.filter((index, candidateIndex) =>
            candidateIndices.indexOf(index) === candidateIndex,
          );
          const candidateWeights = [5, 3.2, 1.8, 0.9, 0.25];
          const previousMidi = previousPosition?.midi ?? null;
          const weightedCandidates = uniqueCandidates
            .map(index => ({
              index,
              movement: previousMidi === null
                ? 0
                : Math.abs(chooseGuitarPosition(safeScale[index], previousPosition).midi - previousMidi),
              rank: candidateIndices.indexOf(index),
            }))
            .filter(candidate => candidate.movement <= (expandedStep > contourStep ? 9 : 7))
            .map(candidate => ({
              ...candidate,
              // Лёгкий разброс весов: живой музыкант не идёт по гамме
              // абсолютно ровно, поэтому соседняя ступень изредка
              // обгоняет «идеальную».
              weight: (candidateWeights[candidate.rank] / (1 + candidate.movement * 0.08))
                * (0.65 + random() * 0.7),
            }));
          const totalWeight = weightedCandidates.reduce((sum, candidate) => sum + candidate.weight, 0);
          let choice = random() * totalWeight;
          let chosenIndex = weightedCandidates[0]?.index ?? candidateIndices[0];
          for (const candidate of weightedCandidates) {
            choice -= candidate.weight;
            if (choice <= 0) {
              chosenIndex = candidate.index;
              break;
            }
          }

          if (previousPosition !== null) {
            const chosenMidi = chooseGuitarPosition(safeScale[chosenIndex], previousPosition).midi;
            if (Math.abs(chosenMidi - previousPosition.midi) > 9) {
              chosenIndex = candidateIndices.find(index =>
                Math.abs(chooseGuitarPosition(safeScale[index], previousPosition).midi - previousPosition.midi) <= 7,
              ) ?? chosenIndex;
            }
          }
          previousScaleIndex = chosenIndex;
          note = safeScale[chosenIndex];
        }

        const position = chooseGuitarPosition(note, previousPosition);
        previousPosition = position;
        const scaleIndex = safeScale.findIndex(candidate => normalizePitch(candidate) === normalizePitch(note));
        if (scaleIndex >= 0) previousScaleIndex = scaleIndex;
        const rawDuration = slot.durationBeats;
        const melodicDuration = rhythm === 'triplets'
          ? Math.min(0.42, rawDuration)
          : Math.max(0.5, rawDuration);
        const availableDuration = Math.max(
          0.25,
          (isPhraseEnd ? phraseEndBeat : beatsPerBar) - slot.beat,
        );
        const durationBeats = Math.min(
          Math.max(0.5, melodicDuration),
          availableDuration,
        );

        let articulation: GeneratedMelodyEvent['articulation'] = 'none';
        if (isCadence && style.vibratoOnPhraseEnd) {
          articulation = 'vibrato';
        }

        const phraseProgress = (barOffset + slot.beat / beatsPerBar) / phraseBars;
        const dynamicArc = phraseProgress <= 0.65
          ? 0.7 + 0.3 * (phraseProgress / 0.65)
          : 1 - 0.3 * ((phraseProgress - 0.65) / 0.35);
        const baseVelocity = isCadence ? 0.94 : slot.accent ? 0.82 : 0.62;

        events.push({
          track: 'melody',
          pitch: normalizePitch(note) || safeScale[0],
          string: position.string,
          fret: position.fret,
          isRest: false,
          beatStart: barStart + slot.beat,
          durationBeats,
          velocity: Math.max(0.35, baseVelocity * dynamicArc),
          articulation,
          accent: slot.accent || isCadence,
          duration: durationName(durationBeats),
        });
      });

      if (isPhraseEnd && hasFollowingPhrase) {
        const restBeat = barStart + phraseEndBeat;
        const lastBeforeRest = events
          .filter(event => event.track === 'melody' && event.beatStart < restBeat)
          .sort((left, right) => right.beatStart - left.beatStart)[0];
        if (lastBeforeRest) {
          const remaining = restBeat - lastBeforeRest.beatStart;
          lastBeforeRest.durationBeats = Math.max(0.25, remaining);
          lastBeforeRest.duration = durationName(lastBeforeRest.durationBeats);
        }
        events.push({
          track: 'melody',
          pitch: safeScale[0],
          string: 2,
          fret: null,
          isRest: true,
          beatStart: restBeat,
          durationBeats: pauseBeats,
          velocity: 0,
          articulation: 'none',
          accent: false,
          duration: durationName(pauseBeats),
        });
        // Фраза закончилась — рука может переехать на новую позицию.
        previousPosition = null;
      }
    }
  }

  // Связываем фразу: живой музыкант не поднимает палец заранее, нота
  // держится до начала следующей. Небольшие паузы закрываем — так фраза
  // звучит связной, а не «расставленной долбёжкой», и появляется легато.
  // Паузы длиннее 0.3 доли остаются: это «вдох» перед следующей мыслью.
  const LEGATO_GAP = 0.3;
  let held: GeneratedMelodyEvent | undefined;
  events.forEach(event => {
    if (event.isRest) {
      held = undefined;
      return;
    }
    if (!held) {
      held = event;
      return;
    }
    const gap = event.beatStart - (held.beatStart + held.durationBeats);
    if (gap > 0 && gap <= LEGATO_GAP) {
      held.durationBeats += gap;
      held.duration = durationName(held.durationBeats);
    }
    held = event;
  });

  // 🎸 Фингеринг-солвер: пересчитывает аппликатуру так, чтобы мелодию
  // было физически удобно играть (без невозможных растяжек и скачков).
  // Высота нот при этом не меняется — солвер меняет только струну и лад.
  // Солвер работает до назначения техник, чтобы bends/slides получили
  // корректные MIDI-значения уже по итоговой аппликатуре.
  const fingeredEvents = ENABLE_FINGERING_SOLVER
    ? applyFingeringToNotes(events, MELODY_FINGERING_OPTIONS, detectLegatoFromPositions).notes
    : events;

  return applyMelodyTechniques(fingeredEvents, arrangement, style, {
    ...DEFAULT_TECHNIQUE_CONFIG,
    ...techniqueConfig,
    techniqueProbabilities: {
      ...DEFAULT_TECHNIQUE_CONFIG.techniqueProbabilities,
      ...techniqueConfig.techniqueProbabilities,
    },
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
  return ['Rock', 'Hard Rock', 'Metal', 'Thrash Metal', 'Groove Metal', 'Blues', 'Blues Rock', 'Funk', 'Classical'];
}
