import {
  Buffer,
  closeSession,
  openBytes,
  openJson,
  openSession,
  randomBytes,
  sealBytes,
  sealJson,
  VaultLockedError,
} from '../crypto';
import {
  createBackup,
  InvalidBackupError,
  openBackup,
  parseEnvelope,
  planRestore,
  WrongPassphraseError,
} from '../backup';
import type { VaultItem } from '@/domain/types';

const item = (id: string, updatedAt: number): VaultItem => ({
  id,
  schema: 2,
  category: 'flight',
  title: id,
  createdAt: 0,
  updatedAt,
  fields: [],
  images: {},
});

describe('session crypto', () => {
  afterEach(() => closeSession());

  it('round-trips JSON bound to its record id', () => {
    openSession(randomBytes(32));
    const sealed = sealJson({ hello: 'world' }, 'item:1');
    expect(openJson(sealed, 'item:1')).toEqual({ hello: 'world' });
    // Same ciphertext presented as another record fails authentication.
    expect(() => openJson(sealed, 'item:2')).toThrow();
  });

  it('uses a fresh IV for every write', () => {
    openSession(randomBytes(32));
    expect(sealJson('x', 'a').iv).not.toBe(sealJson('x', 'a').iv);
  });

  it('round-trips binary envelopes and detects tampering', () => {
    openSession(randomBytes(32));
    const env = sealBytes(Buffer.from('jpeg-bytes'), 'img:1');
    expect(openBytes(env, 'img:1').toString()).toBe('jpeg-bytes');
    const tampered = Uint8Array.from(env);
    tampered[20] ^= 1;
    expect(() => openBytes(tampered, 'img:1')).toThrow();
  });

  it('refuses to work once locked and wipes the key', () => {
    const key = randomBytes(32);
    openSession(key);
    const sealed = sealJson(1, 'a');
    closeSession();
    expect(() => sealJson(1, 'a')).toThrow(VaultLockedError);
    expect(() => openJson(sealed, 'a')).toThrow(VaultLockedError);
  });

  it('rejects keys of the wrong size', () => {
    expect(() => openSession(randomBytes(16))).toThrow();
  });
});

describe('backup', () => {
  // Low iteration count keeps tests fast; production uses 600k.
  const ITER = 100_000;

  it('round-trips items and images with the right passphrase', async () => {
    const images = new Map([['img_1', Buffer.from('photo')]]);
    const env = await createBackup({ items: [item('a', 1)], images }, 'correct horse', ITER);
    expect(env.version).toBe(2);
    expect(env.kdf.iterations).toBe(ITER);
    expect(JSON.stringify(env)).not.toContain('photo');

    const out = await openBackup(parseEnvelope(JSON.stringify(env)), 'correct horse');
    expect(out.items.map((i) => i.id)).toEqual(['a']);
    expect(out.images.get('img_1')?.toString()).toBe('photo');
  });

  it('drops malformed items instead of restoring them', async () => {
    const bad = [{ id: 'x', schema: 2 }, { ...item('y', 1), fields: [{ id: 'f', value: 7 }] }] as unknown as VaultItem[];
    const env = await createBackup({ items: [item('ok', 1), ...bad], images: new Map() }, 'pw', ITER);
    const out = await openBackup(env, 'pw');
    expect(out.items.map((i) => i.id)).toEqual(['ok']);
    expect(out.rejected).toBe(2);
  });

  it('rejects a wrong passphrase', async () => {
    const env = await createBackup({ items: [], images: new Map() }, 'right', ITER);
    await expect(openBackup(env, 'wrong')).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it('detects a tampered header (e.g. downgraded iteration count)', async () => {
    const env = await createBackup({ items: [item('a', 1)], images: new Map() }, 'pw', ITER);
    const forged = { ...env, itemCount: 99 };
    await expect(openBackup(forged, 'pw')).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it('rejects files that are not backups', () => {
    expect(() => parseEnvelope('not json')).toThrow(InvalidBackupError);
    expect(() => parseEnvelope('{"foo":1}')).toThrow(InvalidBackupError);
    expect(() => parseEnvelope('{"version":3,"format":"kestrel-vault-backup"}')).toThrow(/newer version/);
  });
});

describe('planRestore', () => {
  it('adds new items, updates older ones, keeps local edits', () => {
    const local = new Map([
      ['same', item('same', 5)],
      ['older', item('older', 1)],
      ['newer', item('newer', 9)],
    ]);
    const plan = planRestore(local, [item('same', 5), item('older', 3), item('newer', 4), item('fresh', 1)]);
    expect(plan).toMatchObject({ added: 1, updated: 1, skipped: 2 });
    expect(plan.toWrite.map((i) => i.id).sort()).toEqual(['fresh', 'older']);
  });
});
