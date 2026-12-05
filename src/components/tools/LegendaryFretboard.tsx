import { useMemo } from 'react';
import type React from 'react';
import { derivePositions, MAX_FRET, STRING_NAMES } from '../../music/legendary/positions.ts';
import type { LegendaryNote } from '../../music/legendary/types.ts';
import './LegendarySolos.css';

interface LegendaryFretboardProps {
  /** Notes that are shown on the grid. */
  notes: LegendaryNote[];
  /** Pitches that sound right now. */
  activePitches?: number[];
  /** Hide the fret numbers to keep the grid compact. */
  compact?: boolean;
}

/**
 * Fretboard of the legendary solo section.
 *
 * It shows the notes of the selected fragment on the fingerboard, so the
 * player can see where the solo sits on the neck.
 */
const LegendaryFretboard: React.FC<LegendaryFretboardProps> = ({
  notes,
  activePitches = [],
  compact = false,
}) => {
  const active = useMemo(() => new Set(activePitches), [activePitches]);

  const grid = useMemo(() => {
    const map = new Map<string, { fret: number; pitch: number; count: number }>();
    const positions = derivePositions(notes);
    notes.forEach((note, index) => {
      const position = positions[index];
      if (!position) return;
      const key = `${position.string}:${position.fret}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { fret: position.fret, pitch: note.pitch, count: 1 });
      }
    });
    return map;
  }, [notes]);

  const frets = useMemo(() => Array.from({ length: MAX_FRET }, (_, index) => index + 1), []);

  return (
    <div className={`legendary-fretboard${compact ? ' legendary-fretboard--compact' : ''}`}>
      {STRING_NAMES.map((name, stringIndex) => (
        <div className="legendary-fretboard__row" key={name}>
          <span className="legendary-fretboard__string" aria-hidden="true">
            {name}
          </span>
          <div className="legendary-fretboard__cells">
            {frets.map((fret) => {
              const cell = grid.get(`${stringIndex + 1}:${fret}`);
              const isActive = cell ? active.has(cell.pitch) : false;
              return (
                <span
                  key={fret}
                  className={[
                    'legendary-fretboard__cell',
                    cell ? 'legendary-fretboard__cell--used' : '',
                    isActive ? 'legendary-fretboard__cell--active' : '',
                  ].filter(Boolean).join(' ')}
                >
                  {cell && !compact ? <span className="legendary-fretboard__fret">{cell.fret}</span> : null}
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};

export default LegendaryFretboard;
