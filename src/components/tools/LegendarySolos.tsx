import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import * as Tone from 'tone';
import { audioManager, type GuitarSoundMode } from '../../services/AudioManager';
import { beatsPerBar, type LegendaryLibrary, type LegendarySolo } from '../../music/legendary/library.ts';
import { loadLegendaryLibrary } from '../../music/legendary/loadLibrary.ts';
import { derivePositions, notePosition, pitchClass } from '../../music/legendary/positions.ts';
import type { ArticulationKind, LegendaryNote } from '../../music/legendary/types.ts';
import { Button } from '../ui/Button';
import LegendaryFretboard from './LegendaryFretboard.tsx';
import LegendaryTab from './LegendaryTab.tsx';
import './LegendarySolos.css';

type SourceFilter = 'all' | LegendarySolo['source'];

interface Fragment {
  id: string;
  label: string;
  startBar: number;
  endBar: number;
}

const SOURCE_LABELS: Record<LegendarySolo['source'], string> = {
  'guitar-solo-classification': 'Guitar Solo Classification',
  'eg-solo': 'EG-Solo',
};

/**
 * Динамика раздела «Легендарные соло».
 *
 * Здесь слушают чужую игру, а не играют сами: соло должно звучать тише, чем
 * сгенерированная фраза, иначе оно давит на ухо и заглушает разбор.
 */
const LEGENDARY_VELOCITY = 0.5;

const TECHNIQUE_LABELS: Record<ArticulationKind, { ru: string; en: string }> = {
  bend: { ru: 'Бенд', en: 'Bend' },
  release: { ru: 'Отпускание', en: 'Release' },
  vibrato: { ru: 'Вибрато', en: 'Vibrato' },
  slide: { ru: 'Слайд', en: 'Slide' },
  'hammer-on': { ru: 'Хаммер-он', en: 'Hammer-on' },
  'pull-off': { ru: 'Пул-офф', en: 'Pull-off' },
  legato: { ru: 'Легато', en: 'Legato' },
  tap: { ru: 'Тап', en: 'Tap' },
  harmonic: { ru: 'Гармоника', en: 'Harmonic' },
  'palm-mute': { ru: 'Палм-мьют', en: 'Palm mute' },
  staccato: { ru: 'Стаккато', en: 'Staccato' },
  accent: { ru: 'Акцент', en: 'Accent' },
  'let-ring': { ru: 'Ле-ринг', en: 'Let ring' },
};

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

interface LegendarySolosProps {
  locale: string;
}

