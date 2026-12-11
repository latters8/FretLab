import { useState, useEffect, useMemo, useRef } from 'react';
import type React from 'react';
import { isMusicMode, MUSIC_MODES, useMusic } from '../../context/MusicContext';
import { playNote } from '../../utils/audioEngine';
import { audioManager } from '../../services/AudioManager';
import {
  findStringPosition,
  midiToNote,
  parseNote,
  startVibration,
  stopVibration,
  vibrationAmplitude,
  vibrationDuration,
  STRING_VIBRATING_CLASS,
} from './stringVibration';
import './stringVibration.css';
import { Button } from '../ui/Button';
import { useTranslation } from '../../context/LocaleContext';
import { getScaleById, LEGACY_SCALE_IDS, SCALE_FAMILIES, SCALES } from '../../data/scales';
import { getTargetNotes, type TargetNoteRole } from '../../engines/TargetNoteEngine';
import PracticeMode from './PracticeMode';

/**
 * Строи с октавами: у открытой струны есть своя высота.
 *
 * Раньше струны были просто названиями нот, и любой лад игрался в
 * четвёртой октаве: низкая струна звучала на октаву выше, чем должна, а
 * двенадцатый лад верхней струны — на октаву ниже. Теперь лад считается
 * от настоящей высоты струны, и гриф играет то же, что и живая гитара.
 */
const TUNINGS: Record<string, string[]> = {
  'Standard E': ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  'Drop D': ['D2', 'A2', 'D3', 'G3', 'B3', 'E4'],
  'Drop C': ['C2', 'G2', 'C3', 'F3', 'A3', 'D4'],
  'D Standard': ['D2', 'G2', 'C3', 'F3', 'A3', 'D4'],
};

const MATERIALS = {
  ebony: { bg: '#1a1a1a', dot: '#e0e0e0', fretDark: '#111215', fretLight: '#c0c0c0' },
  rosewood: { bg: '#3e2723', dot: '#d7ccc8', fretDark: '#211512', fretLight: '#d7ccc8' },
  maple: { bg: '#f1ba54', dot: '#3e2723', fretDark: '#5c4314', fretLight: '#fafafa' },
  glass: { bg: 'rgba(255,255,255,0.04)', dot: '#d7ccc8', fretDark: 'rgba(255,255,255,0.15)', fretLight: 'var(--accent)' },
};

const ALL_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const STRING_GAUGES = [1.2, 1.8, 2.4, 3.2, 4.2, 5.4];
const INTERVAL_MAP = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];

type DisplayMode = 'notes' | 'intervals' | 'caged' | 'clean';

interface FretboardProps {
  practiceMode?: boolean;
}

const DISPLAY_MODES: { value: DisplayMode; label: string }[] = [
  { value: 'notes', label: '🎵 Notes' },
  { value: 'intervals', label: '🔢 Intervals' },
  { value: 'caged', label: '🦴 CAGED' },
  { value: 'clean', label: '⏺ Clean' },
];

