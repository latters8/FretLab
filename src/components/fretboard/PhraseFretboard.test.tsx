import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MelodyNote } from '../../engines/PhraseEchoEngine';
import PhraseFretboard, {
  PHRASE_STRING_GAUGES,
  PHRASE_STRING_LABELS,
  buildPhraseDots,
  phrasePositionKey,
  phraseStringRow,
} from './PhraseFretboard';

const makeNote = (partial: Partial<MelodyNote>): MelodyNote => ({
  pitch: 'A4',
  pitchClass: 'A',
  midi: 69,
  string: 5,
  fret: 5,
  durationBeats: 1,
  isRest: false,
  ...partial,
});

describe('phrase fretboard', () => {
  it('puts a dot on the string and the fret of the note', () => {
    const dots = buildPhraseDots([makeNote({ string: 5, fret: 5 })]);
    expect(dots.get(phrasePositionKey(5, 5))).toMatchObject({ count: 1, pitchClass: 'A' });
  });

  it('counts repeated notes in one position', () => {
    const dots = buildPhraseDots([
      makeNote({ string: 2, fret: 7 }),
      makeNote({ string: 2, fret: 7, pitch: 'E5', pitchClass: 'E' }),
    ]);
    expect(dots.get(phrasePositionKey(2, 7))).toMatchObject({ count: 2 });
    expect(dots.get(phrasePositionKey(2, 7))?.indexes).toEqual([0, 1]);
  });

  it('skips rests', () => {
    const dots = buildPhraseDots([
      makeNote({ isRest: true, pitch: '', pitchClass: '', string: -1, fret: -1 }),
    ]);
    expect(dots.size).toBe(0);
  });

  it('keeps the lowest string on the bottom row, like on a real guitar', () => {
    expect(phraseStringRow(0)).toBe(PHRASE_STRING_LABELS.length - 1);
    expect(phraseStringRow(5)).toBe(0);
  });

  it('draws the notes and marks the playing one', () => {
    const markup = renderToStaticMarkup(
      <PhraseFretboard
        notes={[makeNote({ string: 5, fret: 5, pitchClass: 'A' }), makeNote({ string: 1, fret: 9, pitch: 'E5', pitchClass: 'E' })]}
        activeIndex={1}
      />,
    );
    expect(markup).toContain('>A<');
    expect(markup).toContain('>E<');
    expect(markup).toContain('phrase-fretboard__fret--active');
  });

  it('renders nothing for an empty phrase', () => {
    expect(renderToStaticMarkup(<PhraseFretboard notes={[]} />)).toBe('');
  });

  it('draws the strings with a real gauge: thicker at the bottom', () => {
    const markup = renderToStaticMarkup(
      <PhraseFretboard notes={[makeNote({ string: 5, fret: 5 })]} />,
    );
    expect(markup).toContain('height:1.2px');
    expect(markup).toContain('height:5.4px');
    expect(PHRASE_STRING_GAUGES[0]).toBeLessThan(PHRASE_STRING_GAUGES[5]);
  });
});
