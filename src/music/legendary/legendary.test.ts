import { describe, expect, it } from 'vitest';
import { extractMidiNotes, parseMidiFile, readMidiTiming } from './smf.ts';
import { parseMusicXml } from './musicXml.ts';
import { parseGpif } from './gpif.ts';
import { parseXml } from './xml.ts';
import { readZipEntries, readZipFile } from './zip.ts';
import { compactSolo, extractLicks, unpackSolo, type PackedSolo } from './library.ts';
import { importEgSolo } from './egSolo.ts';
import { pitchToPosition, positionToPitch, transposeToTonic } from './positions.ts';
import type { LegendaryNote, LegendarySolo } from './types.ts';

// --------------------------------------------------------------------------
// helpers
// --------------------------------------------------------------------------

function varLen(value: number): number[] {
  const bytes = [value & 0x7f];
  let rest = Math.floor(value / 128);
  while (rest > 0) {
    bytes.unshift((rest & 0x7f) | 0x80);
    rest = Math.floor(rest / 128);
  }
  return bytes;
}

function u32(value: number): number[] {
  return [(value >> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

/** Little endian, as ZIP uses. */
function u32le(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff];
}

function u16(value: number): number[] {
  return [(value >> 8) & 0xff, value & 0xff];
}

/** Little endian, as ZIP uses. */
function u16le(value: number): number[] {
  return [value & 0xff, (value >> 8) & 0xff];
}

/** Build a small Standard MIDI file with one track. */
function buildMidi(trackEvents: number[], division = 480): Uint8Array {
  const header = [
    0x4d, 0x54, 0x68, 0x64, // MThd
    ...u32(6),
    ...u16(0), // format
    ...u16(1), // one track
    ...u16(division),
  ];
  const track = [0x4d, 0x54, 0x72, 0x6b, ...u32(trackEvents.length), ...trackEvents];
  return new Uint8Array([...header, ...track]);
}

const TEMPO_120 = [0x00, 0xff, 0x51, 0x03, 0x07, 0xa1, 0x20];

// --------------------------------------------------------------------------
// Standard MIDI file
// --------------------------------------------------------------------------

describe('parseMidiFile', () => {
  const events = [
    ...TEMPO_120,
    0x00, 0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08, // 4/4
    0x00, 0x90, 0x45, 0x64, // note on E4
    ...varLen(480), 0x80, 0x45, 0x40, // note off after a quarter
    0x00, 0x90, 0x4a, 0x64, // note on D#4
    ...varLen(480), 0x80, 0x4a, 0x40,
    0x00, 0xff, 0x2f, 0x00,
  ];

  it('reads the header of a MIDI file', () => {
    const file = parseMidiFile(buildMidi(events));
    expect(file.format).toBe(0);
    expect(file.trackCount).toBe(1);
    expect(file.division).toBe(480);
  });

  it('reads tempo, meter and key', () => {
    const file = parseMidiFile(buildMidi(events));
    const timing = readMidiTiming(file);
    expect(timing.bpm).toBe(120);
    expect(timing.timeSignature).toEqual({ beats: 4, unit: 4 });
  });

  it('turns note on/off pairs into beats', () => {
    const file = parseMidiFile(buildMidi(events));
    const timing = readMidiTiming(file);
    const notes = extractMidiNotes(file, timing);
    expect(notes).toHaveLength(2);
    expect(notes[0].pitch).toBe(69);
    expect(notes[0].start).toBe(0);
    expect(notes[0].duration).toBeCloseTo(1, 5);
    expect(notes[1].pitch).toBe(74);
    expect(notes[1].start).toBeCloseTo(1, 5);
  });

  it('rejects a file that is not a MIDI file', () => {
    expect(() => parseMidiFile(new Uint8Array([1, 2, 3, 4]))).toThrow();
  });
});

// --------------------------------------------------------------------------
// MusicXML
// --------------------------------------------------------------------------

const MUSIC_XML = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <part-list>
    <score-part id="P1">
      <part-name>Guitar</part-name>
      <midi-instrument id="P1-I1"><midi-channel>26</midi-channel></midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>480</divisions>
        <key><fifths>-3</fifths><mode>minor</mode></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <staff-details>
          <staff-tuning>
            <string number="1">E4</string><string number="2">B3</string><string number="3">G3</string>
            <string number="4">D3</string><string number="5">A2</string><string number="6">E2</string>
          </staff-tuning>
        </staff-details>
      </attributes>
      <direction placement="above"><sound tempo="96"/></direction>
      <note>
        <pitch><step>E</step><octave>4</octave></pitch>
        <duration>480</duration><voice>1</voice><type>quarter</type>
        <notations><technical><string>1</string><fret>0</fret></technical></notations>
      </note>
      <note>
        <pitch><step>G</step><octave>4</octave></pitch>
        <duration>480</duration><voice>1</voice><type>quarter</type>
        <notations><technical><string>1</string><fret>3</fret></technical></notations>
      </note>
      <note>
        <pitch><step>A</step><octave>4</octave></pitch>
        <duration>480</duration><voice>1</voice><type>quarter</type><tie type="stop"/>
        <notations><tied type="stop"/><technical><string>1</string><fret>5</fret></technical></notations>
      </note>
      <note><rest/><duration>480</duration><voice>1</voice><type>quarter</type></note>
    </measure>
  </part>
</score-partwise>`;

describe('parseMusicXml', () => {
  const parsed = parseMusicXml(MUSIC_XML);

  it('reads tempo, meter and key', () => {
    expect(parsed).not.toBeNull();
    expect(parsed?.tempo).toBe(96);
    expect(parsed?.timeSignature).toEqual([4, 4]);
    expect(parsed?.key).toEqual({ fifths: -3, mode: 'minor' });
  });

  it('reads pitch, duration, string and fret', () => {
    const notes = parsed?.notes ?? [];
    expect(notes).toHaveLength(3);
    expect(notes[0].pitch).toBe(64);
    expect(notes[0].duration).toBe(1);
    expect(notes[0].string).toBe(1);
    expect(notes[0].fret).toBe(0);
    expect(notes[2].fret).toBe(5);
    expect(notes[2].tieStop).toBe(true);
  });

  it('keeps the rests out of the note list but in the timeline', () => {
    expect(parsed?.notes[2].start).toBe(2);
    expect(parsed?.totalBeats).toBe(4);
  });

  it('returns null for an empty document', () => {
    expect(parseMusicXml('')).toBeNull();
  });
});

// --------------------------------------------------------------------------
// XML reader
// --------------------------------------------------------------------------

describe('parseXml', () => {
  it('reads elements, attributes and text', () => {
    const root = parseXml('<a x="1"><b>hello</b><c/></a>');
    expect(root?.name).toBe('a');
    expect(root?.attributes.x).toBe('1');
    expect(root?.children).toHaveLength(2);
    expect(root?.children[0].text.trim()).toBe('hello');
  });

  it('decodes entities', () => {
    const root = parseXml('<a>Tom &amp; Jerry</a>');
    expect(root?.text.trim()).toBe('Tom & Jerry');
  });
});

// --------------------------------------------------------------------------
// Guitar Pro (GPIF)
// --------------------------------------------------------------------------

const GPIF = `<?xml version="1.0" encoding="utf-8"?>
<GPIF>
<GPVersion>8.1.4</GPVersion>
<Score>
  <Title><![CDATA[Test Solo]]></Title>
  <SubTitle><![CDATA[Guitar Solo as Performed by Test Player]]></SubTitle>
  <Artist><![CDATA[Test Band]]></Artist>
  <Copyright><![CDATA[2025 Session Solos / JTal Guitars]]></Copyright>
  <Tabber><![CDATA[John Talman]]></Tabber>
</Score>
<MasterTrack>
  <Tracks>0</Tracks>
  <Automations>
    <Automation><Type>Tempo</Type><Bar>0</Bar><Position>0</Position><Value>120 2</Value></Automation>
  </Automations>
</MasterTrack>
<MasterBars>
  <MasterBar><Key><AccidentalCount>-1</AccidentalCount><Mode>Minor</Mode></Key><Time>4/4</Time><Bars>0</Bars></MasterBar>
</MasterBars>
<Bars><Bar id="0"><Clef>G2</Clef><Voices>0 -1 -1 -1</Voices></Bar></Bars>
<Voices><Voice id="0"><Beats>0 1 2</Beats></Voice></Voices>
<Beats>
  <Beat id="0"><Rhythm ref="0"/><Notes>0</Notes></Beat>
  <Beat id="1"><Rhythm ref="1"/><Notes>1</Notes></Beat>
  <Beat id="2"><Rhythm ref="2"/><Notes>2</Notes></Beat>
</Beats>
<Rhythms>
  <Rhythm id="0"><NoteValue>Quarter</NoteValue></Rhythm>
  <Rhythm id="1"><NoteValue>Eighth</NoteValue></Rhythm>
  <Rhythm id="2"><NoteValue>Quarter</NoteValue></Rhythm>
</Rhythms>
<Notes>
  <Note id="0">
    <Vibrato>Slight</Vibrato><LetRing/>
    <Properties>
      <Property name="Midi"><Number>69</Number></Property>
      <Property name="Fret"><Fret>0</Fret></Property>
      <Property name="String"><String>1</String></Property>
      <Property name="Slide"><Flags>1</Flags></Property>
    </Properties>
  </Note>
  <Note id="1">
    <Properties>
      <Property name="Midi"><Number>71</Number></Property>
      <Property name="Fret"><Fret>2</Fret></Property>
      <Property name="String"><String>1</String></Property>
      <Property name="Bended"><Enable/></Property>
      <Property name="HopoOrigin"><Enable/></Property>
      <Property name="PalmMuted"><Enable/></Property>
    </Properties>
  </Note>
  <Note id="2">
    <Tie origin="true" destination="false"/>
    <Properties>
      <Property name="Midi"><Number>69</Number></Property>
      <Property name="Fret"><Fret>0</Fret></Property>
      <Property name="String"><String>1</String></Property>
      <Property name="Tapped"><Enable/></Property>
    </Properties>
  </Note>
</Notes>
</GPIF>`;

/** Собрать минимальный GPIF с заданными нотами (строки — в нумерации Guitar Pro). */
function buildGpif(notes: { midi: number; string: number; fret: number }[]): string {
  const beats = notes
    .map((_, index) => `<Beat id="${index}"><Rhythm ref="${index}"/><Notes>${index}</Notes></Beat>`)
    .join('');
  const rhythms = notes
    .map((_, index) => `<Rhythm id="${index}"><NoteValue>Eighth</NoteValue></Rhythm>`)
    .join('');
  const noteXml = notes
    .map(
      (note, index) =>
        `<Note id="${index}"><Properties>` +
        `<Property name="Midi"><Number>${note.midi}</Number></Property>` +
        `<Property name="Fret"><Fret>${note.fret}</Fret></Property>` +
        `<Property name="String"><String>${note.string}</String></Property>` +
        `</Properties></Note>`,
    )
    .join('');
  return `<?xml version="1.0" encoding="utf-8"?>
<GPIF>
<Score><Title><![CDATA[Tab]]></Title></Score>
<MasterTrack>
  <Tracks>0</Tracks>
  <Automations><Automation><Type>Tempo</Type><Bar>0</Bar><Position>0</Position><Value>120 2</Value></Automation></Automations>
</MasterTrack>
<MasterBars><MasterBar><Time>4/4</Time><Bars>0</Bars></MasterBar></MasterBars>
<Bars><Bar id="0"><Clef>G2</Clef><Voices>0 -1 -1 -1</Voices></Bar></Bars>
<Voices><Voice id="0"><Beats>${notes.map((_, index) => index).join(' ')}</Beats></Voice></Voices>
<Beats>${beats}</Beats>
<Rhythms>${rhythms}</Rhythms>
<Notes>${noteXml}</Notes>
</GPIF>`;
}

describe('parseGpif', () => {
  const parsed = parseGpif(GPIF);

  it('reads the header of the score', () => {
    expect(parsed?.title).toBe('Test Solo');
    expect(parsed?.artist).toBe('Test Band');
    expect(parsed?.tabber).toBe('John Talman');
    expect(parsed?.tempo).toBe(120);
    expect(parsed?.timeSignature).toEqual([4, 4]);
    expect(parsed?.key).toEqual({ fifths: -1, mode: 'minor' });
  });

  it('keeps pitch, string and fret of every note', () => {
    const notes = parsed?.notes ?? [];
    expect(notes).toHaveLength(3);
    expect(notes[0].pitch).toBe(69);
    // Guitar Pro нумерует струны снизу (1 = A2), приложение — сверху (1 = E4).
    expect(notes[0].string).toBe(5);
    expect(notes[0].fret).toBe(0);
  });

  it('maps the Guitar Pro technique marks', () => {
    const notes = parsed?.notes ?? [];
    expect(notes[0].techniques).toContain('vibrato');
    expect(notes[0].techniques).toContain('let-ring');
    expect(notes[0].techniques).toContain('slide');
    expect(notes[1].techniques).toContain('bend');
    expect(notes[1].techniques).toContain('hammer-on');
    expect(notes[1].techniques).toContain('palm-mute');
    expect(notes[2].techniques).toContain('tap');
  });

  it('places the notes on the bar grid', () => {
    const notes = parsed?.notes ?? [];
    expect(notes[0].start).toBeCloseTo(0, 5);
    expect(notes[1].start).toBeCloseTo(1, 5);
    expect(notes[2].start).toBeCloseTo(1.5, 5);
  });

  it('returns null when the score has no title', () => {
    expect(parseGpif('<GPIF></GPIF>')).toBeNull();
  });

  it('translates the Guitar Pro string numbering to the app numbering', () => {
    // В нумерации Guitar Pro: 0 = низкая E, 1 = A2, 2 = D3, 3 = G3, 4 = B3, 5 = E4.
    const tab = buildGpif([
      { midi: 40, string: 0, fret: 0 },
      { midi: 45, string: 1, fret: 0 },
      { midi: 50, string: 2, fret: 0 },
      { midi: 55, string: 3, fret: 0 },
      { midi: 59, string: 4, fret: 0 },
      { midi: 64, string: 5, fret: 0 },
    ]);
    const notes = parseGpif(tab)?.notes ?? [];
    expect(notes.map((note) => note.string)).toEqual([6, 5, 4, 3, 2, 1]);
  });

  it('keeps the sounding pitch when the tab is written in a lower tuning', () => {
    // Таб на тон ниже: вместо A2 открытая G2, нота на третьем ладу звучит как G#2.
    const tab = buildGpif([{ midi: 46, string: 1, fret: 3 }]);
    const notes = parseGpif(tab)?.notes ?? [];
    expect(notes[0].pitch).toBe(46);
    expect(notes[0].string).toBe(5);
    expect(notes[0].fret).toBe(1);
  });

  it('ignores an impossible tuning offset', () => {
    // Данные, где лад и высота не сходятся ни с одной настройкой, не трогаются.
    const tab = buildGpif([{ midi: 69, string: 1, fret: 0 }]);
    const notes = parseGpif(tab)?.notes ?? [];
    expect(notes[0].fret).toBe(0);
    expect(notes[0].pitch).toBe(69);
  });
});

// --------------------------------------------------------------------------
// ZIP reader
// --------------------------------------------------------------------------

/** Build a stored (uncompressed) ZIP archive with one file. */
function buildZip(name: string, content: string): Uint8Array {
  const nameBytes = Array.from(new TextEncoder().encode(name));
  const data = Array.from(new TextEncoder().encode(content));
  const crc = 0;

  const localHeader = [
    0x50, 0x4b, 0x03, 0x04,
    ...u16le(20), ...u16le(0), ...u16le(0),
    ...u16le(0), ...u16le(0),
    ...u32le(crc), ...u32le(data.length), ...u32le(data.length),
    ...u16le(nameBytes.length), ...u16le(0),
  ];
  const centralHeader = [
    0x50, 0x4b, 0x01, 0x02,
    ...u16le(20), ...u16le(20), ...u16le(0), ...u16le(0),
    ...u16le(0), ...u16le(0),
    ...u32le(crc), ...u32le(data.length), ...u32le(data.length),
    ...u16le(nameBytes.length), ...u16le(0), ...u16le(0), ...u16le(0), ...u16le(0),
    ...u32le(0), ...u32le(0),
  ];
  const offset = localHeader.length + nameBytes.length + data.length;
  const eocd = [
    0x50, 0x4b, 0x05, 0x06,
    ...u16le(0), ...u16le(0), ...u16le(1), ...u16le(1),
    ...u32le(centralHeader.length + nameBytes.length),
    ...u32le(offset),
    ...u16le(0),
  ];
  return new Uint8Array([
    ...localHeader, ...nameBytes, ...data,
    ...centralHeader, ...nameBytes,
    ...eocd,
  ]);
}

describe('readZipEntries', () => {
  it('lists the files of the archive', () => {
    const zip = buildZip('Content/score.gpif', '<GPIF/>');
    const entries = readZipEntries(zip);
    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe('Content/score.gpif');
  });

  it('reads the content of a file', async () => {
    const zip = buildZip('Content/score.gpif', '<GPIF/>');
    const data = await readZipFile(zip, 'Content/score.gpif');
    expect(new TextDecoder().decode(data)).toBe('<GPIF/>');
  });

  it('returns null for a missing file', async () => {
    const zip = buildZip('a.txt', 'hello');
    expect(await readZipFile(zip, 'b.txt')).toBeNull();
  });

  it('rejects a file that is not an archive', () => {
    expect(() => readZipEntries(new Uint8Array([1, 2, 3, 4]))).toThrow();
  });
});

// --------------------------------------------------------------------------
// library
// --------------------------------------------------------------------------

const SOLO: LegendarySolo = {
  id: 'test-solo',
  title: 'Test Solo',
  artist: 'Test Player',
  source: 'eg-solo',
  tempo: 120,
  timeSignature: [4, 4],
  durationBeats: 16,
  totalBars: 4,
  notes: [
    { pitch: 64, start: 0, duration: 1, gate: 1, techniques: [] },
    { pitch: 67, start: 1, duration: 1, gate: 1, techniques: ['bend'] },
    { pitch: 69, start: 2, duration: 2, gate: 2, techniques: [] },
    { pitch: 72, start: 4, duration: 1, gate: 1, techniques: ['slide'] },
    { pitch: 74, start: 5, duration: 1, gate: 1, techniques: [] },
    { pitch: 76, start: 6, duration: 2, gate: 2, techniques: [] },
  ],
  phrases: [{ index: 0, start: 0, end: 8 }],
  techniques: ['bend', 'slide'],
};

describe('library', () => {
  it('packs and unpacks a solo without losing data', () => {
    const packed: PackedSolo = compactSolo(SOLO);
    const restored = unpackSolo(packed);
    expect(restored.notes).toHaveLength(SOLO.notes.length);
    expect(restored.notes[1].techniques).toEqual(['bend']);
    expect(restored.notes[0].start).toBe(0);
    expect(restored.tempo).toBe(120);
    expect(restored.phrases).toHaveLength(1);
  });

  it('cuts four-bar phrases out of a solo and keeps the rhythm', () => {
    const licks = extractLicks(SOLO, { bars: 4, minNotes: 3 });
    expect(licks.length).toBeGreaterThan(0);
    const lick = licks[0];
    expect(lick.bars).toBe(4);
    expect(lick.notes[0].start).toBe(0);
    // The rhythm of the original notes is preserved.
    const first = lick.notes.find((note) => note.pitch === 69);
    expect(first?.duration).toBe(2);
  });

  it('moves the phrase start to zero', () => {
    const licks = extractLicks(SOLO, { bars: 2, minNotes: 2 });
    const shifted = licks.find((lick) => lick.notes[0].start === 0 && lick.notes.length > 2);
    expect(shifted).toBeDefined();
  });
});

// --------------------------------------------------------------------------
// positions
// --------------------------------------------------------------------------

describe('positions', () => {
  it('finds a playable position for a pitch', () => {
    expect(pitchToPosition(64)).toEqual({ string: 1, fret: 0 });
    expect(pitchToPosition(69)).toEqual({ string: 1, fret: 5 });
  });

  it('has no position for a pitch outside the guitar range', () => {
    expect(pitchToPosition(20)).toBeNull();
    expect(pitchToPosition(110)).toBeNull();
  });

  it('round-trips a position', () => {
    const position = pitchToPosition(71)!;
    expect(positionToPitch(position.string, position.fret)).toBe(71);
  });

  it('transposes the phrase so that its lowest note sits on the root', () => {
    const notes: LegendaryNote[] = [
      { pitch: 64, start: 0, duration: 1, gate: 1, techniques: [] },
      { pitch: 67, start: 1, duration: 1, gate: 1, techniques: [] },
    ];
    const shifted = transposeToTonic(notes, 9);
    expect(shifted[0].pitch % 12).toBe(9);
    expect(shifted[1].pitch - shifted[0].pitch).toBe(3);
  });
});

// --------------------------------------------------------------------------
// EG-Solo importer
// --------------------------------------------------------------------------

/** Note MIDI: four notes on the beats 0, 1, 2 and 3, 120 BPM, 4/4. */
const EG_NOTE_MIDI = buildMidi([
  ...TEMPO_120,
  0x00, 0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08, // 4/4
  0x00, 0x90, 0x3c, 0x64, // C4
  ...varLen(480), 0x80, 0x3c, 0x40,
  0x00, 0x90, 0x3e, 0x64, // D4
  ...varLen(480), 0x80, 0x3e, 0x40,
  0x00, 0x90, 0x40, 0x64, // E4
  ...varLen(480), 0x80, 0x40, 0x40,
  0x00, 0x90, 0x41, 0x64, // F4
  ...varLen(960), 0x80, 0x41, 0x40,
]);

/**
 * Technique MIDI: the pitch of an event is the technique code plus 36.
 * A bend on the first note, a slide on the second, a tap on the fourth and a
 * vibrato that has no note to belong to.
 */
const EG_TECHNIQUE_MIDI = buildMidi([
  ...TEMPO_120,
  0x00, 0x90, 0x26, 0x64, // 38 = bend, on the beat 0
  ...varLen(480), 0x80, 0x26, 0x40,
  0x00, 0x90, 0x25, 0x64, // 37 = slide, on the beat 1
  ...varLen(480), 0x80, 0x25, 0x40,
  ...varLen(480), 0x90, 0x2c, 0x64, // 44 = tap, on the beat 3
  ...varLen(480), 0x80, 0x2c, 0x40,
  0x00, 0x90, 0x27, 0x64, // 39 = vibrato, no note starts here
  ...varLen(480), 0x80, 0x27, 0x40,
]);

describe('importEgSolo', () => {
  const PHRASE_TABLE = [
    'index\tstart\tend\ttechnique\tphrase',
    '0\t0\t0.5\tnormal\tbegin',
    '1\t0.5\t1.0\tnormal\tmiddle',
    '2\t1.0\t2.0\ttrill\tend',
    '3\t2.0\t2.5\tbend\tbegin',
  ].join('\n');

  it('reads the notes, the tempo and the meter of a clip', () => {
    const result = importEgSolo({
      id: 'eg-test',
      noteMidi: EG_NOTE_MIDI,
      techniqueMidi: EG_TECHNIQUE_MIDI,
      phraseTable: PHRASE_TABLE,
    });
    expect(result).not.toBeNull();
    const solo = result!.solo;
    expect(solo.notes).toHaveLength(4);
    expect(solo.notes[0].pitch).toBe(60);
    expect(solo.notes[0].start).toBe(0);
    expect(solo.notes[3].duration).toBe(2);
    expect(solo.tempo).toBe(120);
    expect(solo.timeSignature).toEqual([4, 4]);
    expect(solo.durationBeats).toBe(5);
  });

  it('attaches a technique only to a note with the same onset', () => {
    const result = importEgSolo({
      id: 'eg-test',
      noteMidi: EG_NOTE_MIDI,
      techniqueMidi: EG_TECHNIQUE_MIDI,
      phraseTable: PHRASE_TABLE,
    });
    const solo = result!.solo;
    expect(solo.notes[0].techniques).toEqual(['bend']);
    expect(solo.notes[1].techniques).toEqual(['slide']);
    expect(solo.notes[2].techniques).toEqual([]);
    expect(solo.notes[3].techniques).toEqual(['tap']);
    expect(result!.techniqueEvents).toBe(4);
    expect(result!.unattributedTechniques).toBe(1);
  });

  it('reads the phrase boundaries from the phrase table', () => {
    const result = importEgSolo({
      id: 'eg-test',
      noteMidi: EG_NOTE_MIDI,
      techniqueMidi: EG_TECHNIQUE_MIDI,
      phraseTable: PHRASE_TABLE,
    });
    const phrases = result!.solo.phrases;
    expect(phrases).toHaveLength(2);
    expect(phrases[0].start).toBe(0);
    expect(phrases[0].end).toBe(4);
    expect(phrases[1].start).toBe(4);
    expect(phrases[1].end).toBe(5);
  });

  it('reads the phrase table by its column names, not by position', () => {
    const reordered = [
      'phrase\tend\tindex\tstart\ttechnique',
      'begin\t0.5\t0\t0\tnormal',
      'middle\t1.0\t1\t0.5\tnormal',
      'end\t2.0\t2\t1.0\ttrill',
    ].join('\n');
    const result = importEgSolo({
      id: 'eg-test',
      noteMidi: EG_NOTE_MIDI,
      techniqueMidi: EG_TECHNIQUE_MIDI,
      phraseTable: reordered,
    });
    expect(result!.solo.phrases).toHaveLength(1);
    expect(result!.solo.phrases[0].start).toBe(0);
    expect(result!.solo.phrases[0].end).toBe(4);
  });

  it('reads the phrase table with an unnamed index column', () => {
    // The real EG-Solo tables start with an index cell that has no name.
    const unnamedIndex = [
      '\tstart\tend\ttechnique\tphrase',
      '0\t0\t0.5\tnormal\tbegin',
      '1\t0.5\t1.0\tnormal\tmiddle',
      '2\t1.0\t2.0\ttrill\tend',
    ].join('\n');
    const result = importEgSolo({
      id: 'eg-test',
      noteMidi: EG_NOTE_MIDI,
      techniqueMidi: EG_TECHNIQUE_MIDI,
      phraseTable: unnamedIndex,
    });
    expect(result!.solo.phrases).toHaveLength(1);
    expect(result!.solo.phrases[0].start).toBe(0);
    expect(result!.solo.phrases[0].end).toBe(4);
  });
});
