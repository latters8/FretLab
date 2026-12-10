// src/components/fretboard/PhraseFretboard.tsx
//
// Фраза на грифе: показывает, где по шейке играются ноты фразы.
//
// Нумерация струн в движке и здесь одинаковая: индекс 0 — самая нижняя
// струна (6-я, E), индекс 5 — верхняя (1-я, e).  На грифе струны идут
// сверху вниз, как на настоящей гитаре.

import { useMemo } from 'react';
import type React from 'react';
import type { MelodyNote } from '../../engines/PhraseEchoEngine';
import { vibrationAmplitude } from './stringVibration';
import './stringVibration.css';
import './PhraseFretboard.css';

/** Сила удара фразы — та же, что у фразы в аудиослое. */
const PHRASE_VELOCITY = 0.75;

export const PHRASE_MAX_FRET = 24;

/** Подписи струн сверху вниз: 1-я (e) → 6-я (E). */
export const PHRASE_STRING_LABELS = ['E', 'B', 'G', 'D', 'A', 'E'];

/**
 * Толщина струн сверху вниз, px: 1-я (e) → 6-я (E).
 * Те же значения, что у большого грифа в импровизации: толстые нижние
 * струны и тонкая верхняя — по ним шейка и читается как шейка.
 */
export const PHRASE_STRING_GAUGES = [1.2, 1.8, 2.4, 3.2, 4.2, 5.4];

export interface PhraseDot {
  /** Сколько раз нота встречается в этой позиции. */
  count: number;
  /** Название звука без октавы: A, C#, D… */
  pitchClass: string;
  /** Индексы нот фразы в этой позиции. */
  indexes: number[];
}

/**
 * Собрать точки грифа по фразе.
 *
 * Несколько нот в одной позиции (например, повтор) схлопываются в одну
 * точку — иначе гриф превращается в кашу из одинаковых шариков.
 */
export function buildPhraseDots(notes: MelodyNote[]): Map<string, PhraseDot> {
  const dots = new Map<string, PhraseDot>();
  notes.forEach((note, index) => {
    if (note.isRest || note.string < 0) return;
    const key = phrasePositionKey(note.string, note.fret);
    const existing = dots.get(key);
    if (existing) {
      existing.count += 1;
      existing.indexes.push(index);
    } else {
      dots.set(key, { count: 1, pitchClass: note.pitchClass, indexes: [index] });
    }
  });
  return dots;
}

/** Ключ позиции на грифе: струна + лад. */
export function phrasePositionKey(stringIndex: number, fret: number): string {
  return `${stringIndex}:${fret}`;
}

/** Строка грифа (сверху вниз) для струны движка: индекс 5 → верхняя строка. */
export function phraseStringRow(stringIndex: number): number {
  return PHRASE_STRING_LABELS.length - 1 - stringIndex;
}

interface PhraseFretboardProps {
  /** Фраза целиком, включая паузы. */
  notes: MelodyNote[];
  /** Индекс играющей сейчас ноты — её позиция подсвечивается. */
  activeIndex?: number;
}

/**
 * Компактный гриф с нотами фразы.
 *
 * Показывает, где фраза лежит на шейке: точка на пересечении струны и лада,
 * подпись — название звука.  Повторы в одной позиции отмечаются счётчиком.
 */
const PhraseFretboard: React.FC<PhraseFretboardProps> = ({ notes, activeIndex = -1 }) => {
  const dots = useMemo(() => buildPhraseDots(notes), [notes]);

  const activeKey = useMemo(() => {
    const note = activeIndex >= 0 ? notes[activeIndex] : undefined;
    if (!note || note.isRest || note.string < 0) return null;
    return phrasePositionKey(note.string, note.fret);
  }, [activeIndex, notes]);

  /** Строка, на которой сейчас играет нота: её проволока дрожит. */
  const activeRow = useMemo(() => {
    const note = activeIndex >= 0 ? notes[activeIndex] : undefined;
    if (!note || note.isRest || note.string < 0) return -1;
    return phraseStringRow(note.string);
  }, [activeIndex, notes]);

  const frets = useMemo(
    () => Array.from({ length: PHRASE_MAX_FRET + 1 }, (_, index) => index),
    [],
  );

  const noteCount = useMemo(() => notes.filter(note => !note.isRest).length, [notes]);

  if (noteCount === 0) return null;

  return (
    <div className="phrase-fretboard" aria-label="Фраза на грифе">
      <div className="phrase-fretboard__ruler" aria-hidden="true">
        <span className="phrase-fretboard__string" />
        <div className="phrase-fretboard__lane">
          {frets.map(fret => (
            <span key={fret} className="phrase-fretboard__fret">{fret}</span>
          ))}
        </div>
      </div>

      {PHRASE_STRING_LABELS.map((label, row) => {
        const stringIndex = PHRASE_STRING_LABELS.length - 1 - row;
        return (
          <div className="phrase-fretboard__row" key={label}>
            <span className="phrase-fretboard__string" aria-hidden="true">{label}</span>
            <div className="phrase-fretboard__lane">
              {/* Струна — сплошная металлическая полоса через всю шейку,
                  толщина как у настоящей струны: снизу толще, сверху тоньше.
                  Проволока играющей струны дрожит, пока играет нота. */}
              <span
                className={[
                  'phrase-fretboard__wire',
                  activeRow === row ? 'phrase-fretboard__wire--vibrating' : '',
                ].filter(Boolean).join(' ')}
                style={{
                  height: `${PHRASE_STRING_GAUGES[row]}px`,
                  // Толстая струна дрожит сильнее тонкой.
                  '--vibration-amplitude': `${(
                    vibrationAmplitude(PHRASE_VELOCITY) *
                    (PHRASE_STRING_GAUGES[row] / PHRASE_STRING_GAUGES[PHRASE_STRING_GAUGES.length - 1])
                  ).toFixed(2)}px`,
                } as React.CSSProperties}
                aria-hidden="true"
              />
              {frets.map(fret => {
                const dot = dots.get(phrasePositionKey(stringIndex, fret));
                const isActive = dot !== undefined && activeKey === phrasePositionKey(stringIndex, fret);
                return (
                  <span
                    key={fret}
                    className={[
                      'phrase-fretboard__fret',
                      isActive ? 'phrase-fretboard__fret--active' : '',
                    ].filter(Boolean).join(' ')}
                    title={dot ? `${dot.pitchClass} · лад ${fret}` : undefined}
                  >
                    {dot ? (
                      <span className="phrase-fretboard__dot">
                        {dot.pitchClass}
                        {dot.count > 1 ? <em>{dot.count}</em> : null}
                      </span>
                    ) : null}
                  </span>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default PhraseFretboard;
