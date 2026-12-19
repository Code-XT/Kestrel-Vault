import * as SecureStore from 'expo-secure-store';
import { Buffer, KEY_BYTES, randomBytes } from './crypto';

/**
 * The master key's only resting place: iOS Keychain / Android Keystore-backed
 * storage, readable only while the device is unlocked and never migrated to
 * another device or included in OS backups (THIS_DEVICE_ONLY).
 *
 * Same alias as 1.x so existing vaults keep working after the upgrade.
 */
const VAULT_KEY_ALIAS = 'kestrel_vault_master_key_v1';
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export async function hasVaultKey(): Promise<boolean> {
  return (await SecureStore.getItemAsync(VAULT_KEY_ALIAS, OPTIONS)) != null;
}

/** Returns the raw key bytes, or null if no vault has been set up. */
export async function readVaultKey(): Promise<Buffer | null> {
  const hex = await SecureStore.getItemAsync(VAULT_KEY_ALIAS, OPTIONS);
  if (!hex) return null;
  const key = Buffer.from(hex, 'hex');
  if (key.length !== KEY_BYTES) throw new Error('Stored vault key is corrupted');
  return key;
}

export async function createVaultKey(): Promise<Buffer> {
  const key = randomBytes(KEY_BYTES);
  await SecureStore.setItemAsync(VAULT_KEY_ALIAS, key.toString('hex'), OPTIONS);
  return key;
}

/** Destructive: orphans every ciphertext on the device. */
export async function destroyVaultKey(): Promise<void> {
  await SecureStore.deleteItemAsync(VAULT_KEY_ALIAS, OPTIONS);
}
