import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { openBytes, sealBytes, type Buffer } from './crypto';
import { newId } from '@/domain/ids';

/**
 * Encrypted image blobs.
 *
 * 1.x stored scan photos as plain JPEGs in the cache directory and only kept
 * their path in the vault. Now every photo is re-encoded, sealed with the
 * vault key (AAD = image id) and written to the app's document directory as
 * `<id>.enc`; the plaintext temp files are deleted immediately. Decrypted
 * images exist only in memory, as data URIs in a small LRU that is wiped on
 * lock.
 */

const dir = () => new Directory(Paths.document, 'vault-images');
const fileFor = (id: string) => new File(dir(), `${id}.enc`);
const aadFor = (id: string) => `img:${id}`;

function ensureDir() {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
}

export function deleteFileQuietly(uri?: string) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // best effort
  }
}

/** Downscale (never upscale) + JPEG re-encode, which also strips EXIF such as GPS. Returns a temp file and its size. */
export interface NormalisedImage {
  uri: string;
  width: number;
  height: number;
}

export async function normaliseImage(uri: string, maxEdge = 1400): Promise<NormalisedImage> {
  // Native image objects are released explicitly so repeated captures don't pile up memory.
  const ctx = ImageManipulator.manipulate(uri);
  const decoded = await ctx.renderAsync();
  // Cap the longest edge, so portrait IDs get the same treatment as landscape cards.
  const portrait = decoded.height > decoded.width;
  const tooBig = Math.max(decoded.width, decoded.height) > maxEdge;
  const resizeCtx = tooBig
    ? ImageManipulator.manipulate(decoded).resize(portrait ? { height: maxEdge } : { width: maxEdge })
    : null;
  const final = resizeCtx ? await resizeCtx.renderAsync() : decoded;
  try {
    const out = await final.saveAsync({ compress: 0.78, format: SaveFormat.JPEG });
    return { uri: out.uri, width: out.width, height: out.height };
  } finally {
    [final, decoded, resizeCtx, ctx].forEach((o) => {
      try {
        o?.release();
      } catch {
        // already released
      }
    });
  }
}

/** Encrypts the bytes at `uri` into the vault and deletes the plaintext file. */
export async function sealImageFile(uri: string): Promise<string> {
  ensureDir();
  const id = newId('img_');
  const bytes = await new File(uri).bytes();
  fileFor(id).write(sealBytes(bytes, aadFor(id)));
  deleteFileQuietly(uri);
  return id;
}

/** For restore: write already-decrypted bytes under a known id. */
export function writeImageBytes(id: string, jpeg: Uint8Array) {
  ensureDir();
  fileFor(id).write(sealBytes(jpeg, aadFor(id)));
}

export async function readImageBytes(id: string): Promise<Buffer | null> {
  const f = fileFor(id);
  if (!f.exists) return null;
  return openBytes(await f.bytes(), aadFor(id));
}

// ---------------------------------------------------------------- in-memory cache

const MAX_CACHED = 8;
const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();

export function loadImage(id: string): Promise<string | null> {
  const hit = cache.get(id);
  if (hit) {
    cache.delete(id);
    cache.set(id, hit); // bump recency
    return Promise.resolve(hit);
  }
  const pending = inflight.get(id);
  if (pending) return pending;

  const p = readImageBytes(id)
    .then((bytes) => {
      if (!bytes) return null;
      const uri = `data:image/jpeg;base64,${bytes.toString('base64')}`;
      bytes.fill(0);
      cache.set(id, uri);
      while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value as string);
      return uri;
    })
    .finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

export function clearImageCache() {
  cache.clear();
  inflight.clear();
}

export function deleteImage(id?: string) {
  if (!id) return;
  cache.delete(id);
  try {
    const f = fileFor(id);
    if (f.exists) f.delete();
  } catch {
    // best effort
  }
}

export function deleteAllImages() {
  clearImageCache();
  const d = dir();
  if (d.exists) d.delete();
}

/**
 * Deletes the plaintext temp directories that expo-image-picker,
 * expo-image-manipulator and expo-camera write to. Called when no capture
 * can be in progress (right after unlock, on erase) so an interrupted
 * photo flow — or 1.x, which never cleaned up — can't leave card scans behind.
 */
export function purgePlaintextCaches() {
  for (const name of ['ImagePicker', 'ImageManipulator', 'Camera']) {
    try {
      const d = new Directory(Paths.cache, name);
      if (d.exists) d.delete();
    } catch {
      // best effort
    }
  }
  // Document scanner leftovers, if the app died between a scan and sealing it:
  // ML Kit (Android) writes into the cache; the iOS plugin writes
  // DOCUMENT_SCAN_*.jpg into Documents, which iCloud backs up.
  const sweep = (root: Directory, match: (name: string) => boolean) => {
    try {
      if (!root.exists) return;
      for (const entry of root.list()) if (match(entry.name)) entry.delete();
    } catch {
      // best effort
    }
  };
  sweep(new Directory(Paths.cache), (n) => n.startsWith('mlkit_docscan'));
  sweep(new Directory(Paths.document), (n) => /^DOCUMENT_SCAN_.*\.jpe?g$/i.test(n));
}

/** Removes blobs no item references (e.g. an editor that was discarded). */
export function sweepOrphanImages(referenced: Set<string>): number {
  const d = dir();
  if (!d.exists) return 0;
  let removed = 0;
  for (const entry of d.list()) {
    if (!(entry instanceof File)) continue;
    const id = entry.name.replace(/\.enc$/, '');
    if (!referenced.has(id)) {
      entry.delete();
      removed++;
    }
  }
  return removed;
}
