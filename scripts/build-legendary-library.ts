/**
 * Builds the legendary solo library from the allowed sources.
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
 *   LEGENDARY_SOURCE_C  folder with the EG-Solo export (note_midi, tech_midi, …)
 *
 * The Session Solos tabs (Guitar Pro) are deliberately not imported: their
 * licence allows study downloads only, so they stay out of the public bundle.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { importEgSolo } from '../src/music/legendary/egSolo.ts';
import { parseMusicXml } from '../src/music/legendary/musicXml.ts';
import { compactSolo, type PackedLibrary, type PackedSolo } from '../src/music/legendary/library.ts';
import type { ArticulationKind, LegendarySolo } from '../src/music/legendary/types.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');

const sourceA = process.env.LEGENDARY_SOURCE_A ?? 'D:/fretlab-sources/Guitar-Solo-Classification/MusicXML';
const sourceC = process.env.LEGENDARY_SOURCE_C ?? 'D:/fretlab-sources/EG_Solo';
const outputFile = resolve(repoRoot, 'src/data/legendaryLibrary.json');

const ARTIST_NAMES: Record<string, string> = {
  Clapton: 'Eric Clapton',
  Gilmour: 'David Gilmour',
  Hendrix: 'Jimi Hendrix',
  Knopfler: 'Mark Knopfler',
};

/**
 * Названия песен, опубликованные авторами EG-Solo.
 *
 * В самой выгрузке названий нет: файлы названы по номеру клипа внутри
 * коллекции (`20_9`, `50_1`, `gym_5`), в TSV нет колонки с названием, а в
 * MIDI лежит только служебное «MIDI Region / Classic Electric Piano».
 * Названия опубликованы лишь для пяти демо-клипов на странице датасета —
 * они записаны в именах файлов демо. Ключи здесь — именно идентификаторы
 * выгрузки.
 *
 * Соответствие проверено сравнением хромы (набора высот по времени) с
 * демо-рендерами авторов: `20_9` — 53 % совпадения против 20 % у
 * следующего кандидата, `50_14` — 46 % против 21 %, `50_1` — 39 % против
 * 31 %, `50_3` — 23 % против 19 %. Номер клипа в коллекции «20» при этом
 * совпадает с номером в демо (`9_Bohemian` → `20_9`).
 */
const EG_SOLO_TITLES: Record<string, { title: string; band: string }> = {
  '20_9': { title: 'Bohemian Rhapsody', band: 'Queen' },
  '20_10': { title: 'Sweet Home Alabama', band: 'Lynyrd Skynyrd' },
  '50_1': { title: 'Seven Nation Army', band: 'The White Stripes' },
  '50_3': { title: 'Parisienne Walkways', band: 'The Clash' },
  '50_14': { title: 'Smells Like Teen Spirit', band: 'Nirvana' },
};

/**
 * Транспозиция октавы для источников A и C.
 *
 * В этих наборах высоты записаны «как в нотах» — на октаву выше, чем звучит
 * гитара (гитара в нотах звучит на октаву ниже записанного). Проверяется это
 * двумя независимыми способами:
 *
 *  - в MusicXML каждая нота ровно на 12 полутонов выше позиции, заданной её
 *    струной и ладом (23 932 ноты из 25 824);
 *  - в EG-Solo статья даёт диапазон высот E2–D6 (MIDI 40–86), а в файлах
 *    ровно E3–D7 (MIDI 52–98) — те же ноты на октаву выше.
 *
 * Звучащая высота = записанная − 12.
 */