const LegendarySolos: React.FC<LegendarySolosProps> = ({ locale }) => {
  const isRu = locale === 'ru';
  const [library, setLibrary] = useState<LegendaryLibrary | null>(null);
  const [loadError, setLoadError] = useState('');
  /** Повторная попытка загрузки библиотеки. */
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [fromBar, setFromBar] = useState(0);
  const [toBar, setToBar] = useState(4);
  const [fragmentId, setFragmentId] = useState('all');
  const [tempoScale, setTempoScale] = useState(1);
  const [loopOn, setLoopOn] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadBeat, setPlayheadBeat] = useState<number | undefined>(undefined);
  const [soundMode, setSoundMode] = useState<GuitarSoundMode>(() =>
    localStorage.getItem('fretlab_guitar_sound_mode') === 'synth' ? 'synth' : 'samples',
  );

  const partRef = useRef<Tone.Part | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartRef = useRef(0);
  const fragmentRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

  // --- загрузка библиотеки -------------------------------------------------
  useEffect(() => {
    localStorage.setItem('fretlab_guitar_sound_mode', soundMode);
  }, [soundMode]);

  useEffect(() => {
    let cancelled = false;
    setLoadError('');
    loadLegendaryLibrary()
      .then((unpacked) => {
        if (cancelled) return;
        setLibrary(unpacked);
        const first = unpacked.solos[0];
        if (first) setSelectedId(first.id);
      })
      .catch(() => {
        if (!cancelled) setLoadError(isRu ? 'Не удалось загрузить библиотеку соло' : 'Failed to load the solo library');
      });
    return () => {
      cancelled = true;
    };
  }, [isRu, loadAttempt]);

  const solo = useMemo(
    () => library?.solos.find((item) => item.id === selectedId) ?? null,
    [library, selectedId],
  );

  const filteredSolos = useMemo(() => {
    if (!library) return [];
    const needle = query.trim().toLowerCase();
    return library.solos.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (!needle) return true;
      return (
        item.title.toLowerCase().includes(needle) ||
        (item.artist ?? '').toLowerCase().includes(needle) ||
        (item.band ?? '').toLowerCase().includes(needle)
      );
    });
  }, [library, query, sourceFilter]);

  const bar = solo ? beatsPerBar(solo) : 4;

  // --- фрагменты -----------------------------------------------------------
  const fragments = useMemo<Fragment[]>(() => {
    if (!solo) return [];
    const list: Fragment[] = [
      { id: 'all', label: isRu ? 'Всё соло' : 'Whole solo', startBar: 0, endBar: solo.totalBars },
    ];
    if (solo.phrases.length > 0) {
      solo.phrases.forEach((phrase, index) => {
        const start = Math.floor(phrase.start / bar);
        const end = Math.max(start + 1, Math.ceil(phrase.end / bar));
        list.push({
          id: `phrase-${index}`,
          label: `${isRu ? 'Фраза' : 'Phrase'} ${index + 1} · ${isRu ? 'такт' : 'bar'} ${start + 1}–${end}`,
          startBar: start,
          endBar: end,
        });
      });
    }
    for (let start = 0; start + 4 <= solo.totalBars && list.length < 16; start += 4) {
      list.push({
        id: `bars-${start}`,
        label: `${isRu ? 'Такты' : 'Bars'} ${start + 1}–${start + 4}`,
        startBar: start,
        endBar: start + 4,
      });
    }
    return list;
  }, [solo, bar, isRu]);

  useEffect(() => {
    if (!solo) return;
    // Подпись фрагмента должна совпадать с тем, что показано: длинное соло
    // открываем первыми четырьмя тактами, короткое — целиком.
    const bars = Math.min(4, solo.totalBars);
    setFragmentId(bars >= solo.totalBars ? 'all' : 'bars-0');
    setFromBar(0);
    setToBar(bars);
  }, [solo]);

  const applyFragment = (fragment: Fragment) => {
    setFragmentId(fragment.id);
    setFromBar(fragment.startBar);
    setToBar(fragment.endBar);
  };

  // --- воспроизведение ----------------------------------------------------
  const stopPlayback = useCallback(() => {
    if (partRef.current) {
      partRef.current.dispose();
      partRef.current = null;
    }
    Tone.Transport.stop();
    Tone.Transport.cancel(0);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsPlaying(false);
    setPlayheadBeat(undefined);
  }, []);

  useEffect(() => () => stopPlayback(), [stopPlayback]);

  const fragmentNotes = useMemo<LegendaryNote[]>(() => {
    if (!solo) return [];
    const start = fromBar * bar;
    const end = toBar * bar;
    return solo.notes
      .filter((note) => note.start + note.duration > start && note.start < end)
      .map((note) => ({ ...note, techniques: [...note.techniques] }));
  }, [solo, fromBar, toBar, bar]);

  const fragmentBeats = useMemo(() => {
    if (!solo) return { start: 0, end: 0 };
    return { start: fromBar * bar, end: toBar * bar };
  }, [solo, fromBar, toBar, bar]);

  const playFragment = useCallback(async () => {
    if (!solo || fragmentNotes.length === 0) return;
    await audioManager.init();
    await Tone.start();

    const bpm = Math.max(30, Math.min(260, solo.tempo * tempoScale));
    Tone.Transport.bpm.value = bpm;
    const beatToSec = 60 / bpm;
    const start = fragmentBeats.start;
    const end = fragmentBeats.end;
    const duration = Math.max(0.25, end - start);
    fragmentRef.current = { start, end };

    const events = fragmentNotes.map((note) => ({
      time: (note.start - start) * beatToSec,
      freq: 440 * Math.pow(2, (note.pitch - 69) / 12),
      duration: Math.max(0.05, note.duration * beatToSec),
      velocity: LEGENDARY_VELOCITY,
      pitch: note.pitch,
    }));

    stopPlayback();
    const part = new Tone.Part((time, value) => {
      audioManager.playGuitarNoteAt(value.freq, value.duration, time, value.velocity, soundMode);
    }, events);
    part.start(0);
    part.loop = loopOn;
    part.loopStart = 0;
    part.loopEnd = duration * beatToSec;
    partRef.current = part;

    Tone.Transport.start();
    playStartRef.current = Tone.now();
    setIsPlaying(true);

    const drawPlayhead = () => {
      if (Tone.Transport.state !== 'started') return;
      const elapsed = Tone.now() - playStartRef.current;
      let progress = elapsed / (duration * beatToSec);
      if (loopOn) {
        progress %= 1;
      } else if (progress >= 1) {
        stopPlayback();
        return;
      }
      setPlayheadBeat(start + progress * duration);
      rafRef.current = requestAnimationFrame(drawPlayhead);
    };
    rafRef.current = requestAnimationFrame(drawPlayhead);
  }, [solo, fragmentNotes, fragmentBeats, tempoScale, loopOn, soundMode, stopPlayback]);

  const togglePlay = () => {
    if (isPlaying) stopPlayback();
    else void playFragment();
  };

  // --- активные ноты для грифа -------------------------------------------
  const activePitches = useMemo(() => {
    if (playheadBeat === undefined) return [];
    const result: number[] = [];
    for (const note of fragmentNotes) {
      if (playheadBeat >= note.start && playheadBeat < note.start + note.duration) {
        result.push(note.pitch);
      }
    }
    return result;
  }, [playheadBeat, fragmentNotes]);

  const currentNoteLabel = useMemo(() => {
    if (playheadBeat === undefined) return '';
    const positions = derivePositions(fragmentNotes);
    const index = fragmentNotes.findIndex(
      (item) => playheadBeat >= item.start && playheadBeat < item.start + item.duration,
    );
    if (index < 0) return '';
    const note = fragmentNotes[index];
    const position = positions[index];
    const suffix = position ? ` · ${position.string} стр. ${position.fret} лад` : '';
    return `${NOTE_NAMES[pitchClass(note.pitch)]}${Math.floor(note.pitch / 12) - 1}${suffix}`;
  }, [playheadBeat, fragmentNotes]);

  const libraryMeta = library?.meta;

  return (
    <div className="legendary">
      <aside className="legendary__list">
        <div className="legendary__list-head">
          <h2 className="legendary__title">{isRu ? 'Легендарные соло' : 'Legendary Solos'}</h2>
          {libraryMeta ? (
            <p className="legendary__counter">
              {isRu
                ? `${filteredSolos.length} из ${libraryMeta.soloCount} · ${libraryMeta.noteCount ?? 0} нот`
                : `${filteredSolos.length} of ${libraryMeta.soloCount} · ${libraryMeta.noteCount ?? 0} notes`}
            </p>
          ) : null}
          <input
            className="legendary__search"
            type="search"
            value={query}
            placeholder={isRu ? 'Поиск по названию или гитаристу' : 'Search by title or guitarist'}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={isRu ? 'Поиск соло' : 'Search solos'}
          />
          <div className="legendary__filters" role="group" aria-label={isRu ? 'Источник' : 'Source'}>
            {(['all', 'guitar-solo-classification', 'eg-solo'] as SourceFilter[]).map((value) => (
              <button
                key={value}
                type="button"
                className={`legendary__filter${sourceFilter === value ? ' legendary__filter--active' : ''}`}
                onClick={() => setSourceFilter(value)}
              >
                {value === 'all' ? (isRu ? 'Все' : 'All') : SOURCE_LABELS[value]}
              </button>
            ))}
          </div>
        </div>
        <ul className="legendary__items">
          {filteredSolos.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={`legendary__item${item.id === selectedId ? ' legendary__item--active' : ''}`}
                onClick={() => setSelectedId(item.id)}
              >
                <span className="legendary__item-title">{item.title}</span>
                <span className="legendary__item-meta">
                  {item.artist ?? item.band ?? SOURCE_LABELS[item.source]} · {item.totalBars}{' '}
                  {isRu ? 'такт.' : 'bars'} · {item.tempo} BPM
                </span>
              </button>
            </li>
          ))}
          {filteredSolos.length === 0 && library ? (
            <li className="legendary__empty">{isRu ? 'Ничего не найдено' : 'Nothing found'}</li>
          ) : null}
        </ul>
      </aside>

      <section className="legendary__detail">
        {loadError ? (
          <div className="legendary__empty legendary__error">
            <p>{loadError}</p>
            <Button variant="secondary" size="sm" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
              {isRu ? 'Повторить' : 'Retry'}
            </Button>
          </div>
        ) : null}
        {!library && !loadError ? <p className="legendary__empty">{isRu ? 'Загрузка…' : 'Loading…'}</p> : null}

        {solo ? (
          <>
            <header className="legendary__head">
              <div>
                <h3 className="legendary__solo-title">{solo.title}</h3>
                <p className="legendary__solo-sub">
                  {[solo.artist, solo.band].filter(Boolean).join(' · ')} — {SOURCE_LABELS[solo.source]}
                </p>
                {solo.attribution ? <p className="legendary__attribution">{solo.attribution}</p> : null}
                {solo.license ? <p className="legendary__license">{solo.license}</p> : null}
              </div>
              <dl className="legendary__facts">
                <div>
                  <dt>{isRu ? 'Темп' : 'Tempo'}</dt>
                  <dd>{solo.tempo} BPM</dd>
                </div>
                <div>
                  <dt>{isRu ? 'Размер' : 'Meter'}</dt>
                  <dd>
                    {solo.timeSignature[0]}/{solo.timeSignature[1]}
                  </dd>
                </div>
                <div>
                  <dt>{isRu ? 'Тональность' : 'Key'}</dt>
                  <dd>{solo.key ? `${solo.key.fifths > 0 ? '+' : ''}${solo.key.fifths} ${solo.key.mode}` : '—'}</dd>
                </div>
                <div>
                  <dt>{isRu ? 'Такты' : 'Bars'}</dt>
                  <dd>{solo.totalBars}</dd>
                </div>
                <div>
                  <dt>{isRu ? 'Ноты' : 'Notes'}</dt>
                  <dd>{solo.notes.length}</dd>
                </div>
              </dl>
            </header>

            {solo.techniques.length > 0 ? (
              <div className="legendary__techniques">
                {solo.techniques.map((technique) => (
                  <span className="legendary__technique" key={technique}>
                    {isRu ? TECHNIQUE_LABELS[technique].ru : TECHNIQUE_LABELS[technique].en}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="legendary__controls">
              <div className="legendary__control">
                <label htmlFor="legendary-fragment">{isRu ? 'Фрагмент' : 'Fragment'}</label>
                <select
                  id="legendary-fragment"
                  value={fragmentId}
                  onChange={(event) => {
                    const fragment = fragments.find((item) => item.id === event.target.value);
                    if (fragment) applyFragment(fragment);
                  }}
                >
                  {fragments.map((fragment) => (
                    <option key={fragment.id} value={fragment.id}>
                      {fragment.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="legendary__control">
                <label htmlFor="legendary-from">{isRu ? 'С такта' : 'From bar'}</label>
                <input
                  id="legendary-from"
                  type="number"
                  min={1}
                  max={Math.max(1, solo.totalBars)}
                  value={fromBar + 1}
                  onChange={(event) => {
                    const value = Math.max(1, Math.min(solo.totalBars, Number(event.target.value) || 1));
                    setFromBar(value - 1);
                    setFragmentId('custom');
                  }}
                />
              </div>

              <div className="legendary__control">
                <label htmlFor="legendary-to">{isRu ? 'По такт' : 'To bar'}</label>
                <input
                  id="legendary-to"
                  type="number"
                  min={1}
                  max={Math.max(1, solo.totalBars)}
                  value={toBar + 1}
                  onChange={(event) => {
                    const value = Math.max(1, Math.min(solo.totalBars, Number(event.target.value) || 1));
                    setToBar(value - 1);
                    setFragmentId('custom');
                  }}
                />
              </div>

              <div className="legendary__control legendary__control--range">
                <label htmlFor="legendary-tempo">
                  {isRu ? 'Темп' : 'Tempo'} {Math.round(tempoScale * 100)}%
                </label>
                <input
                  id="legendary-tempo"
                  type="range"
                  min={25}
                  max={125}
                  step={5}
                  value={Math.round(tempoScale * 100)}
                  onChange={(event) => setTempoScale(Number(event.target.value) / 100)}
                />
              </div>

              <label className="legendary__toggle">
                <input type="checkbox" checked={loopOn} onChange={(event) => setLoopOn(event.target.checked)} />
                <span>{isRu ? 'Цикл тактов' : 'Loop bars'}</span>
              </label>

              <div className="legendary__control">
                <label htmlFor="legendary-sound">{isRu ? 'Звук' : 'Sound'}</label>
                <select
                  id="legendary-sound"
                  className="fl-select"
                  value={soundMode}
                  onChange={(event) => setSoundMode(event.target.value as GuitarSoundMode)}
                >
                  <option value="samples">
                    {isRu ? 'Живые гитарные сэмплы' : 'Live guitar samples'}
                  </option>
                  <option value="synth">
                    {isRu ? 'Синтезатор — Electro Lead' : 'Electro Lead synth'}
                  </option>
                </select>
              </div>

              <Button variant="primary" size="md" onClick={togglePlay}>
                {isPlaying ? (isRu ? '⏸ Стоп' : '⏸ Stop') : isRu ? '▶ Слушать' : '▶ Play'}
              </Button>
            </div>

            {/* Строка текущей ноты всегда на месте: пока она появляется и
                исчезает, табулатура и гриф прыгают по экрану. */}
            <p className="legendary__readout" aria-live="polite">
              {currentNoteLabel}
            </p>

            <LegendaryTab
              notes={fragmentNotes}
              startBeat={fragmentBeats.start}
              endBeat={fragmentBeats.end}
              beatsPerBar={bar}
              playheadBeat={playheadBeat}
            />

            <LegendaryFretboard notes={fragmentNotes} activePitches={activePitches} />
          </>
        ) : null}
      </section>
    </div>
  );
};

export default LegendarySolos;
