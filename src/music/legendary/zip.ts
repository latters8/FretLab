/**
 * Minimal ZIP reader for Guitar Pro 7/8 files.
 *
 * GP7/GP8 files are ZIP containers; the musical data lives in
 * `Content/score.gpif` as XML. The project may not add npm dependencies just
 * to open an archive, so this reader uses the platform `DecompressionStream`,
 * which exists in modern browsers and in Node 18+.
 */

export interface ZipEntry {
  name: string;
  uncompressedSize: number;
  compressedSize: number;
  compressionMethod: number;
  localHeaderOffset: number;
}

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) {
      return i;
    }
  }
  return -1;
}

/** List the entries of a ZIP archive. */
export function readZipEntries(bytes: Uint8Array): ZipEntry[] {
  const eocd = findEndOfCentralDirectory(bytes);
  if (eocd === -1) throw new Error('Not a ZIP archive: end of central directory not found');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entryCount = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const entries: ZipEntry[] = [];

  for (let i = 0; i < entryCount; i++) {
    if (offset + 46 > bytes.length) break;
    if (!(bytes[offset] === 0x50 && bytes[offset + 1] === 0x4b && bytes[offset + 2] === 0x01 && bytes[offset + 3] === 0x02)) break;
    const compressionMethod = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);
    const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLength));
    entries.push({
      name,
      uncompressedSize,
      compressedSize,
      compressionMethod,
      localHeaderOffset,
    });
    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const Decompressor = (globalThis as { DecompressionStream?: typeof DecompressionStream })
    .DecompressionStream;
  if (!Decompressor) {
    throw new Error('DecompressionStream is not available in this environment');
  }
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new Decompressor('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/** Read one file out of a ZIP archive and return its bytes. */
export async function readZipFile(bytes: Uint8Array, name: string): Promise<Uint8Array | null> {
  const entries = readZipEntries(bytes);
  const entry = entries.find((item) => item.name === name);
  if (!entry) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const local = entry.localHeaderOffset;
  if (!(bytes[local] === 0x50 && bytes[local + 1] === 0x4b && bytes[local + 2] === 0x03 && bytes[local + 3] === 0x04)) {
    throw new Error(`Corrupt local header for "${name}"`);
  }
  const nameLength = view.getUint16(local + 26, true);
  const extraLength = view.getUint16(local + 28, true);
  const dataStart = local + 30 + nameLength + extraLength;
  const raw = bytes.slice(dataStart, dataStart + entry.compressedSize);

  if (entry.compressionMethod === 0) return raw;
  if (entry.compressionMethod === 8) return inflateRaw(raw);
  throw new Error(`Unsupported ZIP compression method ${entry.compressionMethod}`);
}

/** Read one file out of a ZIP archive and decode it as UTF-8 text. */
export async function readZipText(bytes: Uint8Array, name: string): Promise<string | null> {
  const data = await readZipFile(bytes, name);
  if (!data) return null;
  return new TextDecoder().decode(data);
}
