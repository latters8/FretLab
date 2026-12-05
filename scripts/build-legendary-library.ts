/**
 * Builds the legendary solo library from the three allowed sources.
 *
 * The script is a one-off data tool — it is not part of the web app bundle.
 * It reads the downloaded source material and writes
 * `src/data/legendaryLibrary.json`, which the app loads lazily.
 *
 * Usage:
 *   node scripts/build-legendary-library.ts
 *
 * Environment overrides:
 *   LEGENDARY_SOURCE_A  folder with the Guitar Solo Classification MusicXML
 *   LEGENDARY_SOURCE_B  folder with the Session Solos .gp files
 *   LEGENDARY_SOURCE_C  folder with the EG-Solo export (note_midi, tech_midi, …)
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { importEgSolo } from '../src/music/legendary/egSolo.ts';
import { parseGpif } from '../src/music/legendary/gpif.ts';
import { parseMusicXml } from '../src/music/legendary/musicXml.ts';
import { readZipText } from '../src/music/legendary/zip.ts';
import { compactSolo, type PackedLibrary, type PackedSolo } from '../src/music/legendary/library.ts';
import type { ArticulationKind, LegendarySolo } from '../src/music/legendary/types.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');

const sourceA = process.env.LEGENDARY_SOURCE_A ?? 'D:/fretlab-sources/Guitar-Solo-Classification/MusicXML';
const sourceB = process.env.LEGENDARY_SOURCE_B ?? 'D:/fretlab-sources/session-solos-gp';
const sourceC = process.env.LEGENDARY_SOURCE_C ?? 'D:/fretlab-sources/EG_Solo';
const outputFile = resolve(repoRoot, 'src/data/legendaryLibrary.json');

const ARTIST_NAMES: Record<string, string> = {
  Clapton: 'Eric Clapton',
  Gilmour: 'David Gilmour',
  Hendrix: 'Jimi Hendrix',
  Knopfler: 'Mark Knopfler',
};

const EG_SOLO_TITLES: Record<string, string> = {
  '9_Bohemian': 'Bohemian Rhapsody',
  '10_Sweet_Home': 'Sweet Home Alabama',
  '50_1_Seven_Nation_Army': 'Seven Nation Army',
  '50_3_Parisienne_Walkways': 'Parisienne Walkways',
  '50_14_Smells_Like_Teen_Spirit': 'Smells Like Teen Spirit',
};

function listFiles(folder: string, extension: string): string[] {
  if (!existsSync(folder)) return [];
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry.toLowerCase().endsWith(extension)) out.push(full);
    }
  };
  walk(folder);
  return out.sort();
}

function prettifyTitle(fileName: string): string {
  return basename(fileName, '.xml')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function techniquesOf(solo: LegendarySolo): ArticulationKind[] {
  const set = new Set<ArticulationKind>();
  for (const note of solo.notes) for (const t of note.techniques) set.add(t);
  return [...set];
}

// ---------------------------------------------------------------------------
// Source A — Guitar Solo Classification (MusicXML)
// ---------------------------------------------------------------------------

function importSourceA(): { solos: LegendarySolo[]; skipped: string[] } {
  const solos: LegendarySolo[] = [];
  const skipped: string[] = [];

  for (const file of listFiles(sourceA, '.xml')) {
    const name = basename(file);
    if (name.toLowerCase() === 'badge.xml') {
      skipped.push(`${file} (not a solo)`);
      continue;
    }
    const xml = readFileSync(file, 'utf8');
    let parsed: ReturnType<typeof parseMusicXml>;
    try {
      parsed = parseMusicXml(xml);
    } catch (error) {
      skipped.push(`${file} (${(error as Error).message})`);
      continue;
    }
    if (!parsed || parsed.notes.length === 0) {
      skipped.push(`${file} (no notes)`);
      continue;
    }

    const artistFolder = basename(dirname(file));
    const notes = parsed.notes.map((note) => {
      const techniques: ArticulationKind[] = [];
      if (note.tieStop) techniques.push('legato');
      const result = {
        pitch: note.pitch,
        start: note.start,
        duration: note.duration,
        gate: note.duration,
        techniques,
      } as LegendarySolo['notes'][number];
      if (note.string !== undefined) result.string = note.string;
      if (note.fret !== undefined) result.fret = note.fret;
      return result;
    });

    const barLength = parsed.timeSignature[0] * (4 / parsed.timeSignature[1]);
    const phrases = parsed.sectionMarkers
      .map((measure) => ({
        index: 0,
        start: (measure - 1) * barLength,
        end: (measure - 1) * barLength + barLength,
      }))
      .filter((phrase) => phrase.start >= 0);

    const solo: LegendarySolo = {
      id: `gsc-${artistFolder.toLowerCase()}-${prettifyTitle(name).toLowerCase().replace(/\s+/g, '-')}`,
      title: prettifyTitle(name),
      artist: ARTIST_NAMES[artistFolder] ?? artistFolder,
      band: ARTIST_NAMES[artistFolder] ?? artistFolder,
      source: 'guitar-solo-classification',
      sourceFile: name,
      tempo: parsed.tempo,
      timeSignature: parsed.timeSignature,
      key: parsed.key,
      durationBeats: parsed.totalBeats,
      totalBars: Math.max(1, Math.round(parsed.totalBeats / barLength)),
      notes,
      phrases,
      techniques: techniquesOf({ notes } as LegendarySolo),
      license: 'No licence published with the dataset — free for study, ask the author before redistribution.',
      attribution: `Guitar Solo Classification (orchidas) — transcription of ${ARTIST_NAMES[artistFolder] ?? artistFolder}`,
    };
    solos.push(solo);
  }

  return { solos, skipped };
}

// ---------------------------------------------------------------------------
// Source B — Session Solos (Guitar Pro 7/8)
// ---------------------------------------------------------------------------

function guitaristFromSubtitle(subtitle: string | undefined): string | undefined {
  if (!subtitle) return undefined;
  const match = /\bby\s+(.+)$/i.exec(subtitle);
  return match ? match[1].trim() : undefined;
}

async function importSourceB(): Promise<{ solos: LegendarySolo[]; skipped: string[] }> {
  const solos: LegendarySolo[] = [];
  const skipped: string[] = [];

  for (const file of listFiles(sourceB, '.gp')) {
    const name = basename(file);
    let text: string | null = null;
    try {
      text = await readZipText(new Uint8Array(readFileSync(file)), 'Content/score.gpif');
    } catch (error) {
      skipped.push(`${name} (${(error as Error).message})`);
      continue;
    }
    if (!text) {
      skipped.push(`${name} (no score.gpif)`);
      continue;
    }
    const parsed = parseGpif(text);
    if (!parsed || parsed.notes.length === 0) {
      skipped.push(`${name} (no notes)`);
      continue;
    }

    const notes: LegendarySolo['notes'] = parsed.notes.map((note) => {
      const result = {
        pitch: note.pitch,
        start: note.start,
        duration: note.duration,
        gate: note.duration,
        techniques: note.techniques,
      } as LegendarySolo['notes'][number];
      if (note.string !== undefined) result.string = note.string;
      if (note.fret !== undefined) result.fret = note.fret;
      return result;
    });

    const barLength = parsed.timeSignature[0] * (4 / parsed.timeSignature[1]);
    const solo: LegendarySolo = {
      id: `ss-${prettifyTitle(name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      title: parsed.title,
      artist: guitaristFromSubtitle(parsed.subtitle),
      band: parsed.artist,
      source: 'session-solos',
      sourceFile: name,
      tempo: parsed.tempo,
      timeSignature: parsed.timeSignature,
      key: parsed.key,
      durationBeats: parsed.durationBeats,
      totalBars: Math.max(1, Math.round(parsed.durationBeats / barLength)),
      notes,
      phrases: [],
      techniques: techniquesOf({ notes } as LegendarySolo),
      license: '© Session Solos / JTal Guitars. Free download for personal study; redistribution is not permitted.',
      attribution: `Session Solos / JTal Guitars — hand transcription by ${parsed.tabber ?? 'John Talman'}`,
    };
    solos.push(solo);
  }

  return { solos, skipped };
}

// ---------------------------------------------------------------------------
// Source C — EG-Solo (MIDI + TSV)
// ---------------------------------------------------------------------------

function importSourceC(): { solos: LegendarySolo[]; skipped: string[]; stats: Record<string, number> } {
  const solos: LegendarySolo[] = [];
  const skipped: string[] = [];
  const stats = { clips: 0, techniqueEvents: 0, unattributed: 0 };

  const noteDir = join(sourceC, 'note_midi');
  const techDir = join(sourceC, 'tech_midi');
  const phraseDir = join(sourceC, 'tech_phrase_label');

  if (!existsSync(noteDir)) return { solos, skipped, stats };

  for (const file of listFiles(noteDir, '.mid')) {
    const id = basename(file).replace(/_note\.mid$/i, '');
    stats.clips += 1;
    const techniqueFile = join(techDir, `${id}.mid`);
    if (!existsSync(techniqueFile)) {
      skipped.push(`${id} (no technique midi)`);
      continue;
    }
    const readIf = (path: string) => (existsSync(path) ? readFileSync(path, 'utf8') : undefined);

    const result = importEgSolo({
      id: `eg-${id.toLowerCase()}`,
      title: EG_SOLO_TITLES[id] ?? egSoloTitle(id),
      noteMidi: new Uint8Array(readFileSync(file)),
      techniqueMidi: new Uint8Array(readFileSync(techniqueFile)),
      phraseTable: readIf(join(phraseDir, `${id}.tsv`)),
    });
    if (!result) {
      skipped.push(`${id} (import failed)`);
      continue;
    }
    stats.techniqueEvents += result.techniqueEvents;
    stats.unattributed += result.unattributedTechniques;
    solos.push(result.solo);
  }

  return { solos, skipped, stats };
}

function egSoloTitle(id: string): string {
  if (id.startsWith('20_')) return `Classic Solo ${id.slice(3)}`;
  if (id.startsWith('50_')) return `Easy Solo ${id.slice(3)}`;
  if (id.startsWith('gym_')) return `Guitar Gym Solo ${id.slice(4)}`;
  return id;
}

// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.log('source A (MusicXML):', sourceA);
  const a = importSourceA();
  console.log('source B (Guitar Pro):', sourceB);
  const b = await importSourceB();
  console.log('source C (EG-Solo):', sourceC);
  const c = importSourceC();

  const solos = [...a.solos, ...b.solos, ...c.solos];

  const techniques = new Set<ArticulationKind>();
  let articulated = 0;
  let fingered = 0;
  let notes = 0;
  for (const solo of solos) {
    for (const technique of solo.techniques) techniques.add(technique);
    if (solo.techniques.length > 0) articulated += 1;
    if (solo.notes.some((note) => note.string !== undefined)) fingered += 1;
    notes += solo.notes.length;
  }

  const library: PackedLibrary = {
    meta: {
      soloCount: solos.length,
      articulatedCount: articulated,
      fingeredCount: fingered,
      techniques: [...techniques],
      sources: {
        'guitar-solo-classification': a.solos.length,
        'eg-solo': c.solos.length,
        'session-solos': b.solos.length,
      },
      noteCount: notes,
    },
    solos: solos.map(compactSolo),
  };

  mkdirSync(dirname(outputFile), { recursive: true });
  writeFileSync(outputFile, JSON.stringify(library), 'utf8');

  console.log('--- summary ---');
  console.log('solos:', solos.length, 'notes:', notes);
  console.log('sources:', JSON.stringify(library.meta.sources));
  console.log('with articulation:', articulated, 'with string/fret:', fingered);
  console.log('techniques:', library.meta.techniques.join(', '));
  console.log('EG-Solo technique events:', c.stats.techniqueEvents, 'unattributed:', c.stats.unattributed);
  console.log('skipped A:', a.skipped.length, 'B:', b.skipped.length, 'C:', c.skipped.length);
  for (const item of [...a.skipped, ...b.skipped, ...c.skipped].slice(0, 20)) console.log('  skipped:', item);
  console.log('written:', outputFile, (statSync(outputFile).size / 1024 / 1024).toFixed(2), 'MB');
}

await main();
