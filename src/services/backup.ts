import {
  aesGcmDecrypt,
  aesGcmEncrypt,
  Buffer,
  BACKUP_PBKDF2_ITERATIONS,
  derivePassphraseKey,
  IV_BYTES,
  randomBytes,
} from './crypto';
import { isLegacyItem, migrateLegacyItem, type LegacyItem } from '@/domain/migrate';
import type { VaultItem } from '@/domain/types';
import { cleanVaultItem } from '@/domain/validate';

/**
 * Portable, passphrase-encrypted backup.
 *
 * Independent of the device key, so it can be restored on a new phone. The
 * destination (Google Drive, a file you share anywhere) only ever sees this
 * envelope. v2 adds: images travel with the backup, stronger KDF (600k PBKDF2
 * iterations, recorded in the envelope so it can be raised later), the
 * envelope header is bound as AAD, and restore merges instead of overwriting.
 */

export const BACKUP_FORMAT = 'kestrel-vault-backup' as const;

export interface BackupEnvelopeV2 {
  format: typeof BACKUP_FORMAT;
  version: 2;
  createdAt: number;
  itemCount: number;
  kdf: { name: 'pbkdf2-sha256'; iterations: number; salt: string };
  iv: string; // hex
  cipherText: string; // base64(ciphertext || tag)
}

/** 1.x envelope (no images, fixed 210k iterations, no AAD). */
export interface BackupEnvelopeV1 {
  version: 1;
  createdAt: number;
  itemCount: number;
  salt: string;
  iv: string;
  cipherText: string;
}

export type BackupEnvelope = BackupEnvelopeV1 | BackupEnvelopeV2;

export interface BackupContents {
  items: VaultItem[];
  /** image id → JPEG bytes */
  images: Map<string, Buffer>;
}

export interface OpenedBackup extends BackupContents {
  /** Items dropped because they were malformed. */
  rejected: number;
}

export class WrongPassphraseError extends Error {
  constructor() {
    super('That passphrase doesn’t unlock this backup.');
    this.name = 'WrongPassphraseError';
  }
}

export class InvalidBackupError extends Error {
  constructor(detail = 'This file isn’t a Kestrel Vault backup.') {
    super(detail);
    this.name = 'InvalidBackupError';
  }
}

function headerAad(e: Pick<BackupEnvelopeV2, 'format' | 'version' | 'createdAt' | 'itemCount' | 'kdf'>): string {
  return JSON.stringify([e.format, e.version, e.createdAt, e.itemCount, e.kdf.name, e.kdf.iterations, e.kdf.salt]);
}

export async function createBackup(
  contents: BackupContents,
  passphrase: string,
  iterations = BACKUP_PBKDF2_ITERATIONS
): Promise<BackupEnvelopeV2> {
  const salt = randomBytes(16);
  const iv = randomBytes(IV_BYTES);
  const key = await derivePassphraseKey(passphrase, salt, iterations);

  const header = {
    format: BACKUP_FORMAT,
    version: 2 as const,
    createdAt: Date.now(),
    itemCount: contents.items.length,
    kdf: { name: 'pbkdf2-sha256' as const, iterations, salt: salt.toString('hex') },
  };

  const images: Record<string, string> = {};
  contents.images.forEach((bytes, id) => {
    images[id] = bytes.toString('base64');
  });
  const plaintext = Buffer.from(JSON.stringify({ items: contents.items, images }), 'utf8');

  try {
    const sealed = aesGcmEncrypt(key, iv, plaintext, headerAad(header));
    return { ...header, iv: iv.toString('hex'), cipherText: sealed.toString('base64') };
  } finally {
    key.fill(0);
    plaintext.fill(0);
  }
}

export function parseEnvelope(json: string): BackupEnvelope {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new InvalidBackupError();
  }
  const e = raw as Partial<Omit<BackupEnvelopeV2, 'version'> & Omit<BackupEnvelopeV1, 'version'>> & { version?: unknown };
  if (e?.version === 2 && e.format === BACKUP_FORMAT && e.kdf && e.iv && e.cipherText) return e as BackupEnvelopeV2;
  if (e?.version === 1 && e.salt && e.iv && e.cipherText) return e as BackupEnvelopeV1;
  if (typeof e?.version === 'number' && e.version > 2) {
    throw new InvalidBackupError('This backup was made by a newer version of Kestrel Vault. Update the app to restore it.');
  }
  throw new InvalidBackupError();
}

export async function openBackup(envelope: BackupEnvelope, passphrase: string): Promise<OpenedBackup> {
  const isV2 = envelope.version === 2;
  const salt = Buffer.from(isV2 ? envelope.kdf.salt : envelope.salt, 'hex');
  const iterations = isV2 ? envelope.kdf.iterations : 210_000;
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 10_000_000) {
    throw new InvalidBackupError('This backup has invalid key-derivation settings.');
  }

  const key = await derivePassphraseKey(passphrase, salt, iterations);
  let plain: Buffer;
  try {
    plain = aesGcmDecrypt(
      key,
      Buffer.from(envelope.iv, 'hex'),
      Buffer.from(envelope.cipherText, 'base64'),
      isV2 ? headerAad(envelope) : undefined
    );
  } catch {
    throw new WrongPassphraseError();
  } finally {
    key.fill(0);
  }

  const parsed = JSON.parse(plain.toString('utf8')) as { items?: unknown[]; images?: Record<string, string> };
  plain.fill(0);
  if (!Array.isArray(parsed.items)) throw new InvalidBackupError('The backup is damaged.');

  const images = new Map<string, Buffer>();
  for (const [id, b64] of Object.entries(parsed.images ?? {})) {
    if (/^[\w-]+$/.test(id)) images.set(id, Buffer.from(b64, 'base64'));
  }
  // 1.x items are upgraded on the way in. Their photos were never in the
  // backup (only device-local paths), so they come back without images.
  // The passphrase only proves who made the backup, not that its contents are
  // well-formed: every item is checked and malformed ones are dropped, so a
  // crafted file can't plant an item that breaks the vault on every unlock.
  const items: VaultItem[] = [];
  let rejected = 0;
  for (const raw of parsed.items) {
    let clean: VaultItem | null = null;
    try {
      clean = cleanVaultItem(isLegacyItem(raw) ? migrateLegacyItem(raw as LegacyItem).item : raw);
    } catch {
      clean = null;
    }
    if (clean) items.push(clean);
    else rejected++;
  }
  return { items, images, rejected };
}

export interface RestorePlan {
  toWrite: VaultItem[];
  added: number;
  updated: number;
  skipped: number;
}

/**
 * Merge by id: new items are added, items that are newer in the backup replace
 * the local copy, and anything you've changed on this device since the backup
 * is kept. Restoring never deletes.
 */
export function planRestore(local: Map<string, VaultItem>, incoming: VaultItem[]): RestorePlan {
  const plan: RestorePlan = { toWrite: [], added: 0, updated: 0, skipped: 0 };
  for (const item of incoming) {
    if (!item?.id || item.schema !== 2) continue;
    const mine = local.get(item.id);
    if (!mine) {
      plan.toWrite.push(item);
      plan.added++;
    } else if (item.updatedAt > mine.updatedAt) {
      plan.toWrite.push(item);
      plan.updated++;
    } else {
      plan.skipped++;
    }
  }
  return plan;
}
