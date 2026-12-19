import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { createBackup, openBackup, parseEnvelope, planRestore, type RestorePlan } from './backup';
import { readImageBytes, writeImageBytes } from './images';
import { sessionGeneration, VaultLockedError, type Buffer } from './crypto';
import { downloadBackup, uploadBackup } from './googleDrive';
import { useVault } from '@/store/vaultStore';
import { newId } from '@/domain/ids';
import type { VaultItem } from '@/domain/types';

/**
 * Returns a guard that throws if the vault was locked (or locked and reopened)
 * since it was created — so a slow backup/restore never acts on a different
 * session's state, e.g. an empty item list while the vault is reloading.
 */
function sessionGuard() {
  const gen = sessionGeneration();
  return () => {
    if (sessionGeneration() !== gen || !useVault.getState().loaded) throw new VaultLockedError();
  };
}

async function collectContents() {
  const items = Object.values(useVault.getState().items);
  const images = new Map<string, Buffer>();
  for (const item of items) {
    for (const id of [item.images.front, item.images.back]) {
      if (!id || images.has(id)) continue;
      // A backup that silently lacks photos would later strip them on restore.
      const bytes = await readImageBytes(id).catch(() => null);
      if (!bytes) {
        images.forEach((b) => b.fill(0));
        throw new Error(`A photo for “${item.title}” couldn’t be read, so the backup was stopped. Re-add the photo and try again.`);
      }
      images.set(id, bytes);
    }
  }
  return { items, images };
}

async function buildEnvelopeJson(passphrase: string): Promise<{ json: string; count: number }> {
  const guard = sessionGuard();
  guard();
  const contents = await collectContents();
  try {
    const envelope = await createBackup(contents, passphrase);
    return { json: JSON.stringify(envelope), count: contents.items.length };
  } finally {
    contents.images.forEach((b) => b.fill(0));
  }
}

export type RestoreSummary = Omit<RestorePlan, 'toWrite'> & { rejected: number };

async function restoreFromJson(json: string, passphrase: string): Promise<RestoreSummary> {
  const guard = sessionGuard();
  guard();
  const { items, images, rejected } = await openBackup(parseEnvelope(json), passphrase);
  guard(); // key derivation takes seconds; the vault may have locked meanwhile
  const local = new Map(Object.entries(useVault.getState().items));
  const plan = planRestore(local, items);

  // Images get fresh ids on this device so a restored blob can never collide
  // with (or overwrite) an existing local one.
  const remap = new Map<string, string>();
  const relink = (id: string | undefined, keep: string | undefined) => {
    if (!id) return undefined;
    const bytes = images.get(id);
    // Bytes missing from the backup: keep this device's photo rather than drop it.
    if (!bytes) return keep;
    let mapped = remap.get(id);
    if (!mapped) {
      mapped = newId('img_');
      writeImageBytes(mapped, bytes);
      remap.set(id, mapped);
    }
    return mapped;
  };
  const toWrite: VaultItem[] = plan.toWrite.map((item) => {
    const mine = local.get(item.id)?.images;
    return {
      ...item,
      images: { front: relink(item.images?.front, mine?.front), back: relink(item.images?.back, mine?.back) },
    };
  });
  images.forEach((b) => b.fill(0));

  guard();
  await useVault.getState().putMany(toWrite);
  return { added: plan.added, updated: plan.updated, skipped: plan.skipped, rejected };
}

// ---------------------------------------------------------------- Google Drive

export async function backupToDrive(passphrase: string): Promise<number> {
  const { json, count } = await buildEnvelopeJson(passphrase);
  await uploadBackup(json);
  return count;
}

/** null when the account has no backup yet. */
export async function restoreFromDrive(passphrase: string): Promise<RestoreSummary | null> {
  const json = await downloadBackup();
  return json == null ? null : restoreFromJson(json, passphrase);
}

// ---------------------------------------------------------------- local file

/** Writes the encrypted envelope to a temp file and opens the share sheet. */
export async function exportToFile(passphrase: string): Promise<number> {
  const { json, count } = await buildEnvelopeJson(passphrase);
  const stamp = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `kestrel-vault-${stamp}.kvault`);
  if (file.exists) file.delete();
  file.write(json);
  try {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Save encrypted backup',
      UTI: 'public.json',
    });
  } finally {
    // Ciphertext only, but no reason to leave it lying around.
    setTimeout(() => file.exists && file.delete(), 60_000);
  }
  return count;
}

/** Lets the user pick a backup file. Returns its contents, or null if cancelled. */
export async function pickBackupFile(): Promise<string | null> {
  const res = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (res.canceled) return null;
  return res.result.text();
}

export function restoreFromFileContents(json: string, passphrase: string): Promise<RestoreSummary> {
  return restoreFromJson(json, passphrase);
}
