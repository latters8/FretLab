import { memo, useEffect, useMemo, useRef } from 'react';
import type React from 'react';
import { derivePositions, STRING_NAMES } from '../../music/legendary/positions.ts';
import type { LegendaryNote } from '../../music/legendary/types.ts';
import './LegendarySolos.css';

interface LegendaryTabProps {
  /** Notes of the shown fragment. */
  notes: LegendaryNote[];
  /** Fragment start in beats (absolute in the solo). */
  startBeat: number;
  /** Fragment end in beats (absolute in the solo). */
  endBeat: number;
  /** Length of one bar in beats. */
  beatsPerBar: number;
  /** Current playback position in beats (absolute in the solo). */
  playheadBeat?: number;
  /** Show the technique marks under the fret numbers. */
  showTechniques?: boolean;
}

const STEP_BEATS = 0.25; // sixteenth notes

/**
 * Максимум колонок в табулатуре.
 *
 * Фрагмент показывается целиком: раньше длинное соло обрывалось на шести
 * тактах, и указатель уходил за обрез. Потолок оставлен только на случай
 * абсурдно длинного соло.
 */
const MAX_COLUMNS = 2048;

/** Сколько секунд ручная прокрутка главнее автопрокрутки. */
const MANUAL_SCROLL_PAUSE_MS = 2500;

/** Доля ширины окна, в которой остаётся указатель при автопрокрутке. */
const FOLLOW_RATIO = 0.3;

/** До этой доли окна указатель ещё не выгоняет таблицу. */
const FOLLOW_ZONE = 0.6;

/** One cell of the tab: the note and the fret it is played on. */
interface TabCell {
  note: LegendaryNote;
  fret: number;
}

const TECHNIQUE_MARK: Record<string, string> = {
  bend: 'b',
  release: 'r',
  vibrato: '~',
  slide: '/',
  'hammer-on': 'h',
  'pull-off': 'p',
  legato: 'l',
  tap: 't',
  harmonic: 'o',
  'palm-mute': 'm',
  staccato: '.',
  accent: '>',
  'let-ring': '-',
};

interface TabRowProps {
  /** Name of the string, shown at the left. */
  name: string;
  /** Cells of the row. */
  row: (TabCell | undefined)[];
  /** Columns where a bar starts. */
  barColumns: Set<number>;
  /** Show the technique marks under the fret numbers. */
  showTechniques: boolean;
}

/**
 * One string of the tab.
 *
 * The row is memoised: the playhead is a separate band over the tab, so the
 * grid is drawn once and not rebuilt on every animation frame.
 */