const Fretboard: React.FC<FretboardProps> = ({ practiceMode = false }) => {
  const { t, locale } = useTranslation();
  const { keyNote, mode, getScaleNotes, setKeyNote, setMode } = useMusic();
  const [selectedScaleId, setSelectedScaleId] = useState<string>(() => LEGACY_SCALE_IDS[mode] ?? 'minor');
  const [practiceScaleRoot, setPracticeScaleRoot] = useState(keyNote);
  const practiceOpen = practiceMode;
  const [activePracticeChord, setActivePracticeChord] = useState('Cmaj7');
  const [targetPosition, setTargetPosition] = useState(5);
  const [showPassingNotes, setShowPassingNotes] = useState(false);
  const selectedScale = getScaleById(selectedScaleId);
  const keyIndex = ALL_NOTES.indexOf(keyNote);
  const selectedMode = MUSIC_MODES.find(option => option.value === selectedScaleId);
  const scaleRootIndex = practiceOpen ? ALL_NOTES.indexOf(practiceScaleRoot) : keyIndex;
  const scaleNotes = selectedMode?.group === 'arpeggio'
    ? getScaleNotes()
    : scaleRootIndex < 0
      ? getScaleNotes()
    : selectedScale.intervals.map(interval => ALL_NOTES[(scaleRootIndex + interval) % 12]);
  const targetNoteMap = practiceOpen
    ? new Map(getTargetNotes(activePracticeChord, selectedScaleId, 'weak', practiceScaleRoot)
      .filter(target => target.role === 'root' || target.role === 'chordTone'
        || (showPassingNotes && (target.role === 'tension' || target.role === 'passing')))
      .map(target => [target.pitch, target.role]))
    : null;
  const [tuningName, setTuningName] = useState<string>('Standard E');
  const [material, setMaterial] = useState<keyof typeof MATERIALS>('glass');
  const [fretColor, setFretColor] = useState<'dark' | 'light'>('dark');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('notes');
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [hoveredNote, setHoveredNote] = useState<string | null>(null);
  const fretboardScrollRef = useRef<HTMLDivElement>(null);
  /** Элементы струн грифа — к ним цепляется вибрация. */
  const stringElements = useRef<(HTMLDivElement | null)[]>([]);
  /** Таймеры остановки дрожи — по одному на струну. */
  const vibrationTimers = useRef<Map<HTMLElement, number>>(new Map());

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  useEffect(() => {
    const container = fretboardScrollRef.current;
    if (!practiceOpen || !container) return;
    if (targetPosition === -1) {
      container.scrollTo({ left: 0, behavior: 'smooth' });
      return;
    }
    const fretWidth = (container.scrollWidth - 40) / 25;
    const positionCenter = 40 + (targetPosition + 2) * fretWidth;
    container.scrollTo({
      left: Math.max(0, positionCenter - container.clientWidth / 2),
      behavior: 'smooth',
    });
  }, [practiceOpen, targetPosition]);

  const strings = useMemo(() => TUNINGS[tuningName].slice().reverse(), [tuningName]);
  const frets = Array.from({ length: 25 }, (_, i) => i);
  const dots = [3, 5, 7, 9, 15, 17, 19, 21];
  const doubleDots = [12, 24];
  const currentMat = MATERIALS[material];
  const currentFretColor = fretColor === 'dark' ? currentMat.fretDark : currentMat.fretLight;
const isCyberpunk = material === 'glass' && fretColor === 'light';

  useEffect(() => {
    const currentMode = MUSIC_MODES.find(option => option.value === mode);
    setSelectedScaleId(currentMode?.group === 'arpeggio' ? mode : LEGACY_SCALE_IDS[mode] ?? 'minor');
  }, [mode]);
  useEffect(() => setPracticeScaleRoot(keyNote), [keyNote]);

  // Образцы гитары грузим сразу: контекст запускается только после жеста
  // пользователя, и без загрузки первый клик по грифу играл бы синтезом,
  // а не гитарой.
  useEffect(() => {
    audioManager.preloadGuitarSamples();
  }, []);

  /**
   * Запустить дрожь струны.
   *
   * Класс ставится прямо на элементе, без React-стейта: иначе гриф
   * перерисовывался бы на каждую ноту.
   */
  const vibrateString = (stringIndex: number, velocity: number, durationSeconds: number) => {
    const element = stringElements.current[stringIndex];
    if (!element) return;

    // Новая нота на той же струне отменяет остановку прежней.
    const previous = vibrationTimers.current.get(element);
    if (previous !== undefined) {
      window.clearTimeout(previous);
      vibrationTimers.current.delete(element);
    }

    startVibration(element, {
      className: STRING_VIBRATING_CLASS,
      amplitude: vibrationAmplitude(velocity),
      durationSeconds,
    });

    const stop = window.setTimeout(() => {
      stopVibration(element, STRING_VIBRATING_CLASS);
      vibrationTimers.current.delete(element);
    }, durationSeconds * 1000 + 80);
    vibrationTimers.current.set(element, stop);
  };

  // Вибрация струн: нота зазвучала — струна дрожит.
  useEffect(() => {
    const starts = new Set<number>();

    const unsubscribe = audioManager.onNote(event => {
      if (event.role !== 'guitar' && event.role !== 'chords') return;
      const position = findStringPosition(event.note, strings);
      if (!position) return;

      const begin = () => vibrateString(
        position.stringIndex,
        event.velocity,
        vibrationDuration(event.duration),
      );

      // Нота может быть запланирована на будущее — дрожь начинается
      // ровно в её момент.
      if (event.delay > 0.02) {
        const start = window.setTimeout(begin, event.delay * 1000);
        starts.add(start);
      } else {
        begin();
      }
    });

    return () => {
      unsubscribe();
      starts.forEach(handle => window.clearTimeout(handle));
      vibrationTimers.current.forEach(handle => window.clearTimeout(handle));
      vibrationTimers.current.clear();
    };
  }, [strings]);

  const handleScaleChange = (scaleId: string, root: string = keyNote) => {
    setSelectedScaleId(scaleId);
    setPracticeScaleRoot(root);
    if (isMusicMode(scaleId)) {
      setMode(scaleId);
      return;
    }
    const legacyMode = Object.keys(LEGACY_SCALE_IDS).find(id =>
      LEGACY_SCALE_IDS[id] === scaleId && isMusicMode(id),
    );
    if (legacyMode && isMusicMode(legacyMode)) setMode(legacyMode);
  };

  const getTargetColor = (role: TargetNoteRole): string => {
    switch (role) {
      case 'root': return '#58a6ff';
      case 'chordTone': return '#5ed58b';
      case 'tension': return '#f4c95d';
      case 'passing': return '#a8afb9';
      case 'outside': return '#626a75';
    }
  };

  /**
   * Нота на ладу — с октавой: «G2».
   *
   * Лад считается от настоящей высоты открытой струны, поэтому шестая
   * струна на открытой звучит как E2, а не как E4.
   */
  const getNoteAtFret = (openNote: string, fret: number): string => {
    const open = parseNote(openNote);
    if (!open) return '';
    return midiToNote(open.midi + fret);
  };

  /** Питч-класс ноты: «G2» → «G». */
  const getPitchClass = (note: string): string => note.replace(/-?\d+$/, '');

  const handleNoteClick = (note: string, stringIndex: number) => {
    // Сила удара 0.2: образец играет в гитарном канале (+6 дБ) и звучит
    // громче прежнего треугольного осциллятора.
    playNote(note, 0.8, 0.2);
    // Щипок — струна дрожит: гриф показывает, какая именно звучит.
    vibrateString(stringIndex, 0.35, 0.8);
  };

  const getFretLabel = (note: string): string => {
    if (displayMode === 'notes') return note;
    if (displayMode === 'intervals') {
      const intervalRoot = practiceOpen ? practiceScaleRoot : keyNote;
      const diff = (ALL_NOTES.indexOf(note) - ALL_NOTES.indexOf(intervalRoot) + 12) % 12;
      return INTERVAL_MAP[diff];
    }
    if (displayMode === 'caged') return note;
    return '';
  };

  /**
   * Объёмная заливка ноты: мягкий блик сверху-слева и лёгкое затемнение
   * снизу-справа. Цвет ноты при этом не меняется — плоская заливка выглядит
   * наклейкой, а градиент даёт ощущение ладового шарика.
   */
  const noteFill = (base: string): string => [
    'radial-gradient(circle at 30% 24%, rgba(255,255,255,0.55), rgba(255,255,255,0) 58%)',
    'radial-gradient(circle at 72% 82%, rgba(0,0,0,0.16), rgba(0,0,0,0) 62%)',
    base,
  ].join(', ');

  const getFretStyle = (note: string): React.CSSProperties => {
    const targetRole = targetNoteMap?.get(note);
    const isRoot = practiceOpen ? targetRole === 'root' : note === keyNote;
    const noteAlpha = '1';
    const base = { width: '24px', height: '24px', fontSize: '11px', fontWeight: '900' };

    if (targetRole) {
      return {
        ...base,
        borderRadius: targetRole === 'chordTone' ? '4px' : '50%',
        background: noteFill(getTargetColor(targetRole)),
        color: targetRole === 'outside' ? '#fff' : '#101216',
        border: targetRole === 'tension' ? '2px dashed #7b5d10' : targetRole === 'passing' ? '1px solid #48505a' : '1px solid rgba(0,0,0,0.28)',
        boxShadow: targetRole === 'root' ? '0 0 8px rgba(88,166,255,0.6)' : '0 2px 4px rgba(0,0,0,0.35)',
      };
    }

    if (displayMode === 'notes' || displayMode === 'intervals') {
      return {
        ...base,
        borderRadius: '50%',
        background: noteFill(isRoot ? 'var(--accent)' : `rgba(255,255,255,${noteAlpha})`),
        color: isRoot ? '#000' : '#111216',
        boxShadow: isRoot ? '0 0 8px var(--color-accent-glow), 0 2px 4px rgba(0,0,0,0.5)' : '0 2px 4px rgba(0,0,0,0.4)',
      };
    }
    if (displayMode === 'caged') {
      const isMaple = material === 'maple';
      if (isRoot) {
        return {
          ...base,
          borderRadius: '4px',
          background: noteFill('var(--accent)'),
          color: '#000',
          boxShadow: '0 0 8px var(--color-accent-glow)',
        };
      }
      return {
        ...base,
        borderRadius: '4px',
        background: noteFill(isMaple ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.32)'),
        border: `1px solid ${isMaple ? '#5c4314' : 'rgba(255,255,255,0.4)'}`,
        color: isMaple ? '#5c4314' : 'var(--text-primary)',
      };
    }
    // clean
    return {
      ...base,
      borderRadius: '50%',
      background: noteFill(isRoot ? 'var(--accent)' : `rgba(255,255,255,${noteAlpha})`),
      boxShadow: isRoot ? '0 0 8px var(--color-accent-glow)' : 'none',
    };
  };

  return (
    <div style={{
      background: 'var(--bg-panel)',
      borderRadius: 'var(--radius)',
padding: isMobile ? '12px' : '16px',
      border: '1px solid var(--border-color)',
    }}>

{/* ── Controls row (single row on desktop) ── */}
      <div className="fl-section-panel" style={{ marginBottom: '16px', justifyContent: 'space-between' }}>
        {/* Left: key + mode + display mode toggle */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={keyNote}
            onChange={(e) => setKeyNote(e.target.value)}
            className="fl-select"
            aria-label={t.fretboard.key}
          >
            {ALL_NOTES.map(n => <option key={n} value={n}>{n}</option>)}
          </select>

          <select
            value={selectedScaleId}
            onChange={(e) => handleScaleChange(e.target.value)}
            className="fl-select"
            style={{ maxWidth: isMobile ? '120px' : '160px' }}
            aria-label={locale === 'ru' ? 'Гамма' : 'Scale'}
          >
            {SCALE_FAMILIES.map(family => (
              <optgroup key={family.id} label={locale === 'ru' ? family.ru : family.en}>
                {SCALES.filter(scale => scale.family === family.id).map(scale => (
                  <option key={scale.id} value={scale.id} title={`${scale.commonUse} · Level ${scale.difficulty}/5`}>
                    {scale.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          {/* Display mode toggle */}
          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
            {DISPLAY_MODES.map(dm => (
              <Button
                key={dm.value}
                variant={displayMode === dm.value ? 'secondary' : 'ghost'}
                active={displayMode === dm.value}
                size="sm"
                onClick={() => setDisplayMode(dm.value)}
                aria-pressed={displayMode === dm.value}
              >
                {dm.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Right: tuning + material + fret color */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={tuningName}
            onChange={(e) => setTuningName(e.target.value)}
            className="fl-select"
            aria-label={t.fretboard.tuning}
          >
            {Object.keys(TUNINGS).map(t => <option key={t} value={t}>{t}</option>)}
          </select>

          <select
            value={material}
            onChange={(e) => setMaterial(e.target.value as any)}
            className="fl-select"
            aria-label={t.fretboard.neck}
          >
            {Object.keys(MATERIALS).map(m => <option key={m} value={m}>{m.charAt(0).toUpperCase() + m.slice(1)} Neck</option>)}
          </select>

          <select
            value={fretColor}
            onChange={(e) => setFretColor(e.target.value as any)}
            className="fl-select"
            aria-label={t.fretboard.frets}
          >
            <option value="dark">Dark Frets</option>
            <option value="light">Light Frets</option>
          </select>
        </div>
      </div>

      {/* ── Fretboard grid ── */}
      <div
        className={practiceOpen ? 'practice-fretboard-sticky' : undefined}
        style={practiceOpen ? {
          position: 'sticky',
          top: '8px',
          zIndex: 20,
          background: 'var(--bg-root)',
          paddingBottom: '8px',
        } : undefined}
      >
      <div ref={fretboardScrollRef} style={{ overflowX: 'auto', overflowY: 'hidden', WebkitOverflowScrolling: 'touch', touchAction: 'pan-x' }}>
        <div style={{ minWidth: isMobile ? '600px' : '800px' }}>

          {/* Fret numbers top */}
          <div style={{ display: 'flex', paddingLeft: '40px', marginBottom: '6px' }}>
            {frets.map(f => (
              <div key={`top-${f}`} style={{ flex: 1, textAlign: 'center', color: 'var(--text-muted)', fontSize: '10px', fontWeight: 800 }}>
                {f}
              </div>
            ))}
          </div>

          {/* Main grid */}
          <div style={{
            position: 'relative',
            background: '#000',
            border: '2px solid #000',
            borderRadius: '4px',
            display: 'flex',
            flexDirection: 'column',
          }}>

            {/* Background board */}
            <div style={{
              position: 'absolute',
              top: '18px', left: '40px', right: 0, bottom: '18px',
              background: currentMat.bg,
              zIndex: 0,
              pointerEvents: 'none',
            }} />

            {/* Fret lines + position dots */}
            <div style={{
              position: 'absolute',
              top: '18px', left: '40px', right: 0, bottom: '18px',
              display: 'flex',
              pointerEvents: 'none',
              zIndex: 1,
            }}>
              {frets.map(f => (
                <div key={`dotcol-${f}`} style={{ flex: 1, position: 'relative', borderRight: f === 0 ? '4px solid #bba182' : `${isCyberpunk ? 'transparent' : '1px'} solid ${isCyberpunk ? 'transparent' : currentFretColor}` }}>
                  {isCyberpunk && f !== 0 && (
                    <div style={{
                      position: 'absolute', right: '-1px', top: 0, bottom: 0, width: '1px',
                      background: 'var(--accent)',
                      boxShadow: '0 0 3px var(--accent)',
                      opacity: 0.3,
                    }} />
                  )}
                  {dots.includes(f) && (
                    <div style={{
                      position: 'absolute', top: '50%', left: '50%',
                      transform: 'translate(-50%, -50%)',
                      width: '12px', height: '12px', borderRadius: '50%',
                      background: currentMat.dot,
                      boxShadow: isCyberpunk ? '0 0 4px var(--accent)' : 'none',
                    }} />
                  )}
                  {doubleDots.includes(f) && (
                    <>
                      <div style={{ position: 'absolute', top: '30%', left: '50%', transform: 'translate(-50%, -50%)', width: '12px', height: '12px', borderRadius: '50%', background: currentMat.dot }} />
                      <div style={{ position: 'absolute', top: '70%', left: '50%', transform: 'translate(-50%, -50%)', width: '12px', height: '12px', borderRadius: '50%', background: currentMat.dot }} />
                    </>
                  )}
                </div>
              ))}
            </div>

            {/* Strings + notes */}
            {strings.map((openNote, stringIdx) => {
              const thickness = STRING_GAUGES[stringIdx];
              return (
                <div key={stringIdx} style={{ display: 'flex', alignItems: 'center', position: 'relative', height: '36px' }}>
                  {/* String line */}
                  <div
                    className="fretboard__string"
                    ref={element => { stringElements.current[stringIdx] = element; }}
                    style={{
                      position: 'absolute', left: 0, right: 0,
                      height: `${thickness}px`,
                      background: 'linear-gradient(to bottom, #777, #999, #555)',
                      zIndex: 2,
                      boxShadow: '0 2px 4px rgba(0,0,0,0.5)',
                    }}
                  />
                  {/* Open note label */}
                  <div style={{
                    width: '40px', textAlign: 'center',
                    fontWeight: 800, color: 'var(--text-muted)',
                    zIndex: 3, background: 'var(--bg-panel)',
                    fontFamily: 'var(--font-mono)',
                  }}>
                    {openNote}
                  </div>

                  {/* Frets */}
                  {frets.map(fret => {
                    const note = getNoteAtFret(openNote, fret);
                    const pitch = getPitchClass(note);
                    const isInScale = scaleNotes.includes(pitch);
                    const targetRole = targetNoteMap?.get(pitch);
                    const isVisible = targetNoteMap
                      ? targetRole !== undefined && (targetPosition === -1 || (fret >= targetPosition && fret <= targetPosition + 4))
                      : isInScale;
                    const isRoot = practiceOpen ? targetRole === 'root' : pitch === keyNote;
                    const label = getFretLabel(pitch);
                    const fretStyle = getFretStyle(pitch);
                    const isHovered = hoveredNote === `${pitch}-${stringIdx}-${fret}`;

                    return (
                      <div
                        key={`${stringIdx}-${fret}`}
                        style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 3, position: 'relative' }}
                        onMouseEnter={() => setHoveredNote(`${pitch}-${stringIdx}-${fret}`)}
                        onMouseLeave={() => setHoveredNote(null)}
                      >
                        {isVisible && (
                          <button
                            type="button"
                            className="fretboard__note"
                            onClick={() => handleNoteClick(note, stringIdx)}
                            aria-label={`${note}${isRoot ? ` ${t.fretboard.tonic}` : ''}${targetRole ? `, ${locale === 'ru' ? 'роль' : 'role'}: ${targetRole}` : ''}`}
                            title={`${note}${targetRole ? ` · ${targetRole}` : ''}`}
                            style={{
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              border: 'none', cursor: 'pointer',
                              transform: isHovered ? 'scale(1.18)' : 'scale(1)',
                              transition: 'transform 0.1s ease',
                              ...fretStyle,
                            }}
                          >
                            {label}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Fret numbers bottom */}
          <div style={{ display: 'flex', paddingLeft: '40px', marginTop: '6px' }}>
            {frets.map(f => (
              <div key={`bottom-${f}`} style={{ flex: 1, textAlign: 'center', color: 'var(--text-muted)', fontSize: '10px', fontWeight: 800 }}>
                {f}
              </div>
            ))}
          </div>
        </div>
        </div>

        {practiceOpen && (
          <PracticeMode
            keyNote={keyNote}
            scaleId={selectedScaleId}
            locale={locale}
            onScaleChange={handleScaleChange}
            onChordChange={setActivePracticeChord}
            targetPosition={targetPosition}
            showPassingNotes={showPassingNotes}
            onTargetPositionChange={setTargetPosition}
            onShowPassingNotesChange={setShowPassingNotes}
          />
        )}
      </div>
    </div>
  );
};

export default Fretboard;
