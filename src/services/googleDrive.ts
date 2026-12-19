import { GoogleSignin } from '@react-native-google-signin/google-signin';

/**
 * Google Drive transport for encrypted backups. Uses the `drive.appdata`
 * scope: a hidden per-app folder that can't see any of the user's other files.
 * Only the already-encrypted envelope (backup.ts) is ever uploaded.
 */

const FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
const BACKUP_FILENAME = 'kestrel-vault-backup.json';

export function configureGoogleSignIn(webClientId: string, iosClientId?: string) {
  GoogleSignin.configure({
    webClientId,
    iosClientId,
    offlineAccess: false,
    scopes: ['https://www.googleapis.com/auth/drive.appdata'],
  });
}

export interface GoogleAccount {
  email: string;
  name: string | null;
}

export function currentGoogleAccount(): GoogleAccount | null {
  const u = GoogleSignin.getCurrentUser();
  return u ? { email: u.user.email, name: u.user.name } : null;
}

/** Restores a previous session without UI, if there is one. */
export async function restoreGoogleSession(): Promise<GoogleAccount | null> {
  if (!GoogleSignin.hasPreviousSignIn()) return null;
  const res = await GoogleSignin.signInSilently();
  return res.type === 'success' ? { email: res.data.user.email, name: res.data.user.name } : null;
}

export async function signInToGoogle(): Promise<GoogleAccount | null> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const res = await GoogleSignin.signIn();
  return res.type === 'success' ? { email: res.data.user.email, name: res.data.user.name } : null;
}

export async function signOutOfGoogle() {
  await GoogleSignin.signOut();
}

async function token(): Promise<string> {
  return (await GoogleSignin.getTokens()).accessToken;
}

export interface RemoteBackupInfo {
  id: string;
  modifiedTime: string;
  size?: string;
}

export async function findRemoteBackup(): Promise<RemoteBackupInfo | null> {
  const q = encodeURIComponent(`name = '${BACKUP_FILENAME}'`);
  const res = await fetch(`${FILES_URL}?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime,size)`, {
    headers: { Authorization: `Bearer ${await token()}` },
  });
  if (!res.ok) throw new Error(`Google Drive lookup failed (${res.status})`);
  const json = await res.json();
  return json.files?.[0] ?? null;
}

export async function uploadBackup(envelopeJson: string): Promise<void> {
  const auth = `Bearer ${await token()}`;
  const existing = await findRemoteBackup();
  const metadata = existing ? { name: BACKUP_FILENAME } : { name: BACKUP_FILENAME, parents: ['appDataFolder'] };
  const boundary = `kv_${Date.now().toString(36)}`;
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${envelopeJson}\r\n--${boundary}--`;

  const res = await fetch(
    existing ? `${UPLOAD_URL}/${existing.id}?uploadType=multipart` : `${UPLOAD_URL}?uploadType=multipart`,
    {
      method: existing ? 'PATCH' : 'POST',
      headers: { Authorization: auth, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }
  );
  if (!res.ok) throw new Error(`Google Drive upload failed (${res.status})`);
}

/** Returns the envelope JSON, or null if this account has no backup yet. */
export async function downloadBackup(): Promise<string | null> {
  const existing = await findRemoteBackup();
  if (!existing) return null;
  const res = await fetch(`${FILES_URL}/${existing.id}?alt=media`, {
    headers: { Authorization: `Bearer ${await token()}` },
  });
  if (!res.ok) throw new Error(`Google Drive download failed (${res.status})`);
  return res.text();
}
