import { describe, expect, it } from 'vitest';
import {
  bassMidiPitch,
  chordMidiPitch,
  exportArrangementToMidi,
  type MidiExportData,
} from './browserMidi';

const SOLO: MidiExportData = {
  bars: 1,
  totalBeats: 4,
  chords: [{ name: 'Em', notes: ['E', 'G', 'B'], beatStart: 0, durationBeats: 4 }],
  notes: [{ fret: 12, string: 5, beatStart: 0, beatDuration: 1, velocity: 0.8 }],
};

const NO_PARTS = { bass: [], drums: [] };

/** Все высоты, с которых начинаются ноты «on» в файле. */
function noteOnPitches(file: Uint8Array): number[] {
  const pitches: number[] = [];
  for (let index = 0; index < file.length - 1; index++) {
    if ((file[index] & 0xf0) === 0x90) pitches.push(file[index + 1]);
  }
  return pitches;
}

describe('экспорт в MIDI', () => {
  it('пишет темп: без него файл играет на 120 BPM', () => {
    const file = exportArrangementToMidi(
      SOLO,
      NO_PARTS,
      { melody: true, chords: false, bass: false, drums: false },
      96,
    );

    // Событие темпа: FF 51 03, затем микросекунды в долю.
    const micros = Math.round(60000000 / 96);
    const tempoBytes = [(micros >> 16) & 0xff, (micros >> 8) & 0xff, micros & 0xff];
    expect(Array.from(file).join(',')).toContain([0xff, 0x51, 0x03, ...tempoBytes].join(','));
  });

  it('бас звучит на октаву выше, чем назван по струне', () => {
    // Бас назван по струне («E1» — первая струна), а играет E2.
    expect(bassMidiPitch('E1')).toBe(40);
    expect(bassMidiPitch('G1')).toBe(43);
    expect(bassMidiPitch('B1')).toBe(47);
    expect(bassMidiPitch('C1')).toBe(36);

    const file = exportArrangementToMidi(
      SOLO,
      { bass: [{ pitch: 'E1', beatStart: 0, durationBeats: 2 }], drums: [] },
      { melody: false, chords: false, bass: true, drums: false },
      120,
    );
    expect(noteOnPitches(file)).toContain(40);
  });

  it('аккорды идут от третьей октавы — как на сайте', () => {
    expect(chordMidiPitch('C')).toBe(48);
    expect(chordMidiPitch('E')).toBe(52);
    expect(chordMidiPitch('G')).toBe(55);
    expect(chordMidiPitch('H')).toBeNull();

    const file = exportArrangementToMidi(
      SOLO,
      NO_PARTS,
      { melody: false, chords: true, bass: false, drums: false },
      120,
    );
    const pitches = noteOnPitches(file);
    expect(pitches).toContain(52);
    expect(pitches).toContain(55);
  });

  it('мелодия сохраняет высоты грифа', () => {
    const file = exportArrangementToMidi(
      SOLO,
      NO_PARTS,
      { melody: true, chords: false, bass: false, drums: false },
      120,
    );
    // Струна 5 (нижняя E = 40) + 12 ладов = E3 = 52.
    expect(noteOnPitches(file)).toContain(52);
  });

  it('дорожки собираются в один файл и называются своими именами', () => {
    const file = exportArrangementToMidi(
      SOLO,
      { bass: [{ pitch: 'E1', beatStart: 0, durationBeats: 2 }], drums: [{ hit: 'kick', beatStart: 0 }] },
      { melody: true, chords: true, bass: true, drums: true },
      120,
    );

    const text = String.fromCharCode(...file);
    expect(text).toContain('Melody');
    expect(text).toContain('Chords');
    expect(text).toContain('Bass');
    expect(text).toContain('Drums');
    // Темп + четыре дорожки.
    expect((file[10] << 8) | file[11]).toBe(5);
  });
});
