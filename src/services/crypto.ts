import crypto, { Buffer } from 'react-native-quick-crypto';

export { Buffer };

/**
 * AES-256-GCM primitives (react-native-quick-crypto: native C++/JSI, so the
 * heavy lifting is off the JS interpreter).
 *
 * Session model
 * -------------
 * The 256-bit vault key lives in the OS keystore (see keystore.ts). After a
 * successful unlock it is held here, in memory, for the life of the session —
 * so we no longer hit SecureStore (an async native round-trip) on every
 * single record read/write as 1.x did. On lock the buffer is zero-filled and
 * dropped; any later crypto call throws VaultLockedError.
 *
 * Record binding
 * --------------
 * Every record is encrypted with a fresh 96-bit IV and the record id as GCM
 * additional authenticated data (AAD). A ciphertext copied onto another row
 * (or an image blob swapped for another) therefore fails authentication
 * instead of silently decrypting as the wrong item.
 */

export const IV_BYTES = 12;
export const TAG_BYTES = 16;
export const KEY_BYTES = 32;

export class VaultLockedError extends Error {
  constructor() {
    super('Vault is locked');
    this.name = 'VaultLockedError';
  }
}

let sessionKey: Buffer | null = null;
/** Bumped on every open/close, so long operations can tell the session they started in has ended. */
let generation = 0;

export function openSession(key: Uint8Array): void {
  closeSession();
  if (key.length !== KEY_BYTES) throw new Error('Invalid vault key length');
  sessionKey = Buffer.from(key);
  generation++;
}

export function closeSession(): void {
  if (sessionKey) sessionKey.fill(0);
  sessionKey = null;
  generation++;
}

export function sessionGeneration(): number {
  return generation;
}

export function isSessionOpen(): boolean {
  return sessionKey !== null;
}

function requireKey(): Buffer {
  if (!sessionKey) throw new VaultLockedError();
  return sessionKey;
}

export function randomBytes(n: number): Buffer {
  return Buffer.from(crypto.randomBytes(n));
}

// ---------------------------------------------------------------- primitives

/** Returns ciphertext || 16-byte tag. */
export function aesGcmEncrypt(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array, aad?: string): Buffer {
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  if (aad) cipher.setAAD(Buffer.from(aad, 'utf8'));
  const encrypted = Buffer.concat([Buffer.from(cipher.update(plaintext)), Buffer.from(cipher.final())]);
  return Buffer.concat([encrypted, Buffer.from(cipher.getAuthTag())]);
}

/** Inverse of aesGcmEncrypt. Throws if the key, AAD or data are wrong. */
export function aesGcmDecrypt(key: Uint8Array, iv: Uint8Array, sealed: Uint8Array, aad?: string): Buffer {
  const raw = Buffer.from(sealed);
  if (raw.length < TAG_BYTES) throw new Error('Ciphertext too short');
  const tag = raw.subarray(raw.length - TAG_BYTES);
  const body = raw.subarray(0, raw.length - TAG_BYTES);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  if (aad) decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(tag);
  return Buffer.concat([Buffer.from(decipher.update(body)), Buffer.from(decipher.final())]);
}

// ---------------------------------------------------------------- session helpers

export interface SealedRecord {
  cipherText: string; // base64(ciphertext || tag)
  iv: string; // hex
}

export function sealJson(payload: unknown, aad: string): SealedRecord {
  const iv = randomBytes(IV_BYTES);
  const sealed = aesGcmEncrypt(requireKey(), iv, Buffer.from(JSON.stringify(payload), 'utf8'), aad);
  return { cipherText: sealed.toString('base64'), iv: iv.toString('hex') };
}

/** `aad` may be omitted only for legacy (1.x) records, which were sealed without it. */
export function openJson<T>(record: SealedRecord, aad?: string): T {
  const plain = aesGcmDecrypt(requireKey(), Buffer.from(record.iv, 'hex'), Buffer.from(record.cipherText, 'base64'), aad);
  return JSON.parse(plain.toString('utf8')) as T;
}

/** Binary envelope for files: iv (12) || ciphertext || tag (16). */
export function sealBytes(plain: Uint8Array, aad: string): Uint8Array {
  const iv = randomBytes(IV_BYTES);
  return new Uint8Array(Buffer.concat([iv, aesGcmEncrypt(requireKey(), iv, plain, aad)]));
}

export function openBytes(envelope: Uint8Array, aad: string): Buffer {
  const buf = Buffer.from(envelope);
  return aesGcmDecrypt(requireKey(), buf.subarray(0, IV_BYTES), buf.subarray(IV_BYTES), aad);
}

// ---------------------------------------------------------------- passphrase KDF (backups)

/** OWASP 2023 guidance for PBKDF2-HMAC-SHA256. */
export const BACKUP_PBKDF2_ITERATIONS = 600_000;

export function derivePassphraseKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(passphrase, salt, iterations, KEY_BYTES, 'sha256', (err: Error | null, key?: Uint8Array) => {
      if (err || !key) reject(err ?? new Error('Key derivation failed'));
      else resolve(Buffer.from(key));
    });
  });
}
