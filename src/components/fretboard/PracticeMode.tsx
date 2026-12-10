import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import * as Tone from 'tone';
import { useEarTrainingAudio } from '../../hooks/useEarTrainingAudio';
import { audioManager } from '../../services/AudioManager';
import { generateEchoPhrase, type MelodyNote } from '../../engines/PhraseEchoEngine';
import {
  legendGuitarists,
  legendLickToMelodyNotes,
  lickBeats,
  loadLegendLicks,
  pickLegendLick,
  transpositionForChord,
} from '../../music/legendary/lickMaterial.ts';
import type { LegendLick } from '../../music/legendary/library.ts';
import { getChordScaleRecommendations } from '../../data/chordScaleMap';
import { CHORD_TYPES } from '../../data/chordTypes';
import { getScaleById } from '../../data/scales';
import { parseChord } from '../../engines/TargetNoteEngine';
import { Button } from '../ui/Button';
import PhraseFretboard from './PhraseFretboard';
import { startPhrasePlayback, type PhrasePlayback } from './phrasePlayback';
import {
  PRACTICE_TEMPO_RANGE,
  normalizeNumberInput,
  numberInputInRange,
} from '../../utils/numberInput';
import { isFretLabEasterEggSequence, notifyChordSelected, showSoloEasterEgg } from '../../utils/easterEggs';
import './PracticeMode.css';

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const CHORD_INTERVAL_LABELS = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
const PRESETS = [
  { id: 'ii-v-i', en: 'Jazz · ii–V–I / iiø–V–i', ru: 'Джаз · ii–V–I / iiø–V–i', steps: [[2, 'm7'], [7, '7'], [0, 'maj7'], [0, 'maj7']] },
  { id: 'blues', en: 'Blues · I–IV–V', ru: 'Блюз · I–IV–V', steps: [[0, '7'], [5, '7'], [0, '7'], [7, '7']] },
  { id: 'rock', en: 'Rock · i–VI–III–VII', ru: 'Рок · i–VI–III–VII', steps: [[0, 'm'], [8, ''], [3, ''], [10, '']] },
  { id: 'metal', en: 'Metal · i–iv–v', ru: 'Метал · i–iv–v', steps: [[0, 'm'], [5, 'm'], [7, 'm'], [3, '']] },
  { id: 'funk', en: 'Funk · i7 groove', ru: 'Фанк · грув на i7', steps: [[0, 'm7'], [0, 'm7'], [5, '7'], [0, 'm7']] },
  { id: 'neo-soul', en: 'Neo-soul · Imaj7–IVmaj7', ru: 'Нео-соул · Imaj7–IVmaj7', steps: [[0, 'maj7'], [5, 'maj7'], [3, 'm7'], [7, '7']] },
  { id: 'minor-rock', en: 'Minor rock · i–VII–VI–VII', ru: 'Минорный рок · i–VII–VI–VII', steps: [[0, 'm'], [10, ''], [8, ''], [10, '']] },
  { id: 'dorian', en: 'Dorian · i7–IV7', ru: 'Дорийский · i7–IV7', steps: [[0, 'm7'], [5, '7'], [0, 'm7'], [5, '7']] },
] as const;

const makeProgression = (key: string, presetId: string, scaleId: string): string[] => {
  const preset = PRESETS.find(item => item.id === presetId) ?? PRESETS[0];
  const root = NOTES.indexOf(key);
  const scale = getScaleById(scaleId);
  const isMinor = scale.intervals.includes(3) && !scale.intervals.includes(4);
  const steps = presetId === 'ii-v-i' && isMinor
    ? [[2, 'm7b5'], [7, '7'], [0, 'm7'], [0, 'm7']] as const
    : preset.steps;
  return steps.map(([offset, quality]) => `${NOTES[(root + offset) % 12]}${quality}`);
};

const getRoleLabel = (role: string, locale: string) => {
  const ru: Record<string, string> = {
    root: 'Тоника', chordTone: 'Аккордовый тон', tension: 'Напряжение',
    passing: 'Проходящая', outside: 'Вне гаммы',
  };
  const en: Record<string, string> = {
    root: 'Root', chordTone: 'Chord tone', tension: 'Tension',
    passing: 'Passing tone', outside: 'Outside scale',
  };
  return (locale === 'ru' ? ru : en)[role] ?? role;
};

