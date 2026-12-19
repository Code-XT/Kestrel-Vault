import { File } from 'expo-file-system';
import { openJson } from './crypto';
import { deleteFileQuietly, deleteImage, normaliseImage, sealImageFile } from './images';
import * as storage from './storage';
import { migrateLegacyItem, type LegacyItem } from '@/domain/migrate';
import type { VaultItem } from '@/domain/types';

/** Encrypts a 1.x plaintext photo. The original is NOT deleted here (see below). */
async function sealLegacyImage(uri?: string): Promise<string | undefined> {
  if (!uri) return undefined;
  try {
    if (!new File(uri).exists) return undefined;
    return await sealImageFile((await normaliseImage(uri)).uri);
  } catch {
    return undefined;
  }
}

/**
 * One-time upgrade of a 1.x vault, run right after unlock (it needs the key).
 *
 * Crash-safe ordering:
 *  1. decrypt each legacy row and encrypt its photos into new blobs;
 *  2. in ONE transaction, write the v2 items and delete their legacy rows;
 *  3. only after that commit, delete the 1.x plaintext photo files.
 * If the app dies before (2) commits, nothing was lost: the legacy rows and
 * original photos are still there and the next unlock starts over (the
 * half-made blobs are unreferenced and swept). Rows already present in the
 * new table are never re-imported, so a later run can't overwrite edits.
 * Rows that fail to decrypt stay in the old table rather than being destroyed.
 */
export async function migrateLegacyVaultIfNeeded(): Promise<{ migrated: number; failed: number }> {
  if (!(await storage.hasLegacyTable())) return { migrated: 0, failed: 0 };

  const [rows, already] = await Promise.all([storage.readLegacyRows(), storage.existingItemIds()]);
  const items: VaultItem[] = [];
  const originals: string[] = [];
  let failed = 0;

  for (const row of rows) {
    if (already.has(row.id)) continue;
    try {
      const legacy = openJson<LegacyItem>(row); // 1.x records carry no AAD
      const { item, legacyImages } = migrateLegacyItem(legacy);
      item.images = {
        front: await sealLegacyImage(legacyImages.front),
        back: await sealLegacyImage(legacyImages.back),
      };
      items.push(item);
      originals.push(...[legacyImages.front, legacyImages.back].filter((u): u is string => !!u));
    } catch {
      failed++;
    }
  }

  try {
    await storage.commitMigration(items);
  } catch (e) {
    items.forEach((i) => [i.images.front, i.images.back].forEach((id) => deleteImage(id)));
    throw e;
  }
  originals.forEach(deleteFileQuietly);
  if (failed === 0) await storage.dropLegacyTable();
  return { migrated: items.length, failed };
}
