import * as SQLite from 'expo-sqlite';
import { openJson, sealJson, type SealedRecord } from './crypto';
import type { VaultItem } from '@/domain/types';

/**
 * Local persistence (schema v2).
 *
 *   items(id, updated_at, cipher, iv)  — the ENTIRE item, title and category
 *                                       included, is inside `cipher`.
 *   settings(key, value)               — non-secret preferences.
 *   vault_items                        — 1.x table; drained by migration.ts.
 *
 * 1.x kept title and category in plaintext columns so the list could render
 * without decrypting. With the key cached in memory, decrypting every record
 * on unlock is cheap (a few ms for hundreds of items), so nothing about what
 * you store is readable from the database file any more.
 */

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function getDb() {
  if (!dbPromise) dbPromise = SQLite.openDatabaseAsync('kestrel_vault.db');
  return dbPromise;
}

export async function initStorage(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY NOT NULL,
      updated_at INTEGER NOT NULL,
      cipher TEXT NOT NULL,
      iv TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
}

// ---------------------------------------------------------------- items

const aadFor = (id: string) => `item:${id}`;

export interface LoadResult {
  items: VaultItem[];
  /** Rows that failed authentication (corrupted or tampered); left untouched. */
  failed: string[];
}

export async function loadAllItems(): Promise<LoadResult> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string; cipher: string; iv: string }>(
    'SELECT id, cipher, iv FROM items ORDER BY updated_at DESC;'
  );
  const items: VaultItem[] = [];
  const failed: string[] = [];
  for (const r of rows) {
    try {
      items.push(openJson<VaultItem>({ cipherText: r.cipher, iv: r.iv }, aadFor(r.id)));
    } catch {
      failed.push(r.id);
    }
  }
  return { items, failed };
}

async function writeItem(db: SQLite.SQLiteDatabase, item: VaultItem) {
  const sealed = sealJson(item, aadFor(item.id));
  await db.runAsync(
    `INSERT INTO items (id, updated_at, cipher, iv) VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at, cipher=excluded.cipher, iv=excluded.iv;`,
    [item.id, item.updatedAt, sealed.cipherText, sealed.iv]
  );
}

export async function saveItem(item: VaultItem): Promise<void> {
  await writeItem(await getDb(), item);
}

/** Bulk upsert in a single transaction (restore, migration). */
export async function saveItems(items: VaultItem[]): Promise<void> {
  if (!items.length) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const item of items) await writeItem(db, item);
  });
}

export async function deleteItem(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM items WHERE id = ?;', [id]);
}

export async function clearAllItems(): Promise<void> {
  const db = await getDb();
  await db.execAsync('DELETE FROM items; DROP TABLE IF EXISTS vault_items; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
}

// ---------------------------------------------------------------- legacy (1.x)

export async function hasLegacyTable(): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='vault_items';"
  );
  return (row?.n ?? 0) > 0;
}

export async function readLegacyRows(): Promise<(SealedRecord & { id: string })[]> {
  const db = await getDb();
  return db.getAllAsync<SealedRecord & { id: string }>('SELECT id, cipherText, iv FROM vault_items;');
}

/** Writes migrated items and removes their 1.x rows atomically. */
export async function commitMigration(items: VaultItem[]): Promise<void> {
  if (!items.length) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const item of items) {
      await writeItem(db, item);
      await db.runAsync('DELETE FROM vault_items WHERE id = ?;', [item.id]);
    }
  });
}

export async function existingItemIds(): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string }>('SELECT id FROM items;');
  return new Set(rows.map((r) => r.id));
}

export async function dropLegacyTable(): Promise<void> {
  const db = await getDb();
  // VACUUM rewrites the file so the old plaintext title/category columns are gone from disk too.
  await db.execAsync('DROP TABLE IF EXISTS vault_items; VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
}

// ---------------------------------------------------------------- settings

export async function readSettings(): Promise<Record<string, string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings;');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

export async function clearSettings(): Promise<void> {
  const db = await getDb();
  await db.execAsync('DELETE FROM settings;');
}

export async function writeSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value;',
    [key, value]
  );
}