interface PracticeModeProps {
  keyNote: string;
  scaleId: string;
  locale: string;
  onScaleChange: (scaleId: string, root?: string) => void;
  onChordChange: (chord: string) => void;
  targetPosition: number;
  showPassingNotes: boolean;
  onTargetPositionChange: (position: number) => void;
  onShowPassingNotesChange: (show: boolean) => void;
}

const PracticeMode: React.FC<PracticeModeProps> = ({
  keyNote, scaleId, locale, onScaleChange, onChordChange,
  targetPosition, showPassingNotes, onTargetPositionChange, onShowPassingNotesChange,
}) => {
  const isRu = locale === 'ru';
  const [presetId, setPresetId] = useState<string>('ii-v-i');
  const [progression, setProgression] = useState<string[]>(() => makeProgression(keyNote, 'ii-v-i', scaleId));
  const [activeBar, setActiveBar] = useState(0);
  const [isEditingProgression, setIsEditingProgression] = useState(false);
  const [isBackingPlaying, setIsBackingPlaying] = useState(false);
  const [backingError, setBackingError] = useState('');
  const [backingLevel, setBackingLevel] = useState(0.75);
  const [practiceBpm, setPracticeBpm] = useState(70);
  // Пока темп набирают, поле держит черновик строки. Клампить значение на лету
  // нельзя: React тут же переписывал бы поле, и цифры дописывались бы к уже
  // обрезанному числу — ввод «120» превращался в «220».
  const [tempoDraft, setTempoDraft] = useState('70');
  const [level, setLevel] = useState(1);
  const [phrase, setPhrase] = useState<MelodyNote[]>([]);
  const [phrasePlaying, setPhrasePlaying] = useState(false);
  const [materialSource, setMaterialSource] = useState<'generator' | 'legend'>('generator');
  const [legendLicks, setLegendLicks] = useState<LegendLick[]>([]);
  const [legendGuitarist, setLegendGuitarist] = useState('random');
  const [legendLickTitle, setLegendLickTitle] = useState('');
  const [transposeSemitones, setTransposeSemitones] = useState(0);
  const [followChord, setFollowChord] = useState(true);
  const [recordingAnswer, setRecordingAnswer] = useState(false);
  const [answerResult, setAnswerResult] = useState('');
  const [legendLoadError, setLegendLoadError] = useState('');
  const [isLegendLoading, setIsLegendLoading] = useState(false);
  const [legendRetry, setLegendRetry] = useState(0);
  const [activeNoteIndex, setActiveNoteIndex] = useState(-1);
  /** Текущая играющая фраза: её можно прервать. */
  const playbackRef = useRef<PhrasePlayback | null>(null);
  const answerRecordingRef = useRef(false);
  const wasRecordingRef = useRef(false);
  const legendAutoRetryRef = useRef(false);
  const legendRetryTimerRef = useRef<number | null>(null);
  const { isRecording, error: microphoneError, detectedNotes, startRecording, stopRecording } = useEarTrainingAudio();

  const activeChord = progression[activeBar] ?? progression[0];
  // Разбор аккорда должен быть стабильным: от него зависит колбэк выбора
  // фразы, а новый объект на каждом рендере запускал бы бесконечный цикл.
  const parsedChord = useMemo(() => parseChord(activeChord), [activeChord]);
  const chordQuality = parsedChord?.quality ?? '';
  const chordNoteNames = parsedChord
    ? parsedChord.intervals.map(interval => NOTES[(parsedChord.root + interval) % 12])
    : [];
  const recommendations = useMemo(() => getChordScaleRecommendations(chordQuality), [chordQuality]);

  // Длинная фраза не должна превращать подпись в простыню: показываем начало
  // и считаем, сколько нот осталось.
  const phrasePreview = useMemo(() => phrase.slice(0, 16), [phrase]);
  const phraseRestCount = phrase.length - phrasePreview.length;

  useEffect(() => {
    onChordChange(activeChord);
  }, [activeChord, onChordChange]);

  useEffect(() => {
    if (presetId !== 'custom') {
      const next = makeProgression(keyNote, presetId, scaleId);
      setProgression(next);
      setActiveBar(0);
    }
  }, [keyNote, presetId, scaleId]);

  useEffect(() => {
    if (isBackingPlaying) {
      audioManager.stopBackingTrack();
      audioManager.playBackingTrack(progression, practiceBpm, {
        loop: true,
        backingLevel,
        onBarChange: setActiveBar,
      }).catch(error => {
        setBackingError(error instanceof Error ? error.message : String(error));
        setIsBackingPlaying(false);
      });
    } else {
      audioManager.stopBackingTrack();
    }
    return () => audioManager.stopBackingTrack();
  }, [backingLevel, isBackingPlaying, progression, practiceBpm]);

  useEffect(() => {
    if (materialSource !== 'generator') return undefined;
    const seed = `${Date.now()}-${activeChord}-${scaleId}-${level}`;
    setPhrase(generateEchoPhrase(activeChord, scaleId, level, seed, targetPosition));
    setAnswerResult('');
    return undefined;
  }, [activeChord, scaleId, level, targetPosition, materialSource]);

  // Легендарные фразы грузятся отдельной веткой: файл большой, и его не нужно
  // перечитывать при смене аккорда.  Первая неудача — одна автоматическая
  // повторная попытка, плюс кнопка «Повторить» на месте: раньше ошибка просто
  // висела до переключения материала.
  useEffect(() => {
    legendAutoRetryRef.current = false;
  }, [materialSource]);

  useEffect(() => {
    if (materialSource !== 'legend') return undefined;
    let cancelled = false;
    setIsLegendLoading(true);
    setLegendLoadError('');
    loadLegendLicks({ bars: 4, minNotes: 3, maxPerSolo: 8 })
      .then(licks => {
        if (cancelled) return;
        setLegendLicks(licks);
        setLegendLoadError('');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const reason = error instanceof Error ? error.message : String(error);
        setLegendLoadError(isRu
          ? `Не удалось загрузить фразы (${reason})`
          : `Failed to load the phrases (${reason})`);
        if (!legendAutoRetryRef.current) {
          legendAutoRetryRef.current = true;
          legendRetryTimerRef.current = window.setTimeout(
            () => setLegendRetry(value => value + 1),
            1500,
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLegendLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [materialSource, isRu, legendRetry]);

  useEffect(() => () => {
    if (legendRetryTimerRef.current !== null) window.clearTimeout(legendRetryTimerRef.current);
  }, []);

  // Прервать фразу: снять ноты, которые уже звучат или запланированы,
  // погасить подсветку на грифе и вернуть кнопку в состояние «Слушать».
  const stopPhrasePlayback = useCallback(() => {
    playbackRef.current?.stop();
    playbackRef.current = null;
    setPhrasePlaying(false);
    setActiveNoteIndex(-1);
  }, []);

  // Фразы Legend Licks живут своей жизнью: их ритм не меняется при смене
  // аккорда, а транспозиция подстраивается под гармонию.
  const pickLegendPhrase = useCallback(() => {
    stopPhrasePlayback();
    if (legendLicks.length === 0) return;
    const lick = pickLegendLick(legendLicks, legendGuitarist);
    if (!lick) return;
    const root = parsedChord?.root ?? 0;
    const shift = (followChord ? transpositionForChord(lick.notes, root) : 0) + transposeSemitones;
    setPhrase(legendLickToMelodyNotes(lick.notes, lickBeats(lick), shift));
    setLegendLickTitle(lick.title);
    setAnswerResult('');
  }, [legendLicks, legendGuitarist, followChord, transposeSemitones, parsedChord, stopPhrasePlayback]);

  useEffect(() => {
    if (materialSource === 'legend' && legendLicks.length > 0) {
      pickLegendPhrase();
    }
  }, [materialSource, legendLicks, pickLegendPhrase]);

  useEffect(() => {
    if (isRecording) wasRecordingRef.current = true;
    if (answerRecordingRef.current && microphoneError) {
      answerRecordingRef.current = false;
      wasRecordingRef.current = false;
      setRecordingAnswer(false);
      setAnswerResult(microphoneError);
      return;
    }
    if (answerRecordingRef.current && wasRecordingRef.current && !isRecording) {
      wasRecordingRef.current = false;
      answerRecordingRef.current = false;
      setRecordingAnswer(false);
      const expected = phrase.filter(note => !note.isRest);
      if (detectedNotes.length === 0) {
        setAnswerResult(isRu ? 'Ноты не распознаны. Попробуйте сыграть чуть громче и повторить запись.' : 'No notes detected. Try playing louder and record again.');
        return;
      }

      let matched = 0;
      let expectedIndex = 0;
      for (const detected of detectedNotes) {
        while (expectedIndex < expected.length && detected.note !== expected[expectedIndex].pitchClass) {
          expectedIndex++;
        }
        if (expectedIndex < expected.length) {
          matched++;
          expectedIndex++;
        }
      }
      const noteScore = Math.round((matched / Math.max(1, expected.length)) * 100);
      let phraseBeat = 0;
      const expectedBeatStarts = phrase.flatMap(note => {
        const beatStart = phraseBeat;
        phraseBeat += note.durationBeats;
        return note.isRest ? [] : [beatStart];
      });
      const expectedIntervals = expectedBeatStarts.slice(1).map((beatStart, index) =>
        (beatStart - expectedBeatStarts[index]) * 60 / practiceBpm,
      );
      const actualIntervals = detectedNotes.slice(1).map((note, index) =>
        (note.startTime - detectedNotes[index].startTime) / 1000);
      const rhythmMatches = Math.min(expectedIntervals.length, actualIntervals.length);
      const rhythmScore = rhythmMatches === 0 ? 0 : Math.round(
        actualIntervals.slice(0, rhythmMatches).reduce((sum, interval, index) =>
          sum + (Math.abs(interval - expectedIntervals[index]) <= 0.3 ? 1 : 0), 0) / rhythmMatches * 100,
      );
      setAnswerResult(isRu
        ? `Ноты: ${noteScore}% · Ритм: ${rhythmScore}% (${matched}/${expected.length} нот)`
        : `Notes: ${noteScore}% · Rhythm: ${rhythmScore}% (${matched}/${expected.length} notes)`);
    }
  }, [detectedNotes, isRecording, isRu, microphoneError, phrase, practiceBpm]);

  useEffect(() => () => {
    playbackRef.current?.stop();
    playbackRef.current = null;
    audioManager.stopBackingTrack();
    if (answerRecordingRef.current) stopRecording();
  }, [stopRecording]);

  const regeneratePhrase = useCallback(() => {
    stopPhrasePlayback();
    if (materialSource === 'legend') {
      pickLegendPhrase();
      return;
    }
    setPhrase(generateEchoPhrase(activeChord, scaleId, level, `${Date.now()}-${Math.random()}`, targetPosition));
    setAnswerResult('');
  }, [activeChord, level, scaleId, targetPosition, materialSource, pickLegendPhrase, stopPhrasePlayback]);

  const handlePlayPhrase = async () => {
    // Прежняя фраза должна умолкнуть, даже если её не остановили вручную.
    stopPhrasePlayback();
    try {
      await audioManager.init();
      playbackRef.current = startPhrasePlayback(phrase, practiceBpm, {
        now: () => Tone.now(),
        playNote: (pitch, duration, time) => audioManager.playPhraseNote(pitch, duration, time, 0.75),
        highlightNote: index => setActiveNoteIndex(index),
        releaseNotes: pitches => audioManager.stopPhraseNotes(pitches),
        onFinish: () => setPhrasePlaying(false),
        schedule: (callback, delayMs) => window.setTimeout(callback, delayMs),
        cancel: handle => window.clearTimeout(handle),
      });
      setPhrasePlaying(true);
    } catch (error) {
      setAnswerResult(error instanceof Error ? error.message : String(error));
      setPhrasePlaying(false);
      setActiveNoteIndex(-1);
    }
  };

  const handleRecordAnswer = async () => {
    setAnswerResult('');
    if (isRecording) {
      stopRecording();
      return;
    }
    // Эталонная фраза не должна попасть в запись ответа.
    stopPhrasePlayback();
    answerRecordingRef.current = true;
    wasRecordingRef.current = false;
    setRecordingAnswer(true);
    await startRecording();
  };

  const updateCustomChord = (index: number, chord: string) => {
    setPresetId('custom');
    setProgression(current => current.map((item, itemIndex) => itemIndex === index ? chord : item));
    notifyChordSelected(chord);
  };

  const toggleBackingTrack = () => {
    const shouldStart = !isBackingPlaying;
    setBackingError('');
    if (shouldStart && isFretLabEasterEggSequence(progression)) showSoloEasterEgg();
    setIsBackingPlaying(shouldStart);
  };

  const currentScale = getScaleById(scaleId);

  // Привести введённый темп к допустимому виду: пустое поле возвращает
  // прежнее значение, число за пределами диапазона обрезается.
  const normalizeTempo = useCallback((raw: string) => {
    const next = normalizeNumberInput(raw, practiceBpm, PRACTICE_TEMPO_RANGE);
    setPracticeBpm(next);
    setTempoDraft(String(next));
  }, [practiceBpm]);

  const panelStyle: React.CSSProperties = {
    padding: '16px',
    borderRadius: '12px',
    border: '1px solid var(--border-color)',
    background: 'var(--bg-primary)',
    marginTop: '14px',
  };
  return (
    <section className="practice-mode" style={panelStyle} aria-label={isRu ? 'Режим тренировки импровизации' : 'Improvisation practice'}>
      <div className="practice-mode__header">
        <div>
          <h3 style={{ margin: 0, fontSize: 18 }}>{isRu ? 'Практика импровизации' : 'Improvisation practice'}</h3>
          <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {isRu
              ? 'Сначала выберите прогрессию и нажмите «Играть». На грифе смотрите только на синий корень и зелёные ноты аккорда.'
              : 'Choose a progression and press Play. On the fretboard, focus on the blue root and green chord tones.'}
          </p>
        </div>
        <label className="practice-mode__compact-field">
          <span>{isRu ? 'Уровень' : 'Level'}</span>
          <select className="fl-select" value={level} onChange={event => setLevel(Number(event.target.value))} aria-label={isRu ? 'Уровень сложности' : 'Difficulty level'}>
            {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="practice-mode__compact-field">
          <span>{isRu ? 'Темп' : 'Tempo'}</span>
          <input
            className="fl-input practice-mode__tempo"
            type="number"
            min="40"
            max="220"
            value={tempoDraft}
            onChange={event => {
              const raw = event.target.value;
              setTempoDraft(raw);
              // Допустимое значение применяем сразу, но черновик не трогаем:
              // пользователь должен допечатать число сам.
              const parsed = numberInputInRange(raw, PRACTICE_TEMPO_RANGE);
              if (parsed !== null) setPracticeBpm(parsed);
            }}
            onBlur={event => normalizeTempo(event.target.value)}
            onKeyDown={event => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              normalizeTempo((event.target as HTMLInputElement).value);
            }}
            aria-label={isRu ? 'Темп практики в ударах в минуту' : 'Practice tempo in beats per minute'}
          />
          <span>BPM</span>
        </label>
      </div>

      <div className="practice-mode__setup">
        <label className="practice-mode__field practice-mode__field--progression">
          <span className="practice-mode__field-label">{isRu ? '1. Выберите аккорды' : '1. Choose a progression'}</span>
          <select className="fl-select" value={presetId} onChange={event => setPresetId(event.target.value)}>
            {PRESETS.map(preset => <option key={preset.id} value={preset.id}>{isRu ? preset.ru : preset.en}</option>)}
            {presetId === 'custom' && <option value="custom">{isRu ? 'Своя прогрессия' : 'Custom progression'}</option>}
          </select>
        </label>
        <label className="practice-mode__field practice-mode__field--volume">
          <span className="practice-mode__field-label">
            {isRu ? `Громкость ${Math.round(backingLevel * 100)}%` : `Volume ${Math.round(backingLevel * 100)}%`}
          </span>
          <input
            className="practice-mode__range"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={backingLevel}
            onChange={event => setBackingLevel(Number(event.target.value))}
            aria-label={isRu ? 'Громкость гитарной подложки' : 'Guitar backing volume'}
          />
        </label>
        <span className="practice-mode__backing-label">
          {isRu ? 'Гитара + бас' : 'Guitar + bass'}
        </span>
        <Button
          variant="secondary"
          size="md"
          active={isBackingPlaying}
          onClick={toggleBackingTrack}
          aria-pressed={isBackingPlaying}
        >
          {isBackingPlaying ? (isRu ? '■ Остановить' : '■ Stop') : (isRu ? '▶ Играть' : '▶ Play')}
        </Button>
      </div>
      <div className="practice-mode__bar-row">
        {progression.map((chord, index) => (
          <Button
            variant="secondary"
            size="md"
            key={`${index}-${chord}`}
            className="practice-mode__bar-button"
            onClick={() => {
              setActiveBar(index);
              notifyChordSelected(chord);
            }}
            active={activeBar === index}
            aria-pressed={activeBar === index}
          >
            {index + 1}. {chord}
          </Button>
        ))}
        <label className="practice-mode__position-field">
          <span>
            {isRu ? 'Позиция грифа' : 'Fretboard position'}
          </span>
          <select className="fl-select" value={targetPosition} onChange={event => onTargetPositionChange(Number(event.target.value))}>
            <option value="-1">
              {isRu ? 'Весь гриф · 0–24' : 'Full fretboard · 0–24'}
            </option>
            {[0, 5, 9, 12].map(position => (
              <option key={position} value={position}>
                {position === 0 ? (isRu ? 'Открытая · 0–4' : 'Open · 0–4') : `${position}–${position + 4}`}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="secondary"
          size="md"
          active={isEditingProgression}
          aria-expanded={isEditingProgression}
          onClick={() => setIsEditingProgression(value => !value)}
        >
          {isEditingProgression ? (isRu ? 'Скрыть редактор' : 'Hide editor') : (isRu ? 'Изменить аккорды' : 'Edit chords')}
        </Button>
      </div>
      {isEditingProgression && (
        <div className="practice-mode__editor">
          {progression.map((chord, index) => (
            <label key={`edit-${index}-${chord}`}>
              <span className="practice-mode__field-label">{isRu ? `Такт ${index + 1}` : `Bar ${index + 1}`}</span>
              <select
                className="fl-select"
                value={chord}
                onChange={event => updateCustomChord(index, event.target.value)}
                aria-label={isRu ? `Аккорд такта ${index + 1}` : `Chord for bar ${index + 1}`}
              >
                {Array.from(new Set([
                  chord,
                  ...NOTES.flatMap(note =>
                    CHORD_TYPES
                      .filter(type => type.canonical !== false)
                      .map(type => `${note}${type.suffix}`)
                  ),
                ])).map(option => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
      {backingError && <p role="alert" style={{ color: '#ff7777' }}>{backingError}</p>}

      <div className="practice-mode__chord-panel">
        <strong>{isRu ? '2. Текущий аккорд:' : '2. Current chord:'} {activeChord}</strong>
        <span style={{ marginLeft: 12, color: 'var(--text-secondary)' }}>
          {isRu ? `Такт ${activeBar + 1} из ${progression.length}` : `Bar ${activeBar + 1} of ${progression.length}`}
        </span>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 10 }} aria-label={isRu ? 'Ноты аккорда' : 'Chord notes'}>
          {parsedChord?.intervals.map((interval, index) => (
            <span key={`${interval}-${index}`} style={{ padding: '6px 9px', borderRadius: 7, background: index === 0 ? '#58a6ff' : '#5ed58b', color: '#101216', fontWeight: 800 }}>
              {chordNoteNames[index]} <small>{CHORD_INTERVAL_LABELS[interval]}</small>
            </span>
          ))}
        </div>
        <p style={{ margin: '10px 0 0', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          {isRu
            ? targetPosition === -1
              ? 'Сначала попадите в зелёные ноты аккорда. Показан весь гриф 0–24 лад; серые и внешние ноты скрыты.'
              : `Сначала попадите в зелёные ноты аккорда. На грифе показана одна позиция ${targetPosition}–${targetPosition + 4}; серые и внешние ноты скрыты.`
            : targetPosition === -1
              ? 'Start with the green chord tones. The full fretboard 0–24 is shown; passing and outside notes are hidden.'
              : `Start with the green chord tones. The fretboard shows one position (${targetPosition}–${targetPosition + 4}); passing and outside notes are hidden.`}
        </p>
        <label style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 9,
          marginTop: 8,
          padding: '8px 10px',
          border: '1px solid var(--accent)',
          borderRadius: 8,
          background: 'var(--bg-primary)',
          color: 'var(--text-primary)',
          fontWeight: 700,
          cursor: 'pointer',
        }}>
          <input
            type="checkbox"
            checked={showPassingNotes}
            onChange={event => onShowPassingNotesChange(event.target.checked)}
            style={{ width: 18, height: 18, margin: 0, accentColor: 'var(--accent)', cursor: 'pointer' }}
          />
          {isRu ? 'Показать проходящие ноты и напряжения' : 'Show passing notes and tensions'}
        </label>
        <div className="practice-mode__recommendations">
          {recommendations.map(recommendation => {
            const scale = getScaleById(recommendation.scaleId);
            return (
              <Button
                variant="secondary"
                size="md"
                key={scale.id}
                active={scaleId === scale.id}
                aria-pressed={scaleId === scale.id}
                onClick={() => onScaleChange(scale.id, NOTES[parseChord(activeChord)?.root ?? 0])}
                title={isRu ? recommendation.whyRu : recommendation.whyEn}
              >
                {scale.name}{scaleId === scale.id ? ' ✓' : ''}
              </Button>
            );
          })}
        </div>
        <p style={{ margin: '10px 0 0', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          {isRu ? recommendations.find(item => item.scaleId === scaleId)?.whyRu : recommendations.find(item => item.scaleId === scaleId)?.whyEn}
          {!recommendations.some(item => item.scaleId === scaleId) && (
            isRu ? ` ${currentScale.name}: ${currentScale.commonUse}.` : ` ${currentScale.name}: ${currentScale.commonUse}.`
          )}
        </p>
      </div>

      <div style={{ ...panelStyle, marginTop: 12 }}>
        <div className="practice-mode__phrase-header">
          <div>
            <h4 style={{ margin: 0 }}>
              {materialSource === 'legend'
                ? isRu ? 'Фраза легенды' : 'Legend phrase'
                : isRu ? 'Эхо-фраза' : 'Echo phrase'}
            </h4>
            <p style={{ margin: '5px 0 0', color: 'var(--text-secondary)' }}>
              {materialSource === 'legend'
                ? legendLickTitle
                  ? `${legendLickTitle} · ${isRu ? 'ритм оригинала' : 'original rhythm'}`
                  : isLegendLoading
                    ? isRu ? 'Загрузка фраз…' : 'Loading phrases…'
                    : legendLoadError
                      ? isRu ? 'Фразы не загрузились' : 'Phrases failed to load'
                      : isRu ? 'Фраза не выбрана' : 'No phrase picked'
                : isRu ? `Уровень ${level} · ${activeChord} · ${currentScale.name}` : `Level ${level} · ${activeChord} · ${currentScale.name}`}
            </p>
          </div>
          <div className="practice-mode__phrase-actions">
            <Button variant="secondary" size="md" onClick={regeneratePhrase}>
              {materialSource === 'legend'
                ? isRu ? '↻ Другая фраза' : '↻ Another phrase'
                : isRu ? '↻ Новая фраза' : '↻ New phrase'}
            </Button>
            <Button
              variant={phrasePlaying ? 'danger' : 'secondary'}
              size="md"
              onClick={phrasePlaying ? stopPhrasePlayback : handlePlayPhrase}
            >
              {phrasePlaying ? (isRu ? '■ Стоп' : '■ Stop') : (isRu ? '▶ Слушать' : '▶ Hear phrase')}
            </Button>
            <Button
              variant={isRecording ? 'danger' : 'secondary'}
              size="md"
              onClick={handleRecordAnswer}
            >
              {isRecording ? (isRu ? '■ Завершить запись' : '■ Finish recording') : (isRu ? '🎙 Записать ответ' : '🎙 Record answer')}
            </Button>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginTop: 12 }}>
          <div style={{ display: 'inline-flex', gap: 6 }}>
            <Button
              variant={materialSource === 'generator' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setMaterialSource('generator')}
            >
              {isRu ? 'Генератор' : 'Generator'}
            </Button>
            <Button
              variant={materialSource === 'legend' ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setMaterialSource('legend')}
            >
              Legend Licks
            </Button>
          </div>

          {materialSource === 'legend' ? (
            <>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <span style={{ color: 'var(--text-secondary)' }}>{isRu ? 'Гитарист' : 'Guitarist'}</span>
                <select
                  value={legendGuitarist}
                  onChange={(event) => setLegendGuitarist(event.target.value)}
                  style={{
                    height: 32,
                    borderRadius: 8,
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    padding: '0 8px',
                    fontSize: 13,
                  }}
                >
                  <option value="random">{isRu ? 'Случайно' : 'Random'}</option>
                  {legendGuitarists(legendLicks).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <span style={{ color: 'var(--text-secondary)' }}>
                  {isRu ? 'Транспозиция' : 'Transpose'} {transposeSemitones > 0 ? '+' : ''}{transposeSemitones}
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={transposeSemitones}
                  onChange={(event) => setTransposeSemitones(Number(event.target.value))}
                  style={{ accentColor: 'var(--accent)' }}
                />
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input
                  type="checkbox"
                  checked={followChord}
                  onChange={(event) => setFollowChord(event.target.checked)}
                  style={{ accentColor: 'var(--accent)' }}
                />
                <span style={{ color: 'var(--text-secondary)' }}>
                  {isRu ? 'Подстроить под аккорд' : 'Follow the chord'}
                </span>
              </label>
            </>
          ) : null}
        </div>

        {legendLoadError && (
          <div className="practice-mode__phrase-error" role="alert">
            <span>{legendLoadError}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setLegendRetry(value => value + 1)}
            >
              {isRu ? '↻ Повторить' : '↻ Retry'}
            </Button>
          </div>
        )}

        <PhraseFretboard notes={phrase} activeIndex={activeNoteIndex} />

        <p className="phrase-sequence" aria-label={isRu ? 'Ноты фразы' : 'Phrase notes'}>
          {phrasePreview.map((note, index) => (
            <span key={`${index}-${note.pitch || 'rest'}`}>
              {index > 0 && <span className="phrase-sequence__rest"> · </span>}
              {note.isRest
                ? <span className="phrase-sequence__rest">—</span>
                : <span className="phrase-sequence__note">{note.pitch}</span>}
            </span>
          ))}
          {phraseRestCount > 0 && (
            <span className="phrase-sequence__rest">
              {` · … ${isRu ? `ещё ${phraseRestCount}` : `+${phraseRestCount}`}`}
            </span>
          )}
        </p>

        <p style={{ margin: '12px 0 0', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          {isRu
            ? 'Микрофон включается только после нажатия «Записать ответ». Сыграйте фразу, затем завершите запись для проверки нот и ритма.'
            : 'The microphone is requested only after you press “Record answer”. Play the phrase, then finish recording to check notes and rhythm.'}
        </p>
        {recordingAnswer && <p role="status">{isRu ? 'Слушаю микрофон…' : 'Listening to the microphone…'}</p>}
        {answerResult && <p role="status" style={{ marginBottom: 0, color: 'var(--accent)', fontWeight: 700 }}>{answerResult}</p>}
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12, fontSize: 13 }}>
        {[
          ['root', '#58a6ff', '●'],
          ['chordTone', '#5ed58b', '■'],
          ...(showPassingNotes ? [['tension', '#f4c95d', '◇'], ['passing', '#a8afb9', '○']] : []),
        ].map(([role, color, marker]) => (
          <span key={role} style={{ color: String(color) }}>
            <span aria-hidden="true">{marker}</span> {getRoleLabel(String(role), locale)}
          </span>
        ))}
      </div>
    </section>
  );
};

export default PracticeMode;
