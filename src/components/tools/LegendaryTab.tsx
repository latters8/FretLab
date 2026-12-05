import { useMemo } from 'react';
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

/**
 * Guitar tab of a legendary solo fragment.
 *
 * The fragment is written on a sixteenth-note grid, so the rhythm of the
 * original transcription stays readable.
 */
const LegendaryTab: React.FC<LegendaryTabProps> = ({
  notes,
  startBeat,
  endBeat,
  beatsPerBar,
  playheadBeat,
  showTechniques = true,
}) => {
  const { columns, cells, barLines } = useMemo(() => {
    const span = Math.max(0.25, endBeat - startBeat);
    const count = Math.min(96, Math.max(1, Math.ceil(span / STEP_BEATS)));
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

    const barMarks: number[] = [];
    const barLength = STEP_BEATS * 4;
    for (let bar = 0; bar * barLength < span; bar++) {
      const column = Math.round((bar * beatsPerBar) / STEP_BEATS);
      if (column > 0 && column < count) barMarks.push(column);
    }

    return { columns: count, cells: grid, barLines: barMarks };
  }, [notes, startBeat, endBeat, beatsPerBar]);

  const playheadColumn =
    playheadBeat === undefined ? -1 : Math.round((playheadBeat - startBeat) / STEP_BEATS);

  return (
    <div className="legendary-tab" role="group" aria-label="Guitar tab">
      {cells.map((row, rowIndex) => (
        <div className="legendary-tab__row" key={rowIndex}>
          <span className="legendary-tab__string" aria-hidden="true">
            {STRING_NAMES[rowIndex]}
          </span>
          <div className="legendary-tab__cells">
            {row.map((cell, columnIndex) => {
              const isPlayhead = columnIndex === playheadColumn;
              const isBar = barLines.includes(columnIndex);
              const note = cell?.note;
              const marks = note
                ? note.techniques
                    .map((technique) => TECHNIQUE_MARK[technique])
                    .filter(Boolean)
                    .join('')
                : '';
              return (
                <span
                  key={columnIndex}
                  className={[
                    'legendary-tab__cell',
                    note ? 'legendary-tab__cell--filled' : '',
                    isPlayhead ? 'legendary-tab__cell--playhead' : '',
                    isBar ? 'legendary-tab__cell--bar' : '',
                  ].filter(Boolean).join(' ')}
                >
                  <span className="legendary-tab__fret">{cell ? cell.fret : ''}</span>
                  {showTechniques && marks ? <span className="legendary-tab__mark">{marks}</span> : null}
                </span>
              );
            })}
          </div>
        </div>
      ))}
      <div className="legendary-tab__scale" aria-hidden="true">
        <span className="legendary-tab__string" />
        <span className="legendary-tab__columns">
          {Array.from({ length: columns }, (_, index) => (
            <span key={index} className="legendary-tab__column-mark" />
          ))}
        </span>
      </div>
    </div>
  );
};

export default LegendaryTab;
