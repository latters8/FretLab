// src/components/tools/LegendaryPractice.tsx

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import { useRecordingAnalyzer } from '../../hooks/useRecordingAnalyzer';
import { analyzeFragment, rootName } from '../../music/legendary/analysis';
import type { LegendaryNote } from '../../music/legendary/types';
import {
  comparePerformance,
  midiFromNoteName,
  noteNameFromMidi,
  type PlayedNote,
  type PracticeResult,
  type ReferenceNote,
} from '../../music/exercises/compare';
import { Button } from '../ui/Button';
import { TECHNIQUE_LABELS } from './legendaryLabels';

interface LegendaryPracticeProps {
  /** Ноты текущего фрагмента. */
  notes: LegendaryNote[];
  /** Начало фрагмента в долях от начала соло. */
  fragmentStart: number;
  /** Темп соло, BPM. */
  tempo: number;
  /** Множитель темпа из панели управления. */
  tempoScale: number;
  /** Долей в такте. */
  beatsPerBar: number;
  /** Русский интерфейс. */
  isRu: boolean;
  /** Идёт ли сейчас воспроизведение эталона. */
  isPlaying: boolean;
  /** Запустить воспроизведение эталона. */
  onPlayReference: () => void;
}

type PracticePhase = 'idle' | 'recording' | 'scoring' | 'done';

/** Допуск после конца фрагмента: запись может начаться чуть раньше. */
const TAIL_SECONDS = 0.35;