const GUITAR_OCTAVE = -12;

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
    if (!parsed || parsed.parts.length === 0) {
      skipped.push(`${file} (no parts)`);
      continue;
    }

    const artistFolder = basename(dirname(file));
    // Соло — партии, названные словом «solo». В остальных файлах партия одна,
    // и она уже является соло: гитара, бас и барабаны в одну кучу не смешиваются.
    const soloParts = parsed.parts.filter(part => /solo/i.test(part.name));
    const parts = soloParts.length > 0
      ? soloParts
      : parsed.parts.length === 1
        ? parsed.parts
        : [];
    if (parts.length === 0) {
      skipped.push(`${file} (no solo part: ${parsed.partNames.join(', ')})`);
      continue;
    }

    for (const part of parts) {
      if (part.notes.length === 0) continue;
      const notes = part.notes.map((note) => {
        const techniques: ArticulationKind[] = [];
        if (note.tieStop) techniques.push('legato');
        const result = {
          // Высота в файле записана на октаву выше звучащей (гитара звучит на
          // октаву ниже, чем записано) — это видно по ладам: высота = лад + 12.
          pitch: note.pitch + GUITAR_OCTAVE,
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

      const partSuffix = soloParts.length > 1 ? `-${part.name.replace(/\s+/g, '').toLowerCase()}` : '';
      const solo: LegendarySolo = {
        id: `gsc-${artistFolder.toLowerCase()}-${prettifyTitle(name).toLowerCase().replace(/\s+/g, '-')}${partSuffix}`,
        title: prettifyTitle(name) + (soloParts.length > 1 ? ` (${part.name})` : ''),
        artist: ARTIST_NAMES[artistFolder] ?? artistFolder,
        band: ARTIST_NAMES[artistFolder] ?? artistFolder,
        source: 'guitar-solo-classification',
        sourceFile: name,
        tempo: parsed.tempo,
        timeSignature: parsed.timeSignature,
        key: parsed.key,
        durationBeats: part.totalBeats,
        totalBars: Math.max(1, Math.round(part.totalBeats / barLength)),
        notes,
        phrases,
        techniques: techniquesOf({ notes } as LegendarySolo),
        license: 'No licence published with the dataset — free for study, ask the author before redistribution.',
        attribution: `Guitar Solo Classification (orchidas) — transcription of ${ARTIST_NAMES[artistFolder] ?? artistFolder}`,
      };
      solos.push(solo);
    }
  }

  return { solos, skipped };
}

// ---------------------------------------------------------------------------
// Source C — EG-Solo (MIDI + TSV)
// ---------------------------------------------------------------------------

function importSourceC(): { solos: LegendarySolo[]; skipped: string[]; stats: Record<string, number> } {
  const solos: LegendarySolo[] = [];
  const skipped: string[] = [];
  const stats = { clips: 0, techniqueEvents: 0, unattributed: 0, publishedTitles: 0 };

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
      title: EG_SOLO_TITLES[id]?.title ?? egSoloTitle(id),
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
    // Высоты EG-Solo записаны на октаву выше звучащих (см. GUITAR_OCTAVE).
    const solo = result.solo;
    solo.notes = solo.notes.map((note) => ({
      ...note,
      pitch: note.pitch + GUITAR_OCTAVE,
      techniques: [...note.techniques],
    }));
    // Название песни и группа — только там, где авторы их опубликовали.
    // Исполнитель в датасете не назван: это демонстрационные нарезки.
    const published = EG_SOLO_TITLES[id];
    if (published) {
      solo.band = published.band;
      solo.attribution = `EG-Solo dataset — the song title and band are published by the dataset authors`;
      stats.publishedTitles += 1;
    }
    solos.push(solo);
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
  console.log('source C (EG-Solo):', sourceC);
  const c = importSourceC();

  const solos = [...a.solos, ...c.solos];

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
  console.log('EG-Solo titles published by the authors:', c.stats.publishedTitles);
  console.log('skipped A:', a.skipped.length, 'C:', c.skipped.length);
  for (const item of [...a.skipped, ...c.skipped].slice(0, 20)) console.log('  skipped:', item);
  console.log('written:', outputFile, (statSync(outputFile).size / 1024 / 1024).toFixed(2), 'MB');
}

await main();