const TabRow = memo(function TabRow({ name, row, barColumns, showTechniques }: TabRowProps) {
  return (
    <div className="legendary-tab__row">
      <span className="legendary-tab__string" aria-hidden="true">
        {name}
      </span>
      <div className="legendary-tab__cells">
        {row.map((cell, columnIndex) => {
          const isBar = barColumns.has(columnIndex);
          const marks = cell
            ? cell.note.techniques
                .map((technique) => TECHNIQUE_MARK[technique])
                .filter(Boolean)
                .join('')
            : '';
          return (
            <span
              key={columnIndex}
              className={[
                'legendary-tab__cell',
                cell ? 'legendary-tab__cell--filled' : '',
                isBar ? 'legendary-tab__cell--bar' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <span className="legendary-tab__fret">{cell ? cell.fret : ''}</span>
              {showTechniques && marks ? <span className="legendary-tab__mark">{marks}</span> : null}
            </span>
          );
        })}
      </div>
    </div>
  );
});

/** The ruler under the tab: one dash per column. */
const TabScale = memo(function TabScale({ columns }: { columns: number }) {
  return (
    <div className="legendary-tab__scale" aria-hidden="true">
      <span className="legendary-tab__string" />
      <div className="legendary-tab__columns">
        {Array.from({ length: columns }, (_, index) => (
          <span key={index} className="legendary-tab__column-mark" />
        ))}
      </div>
    </div>
  );
});

/**
 * Guitar tab of a legendary solo fragment.
 *
 * The fragment is written on a sixteenth-note grid, so the rhythm of the
 * original transcription stays readable. The tab of a long solo is much wider
 * than the screen, so it follows the playhead while the solo plays.
 */
const LegendaryTab: React.FC<LegendaryTabProps> = ({
  notes,
  startBeat,
  endBeat,
  beatsPerBar,
  playheadBeat,
  showTechniques = true,
}) => {
  const { columns, cells, barColumns } = useMemo(() => {
    const span = Math.max(0.25, endBeat - startBeat);
    const count = Math.min(MAX_COLUMNS, Math.max(1, Math.ceil(span / STEP_BEATS)));
    const grid: TabCell[][] = Array.from({ length: 6 }, () => new Array(count).fill(undefined));
    const positions = derivePositions(notes);

    notes.forEach((note, index) => {
      const position = positions[index];
      if (!position) return;
      const column = Math.round((note.start - startBeat) / STEP_BEATS);
      if (column < 0 || column >= count) return;
      // A chord uses several strings of the same column, so the grid keeps
      // one note per string.
      const row = position.string - 1;
      if (grid[row][column]) return;
      grid[row][column] = { note, fret: position.fret };
    });

    const barColumns = new Set<number>();
    const barLength = STEP_BEATS * 4;
    for (let bar = 0; bar * barLength < span; bar += 1) {
      const column = Math.round((bar * beatsPerBar) / STEP_BEATS);
      if (column > 0 && column < count) barColumns.add(column);
    }

    return { columns: count, cells: grid, barColumns };
  }, [notes, startBeat, endBeat, beatsPerBar]);

  const playheadColumn =
    playheadBeat === undefined ? -1 : Math.round((playheadBeat - startBeat) / STEP_BEATS);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const manualScrollUntil = useRef(0);

  // Ручная прокрутка главнее автопрокрутки: если игрок сам повёл таблицу,
  // перехватывать управление не стоит.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const pause = () => {
      manualScrollUntil.current = Date.now() + MANUAL_SCROLL_PAUSE_MS;
    };
    container.addEventListener('wheel', pause, { passive: true });
    container.addEventListener('touchmove', pause, { passive: true });
    container.addEventListener('pointerdown', pause);
    return () => {
      container.removeEventListener('wheel', pause);
      container.removeEventListener('touchmove', pause);
      container.removeEventListener('pointerdown', pause);
    };
  }, []);

  // Табулатура едет за указателем: у длинного сола она шире экрана в
  // несколько раз, и без этого указатель просто уходит за край.
  useEffect(() => {
    if (playheadColumn < 0) return;
    const container = scrollRef.current;
    if (!container) return;
    if (Date.now() < manualScrollUntil.current) return;

    const cell = container.querySelector<HTMLElement>('.legendary-tab__cell');
    if (!cell) return;
    const cellRect = cell.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const cellWidth = cellRect.width;
    if (cellWidth <= 0) return;
    // Отступ первой колонки: подпись струны и зазор перед ячейками.
    const firstColumn = cellRect.left - containerRect.left + container.scrollLeft;
    const position = firstColumn + playheadColumn * cellWidth;

    const left = container.scrollLeft;
    const margin = cellWidth * 2;
    // Указатель держим в комфортной зоне окна: пока он в ней — таблицу не
    // трогаем, чтобы не дёргать её на каждом кадре.
    const zone = left + container.clientWidth * FOLLOW_ZONE;
    if (position >= left + margin && position <= zone) return;

    const target = Math.max(0, position - container.clientWidth * FOLLOW_RATIO);
    container.scrollTo({ left: target, behavior: 'smooth' });
  }, [playheadColumn]);

  // Новый фрагмент — таблица показывается с начала.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    container.scrollLeft = 0;
  }, [notes]);

  return (
    <div className="legendary-tab" role="group" aria-label="Guitar tab" ref={scrollRef}>
      <div className="legendary-tab__rows">
        {playheadColumn >= 0 ? (
          <span
            className="legendary-tab__playhead"
            style={{ '--playhead-column': playheadColumn } as React.CSSProperties}
          />
        ) : null}
        {cells.map((row, rowIndex) => (
          <TabRow
            key={STRING_NAMES[rowIndex]}
            name={STRING_NAMES[rowIndex]}
            row={row}
            barColumns={barColumns}
            showTechniques={showTechniques}
          />
        ))}
      </div>
      <TabScale columns={columns} />
    </div>
  );
};

export default LegendaryTab;