const LegendaryPractice: React.FC<LegendaryPracticeProps> = ({
  notes,
  fragmentStart,
  tempo,
  tempoScale,
  beatsPerBar,
  isRu,
  isPlaying,
  onPlayReference,
}) => {
  const { startRecording, stopRecording, noteEvents } = useRecordingAnalyzer();
  const [phase, setPhase] = useState<PracticePhase>('idle');
  const [result, setResult] = useState<PracticeResult | null>(null);
  const wasPlayingRef = useRef(false);

  const analysis = useMemo(
    () => analyzeFragment(notes, { beatsPerBar }),
    [notes, beatsPerBar],
  );

  /** Эталон: фраза в секундах от начала фрагмента. */
  const reference = useMemo<ReferenceNote[]>(() => {
    const bpm = Math.max(30, tempo * tempoScale);
    const beatToSec = 60 / bpm;
    return notes.map((note) => ({
      time: (note.start - fragmentStart) * beatToSec,
      duration: Math.max(0.05, note.duration * beatToSec),
      pitch: note.pitch,
    }));
  }, [notes, fragmentStart, tempo, tempoScale]);

  const referenceLength = reference.length > 0
    ? reference[reference.length - 1].time + reference[reference.length - 1].duration
    : 0;

  // --- запись -------------------------------------------------------------
  const startPractice = useCallback(async () => {
    setResult(null);
    setPhase('recording');
    const started = await startRecording();
    // Микрофон не дали — эталон не запускаем, ждём следующей попытки.
    if (!started) {
      setPhase('idle');
      return;
    }
    onPlayReference();
  }, [startRecording, onPlayReference]);

  const finishPractice = useCallback(() => {
    if (phase !== 'recording') return;
    stopRecording();
    setPhase('scoring');
  }, [phase, stopRecording]);

  // Эталон доиграл — запись заканчивается сама.
  useEffect(() => {
    if (isPlaying) {
      wasPlayingRef.current = true;
      return;
    }
    if (wasPlayingRef.current) {
      wasPlayingRef.current = false;
      if (phase === 'recording') {
        stopRecording();
        setPhase('scoring');
      }
    }
  }, [isPlaying, phase, stopRecording]);

  // Оценка: сравниваем распознанные ноты с эталоном.
  useEffect(() => {
    if (phase !== 'scoring') return;
    const played: PlayedNote[] = noteEvents
      .filter((event) => event.startTime / 1000 <= referenceLength + TAIL_SECONDS)
      .map((event) => ({
        time: event.startTime / 1000,
        duration: event.duration / 1000,
        pitch: midiFromNoteName(event.note, event.octave),
      }));
    setResult(comparePerformance(reference, played));
    setPhase('done');
  }, [phase, noteEvents, reference, referenceLength]);

  // --- разбор -------------------------------------------------------------
  const positionValue = useMemo(() => {
    if (analysis.fretLow === null || analysis.fretHigh === null) return '—';
    const frets =
      analysis.fretLow === analysis.fretHigh
        ? `${analysis.fretLow}`
        : `${analysis.fretLow}–${analysis.fretHigh}`;
    const strings = analysis.strings.length > 0 ? analysis.strings.join(', ') : '';
    return isRu ? `лады ${frets}${strings ? ` · струны ${strings}` : ''}` : `frets ${frets}${strings ? ` · strings ${strings}` : ''}`;
  }, [analysis, isRu]);

  const scaleValue = analysis.scales[0];
  const scaleHint = scaleValue
    ? `${Math.round(scaleValue.coverage * 100)} %`
    : undefined;

  const rhythmValue = analysis.rhythms[0]
    ? `${analysis.rhythms[0].label} — ${analysis.rhythms[0].count} ${isRu ? 'из' : 'of'} ${analysis.noteCount}`
    : '—';

  const figureValue = analysis.figure
    ? `${analysis.figure.name} — ${analysis.figure.occurrences} ${isRu ? 'раз' : '×'}`
    : isRu
      ? 'свой ход, не из базы'
      : 'original, not from the library';

  const figureHint = analysis.figure
    ? `${Math.round(analysis.figure.similarity * 100)} %`
    : undefined;

  const fingeringValue = analysis.topPositions
    .slice(0, 3)
    .map((item) => `${item.fret}:${item.string} ×${item.count}`)
    .join(' · ');

  const scorePercent = result ? Math.round(result.accuracy * 100) : 0;

  return (
    <div className="legendary__practice">
      <section className="legendary__panel">
        <h4 className="legendary__panel-title">
          {isRu ? 'Разбор фрагмента' : 'Fragment breakdown'}
        </h4>
        <dl className="legendary__analysis">
          <div className="legendary__fact">
            <dt>{isRu ? 'Позиция' : 'Position'}</dt>
            <dd>{positionValue}</dd>
          </div>
          <div className="legendary__fact">
            <dt>{isRu ? 'Гамма' : 'Scale'}</dt>
            <dd>
              {scaleValue
                ? `${scaleValue.name} (${rootName(scaleValue.root)})`
                : isRu
                  ? 'не определяется'
                  : 'not detected'}
            </dd>
            {scaleHint ? <span className="legendary__fact-hint">{scaleHint}</span> : null}
          </div>
          <div className="legendary__fact">
            <dt>{isRu ? 'Приёмы' : 'Techniques'}</dt>
            <dd className="legendary__fact-techniques">
              {analysis.techniques.length > 0
                ? analysis.techniques.map((technique) => (
                    <span className="legendary__technique" key={technique}>
                      {isRu ? TECHNIQUE_LABELS[technique].ru : TECHNIQUE_LABELS[technique].en}
                    </span>
                  ))
                : '—'}
            </dd>
          </div>
          <div className="legendary__fact">
            <dt>{isRu ? 'Ритм' : 'Rhythm'}</dt>
            <dd>{rhythmValue}</dd>
          </div>
          <div className="legendary__fact">
            <dt>{isRu ? 'Ход' : 'Figure'}</dt>
            <dd>{figureValue}</dd>
            {figureHint ? <span className="legendary__fact-hint">{figureHint}</span> : null}
          </div>
          <div className="legendary__fact">
            <dt>{isRu ? 'Аппликатура' : 'Fingering'}</dt>
            <dd>{fingeringValue || '—'}</dd>
          </div>
        </dl>
      </section>

      <section className="legendary__panel">
        <h4 className="legendary__panel-title">
          {isRu ? 'Практика: сыграй вместе с мастером' : 'Practice: play along with the master'}
        </h4>
        <p className="legendary__practice-hint">
          {isRu
            ? 'Включится запись с микрофона и зазвучит это соло. Играйте вместе с ним — в конце приложение сравнит вашу запись с оригиналом: какие ноты совпали, где вы опоздали и где ошиблись в высоте.'
            : 'The microphone starts recording and the solo starts playing. Play along — at the end your take is compared with the original: which notes matched, where you were late and where the pitch went wrong.'}
        </p>

        <div className="legendary__practice-actions">
          {phase === 'recording' ? (
            <Button variant="danger" size="md" onClick={finishPractice}>
              {isRu ? '⏹ Стоп' : '⏹ Stop'}
            </Button>
          ) : (
            <Button variant="primary" size="md" onClick={() => void startPractice()} disabled={notes.length === 0}>
              {isRu ? '🎙 Записать себя' : '🎙 Record yourself'}
            </Button>
          )}
          {phase === 'recording' ? (
            <span className="legendary__practice-live">
              {isRu ? 'Играйте вместе с соло…' : 'Play along with the solo…'}
            </span>
          ) : null}
        </div>

        {result ? (
          <div className="legendary__result">
            <div className="legendary__score">
              <strong>{scorePercent} %</strong>
              <span>
                {isRu
                  ? `${result.matched} из ${result.referenceCount} нот`
                  : `${result.matched} of ${result.referenceCount} notes`}
              </span>
            </div>
            <ul className="legendary__result-facts">
              <li>
                {isRu ? 'Ошибка по времени' : 'Timing error'}:{' '}
                {result.timingErrorMs === null
                  ? '—'
                  : `±${Math.round(result.timingErrorMs)} ${isRu ? 'мс' : 'ms'}`}
              </li>
              <li>
                {isRu ? 'Сдвиг записи' : 'Take offset'}: {result.offsetMs} {isRu ? 'мс' : 'ms'}
              </li>
              <li>
                {isRu ? 'Лишних нот' : 'Extra notes'}: {result.extras}
              </li>
            </ul>
            {result.octaveHint !== 0 ? (
              <p className="legendary__result-warning">
                {isRu
                  ? `Похоже, вы играете на ${result.octaveHint > 0 ? 'октаву выше' : 'октаву ниже'} оригинала.`
                  : `You seem to play ${result.octaveHint > 0 ? 'an octave higher' : 'an octave lower'} than the original.`}
              </p>
            ) : null}
            {result.divergences.length > 0 ? (
              <>
                <h5 className="legendary__result-title">
                  {isRu ? 'Расхождения' : 'Divergences'}
                </h5>
                <ul className="legendary__divergences">
                  {result.divergences.slice(0, 12).map((item, index) => (
                    <li key={`${item.time}-${index}`}>
                      <span className="legendary__divergence-time">{item.time.toFixed(2)} s</span>
                      <span className="legendary__divergence-expected">
                        {noteNameFromMidi(item.expectedPitch)}
                      </span>
                      <span className="legendary__divergence-played">
                        {item.playedPitch === null
                          ? isRu
                            ? 'не сыграно'
                            : 'missed'
                          : noteNameFromMidi(item.playedPitch)}
                      </span>
                    </li>
                  ))}
                  {result.divergences.length > 12 ? (
                    <li className="legendary__divergence-more">
                      {isRu
                        ? `и ещё ${result.divergences.length - 12}`
                        : `and ${result.divergences.length - 12} more`}
                    </li>
                  ) : null}
                </ul>
              </>
            ) : (
              <p className="legendary__result-ok">
                {isRu
                  ? 'Все ноты на месте — попробуйте ускорить темп.'
                  : 'Every note is there — try a faster tempo.'}
              </p>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
};

export default LegendaryPractice;
