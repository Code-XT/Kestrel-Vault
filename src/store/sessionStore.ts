import { create } from 'zustand';
import * as storage from '@/services/storage';
import * as keystore from '@/services/keystore';
import { closeSession, openSession } from '@/services/crypto';
import { authenticate, getAuthCapabilities, type AuthCapabilities } from '@/services/biometrics';
import { clearImageCache, deleteAllImages, purgePlaintextCaches } from '@/services/images';
import { flushSensitiveClipboard } from '@/services/clipboard';
import { migrateLegacyVaultIfNeeded } from '@/services/migration';
import { hasHiddenContent } from '@/domain/categories';
import { useVault } from './vaultStore';

export type AppearanceChoice = 'system' | 'light' | 'dark';

export interface Settings {
  /** Light, dark, or whatever the phone is set to. */
  appearance: AppearanceChoice;
  /** Lock after this many seconds in the background. 0 = immediately. */
  autoLockSeconds: number;
  /** FLAG_SECURE on Android / screen-capture protection on iOS, plus app-switcher cover. */
  blockScreenshots: boolean;
  /** Ask for biometrics again before showing a masked value or sensitive photo. */
  revealRequiresAuth: boolean;
  /** Clear copied secrets from the clipboard after this many seconds. 0 = never. */
  clipboardClearSeconds: number;
  /** Masked values re-hide themselves after this many seconds. */
  autoHideSeconds: number;
  lastBackupAt: number;
  /** User acknowledged running without a device screen lock. */
  insecureAcknowledged: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  appearance: 'system',
  autoLockSeconds: 30,
  blockScreenshots: true,
  revealRequiresAuth: false,
  clipboardClearSeconds: 45,
  autoHideSeconds: 30,
  lastBackupAt: 0,
  insecureAcknowledged: false,
};

function parseSettings(raw: Record<string, string>): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    if (raw[key] === undefined) continue;
    try {
      const v = JSON.parse(raw[key]);
      if (typeof v === typeof DEFAULT_SETTINGS[key]) (s as unknown as Record<string, unknown>)[key] = v;
    } catch {
      // ignore malformed value
    }
  }
  return s;
}

export type SessionStatus = 'booting' | 'setup' | 'locked' | 'unlocked';

interface SessionState {
  status: SessionStatus;
  /** An unlock / setup attempt is in flight. */
  busy: boolean;
  caps: AuthCapabilities;
  settings: Settings;
  error: string | null;
  /** Nesting counter: >0 while the app intentionally leaves the foreground (camera, pickers, share sheet). */
  autoLockSuspended: number;
  notice: string | null;

  bootstrap: () => Promise<void>;
  createVault: () => Promise<void>;
  unlock: () => Promise<void>;
  lock: () => void;
  /** Re-prompt for a sensitive action while unlocked. Honours `revealRequiresAuth`. */
  confirmSensitive: (reason: string, force?: boolean) => Promise<boolean>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  eraseEverything: () => Promise<void>;
  withAutoLockSuspended: <T>(fn: () => Promise<T>) => Promise<T>;
  dismissNotice: () => void;
}

/** Longest a single hand-off (camera, scanner, picker, share sheet) may hold auto-lock off. */
const SUSPEND_CEILING_MS = 10 * 60_000;

export const useSession = create<SessionState>((set, get) => {
  async function openVault(key: Uint8Array) {
    openSession(key);
    const { migrated, failed } = await migrateLegacyVaultIfNeeded();
    await useVault.getState().load();
    // No editor can be open yet, so any temp image files are leftovers from
    // an interrupted capture (or from 1.x) — remove them.
    purgePlaintextCaches();
    set({
      status: 'unlocked',
      busy: false,
      error: null,
      notice:
        migrated > 0
          ? `Upgraded ${migrated} item${migrated === 1 ? '' : 's'} to the new encrypted format.`
          : failed > 0
            ? `${failed} item${failed === 1 ? '' : 's'} from the previous version couldn’t be read.`
            : null,
    });
  }

  return {
    status: 'booting',
    busy: false,
    caps: { secured: false, method: 'none' },
    settings: DEFAULT_SETTINGS,
    error: null,
    autoLockSuspended: 0,
    notice: null,

    bootstrap: async () => {
      await storage.initStorage();
      const [raw, caps, hasKey] = await Promise.all([
        storage.readSettings(),
        getAuthCapabilities(),
        keystore.hasVaultKey(),
      ]);
      set({ settings: parseSettings(raw), caps, status: hasKey ? 'locked' : 'setup' });
    },

    createVault: async () => {
      if (get().busy) return;
      set({ busy: true, error: null });
      try {
        const caps = await getAuthCapabilities();
        set({ caps });
        if (caps.secured) {
          const auth = await authenticate('Set up Kestrel Vault');
          if (!auth.ok) {
            set({ busy: false, error: auth.reason === 'cancelled' ? null : 'Authentication failed. Try again.' });
            return;
          }
        } else {
          await get().updateSettings({ insecureAcknowledged: true });
        }
        const key = await keystore.createVaultKey();
        try {
          await openVault(key);
        } finally {
          key.fill(0);
        }
      } catch (e) {
        closeSession();
        set({ status: 'setup', busy: false, error: e instanceof Error ? e.message : 'Setup failed.' });
      }
    },

    unlock: async () => {
      if (get().busy || get().status !== 'locked') return;
      set({ busy: true, error: null });
      try {
        const caps = await getAuthCapabilities();
        set({ caps });
        const auth = await authenticate('Unlock Kestrel Vault');
        // A device with no screen lock can't authenticate; the user accepted
        // that during setup, so we let them in rather than lock them out.
        const allowed = auth.ok || (auth.reason === 'unavailable' && get().settings.insecureAcknowledged);
        if (!allowed) {
          set({
            busy: false,
            error:
              auth.ok || auth.reason === 'cancelled'
                ? null
                : auth.reason === 'unavailable'
                  ? 'Set up a screen lock on this device to unlock your vault.'
                  : 'Couldn’t verify it’s you. Try again.',
          });
          return;
        }
        const key = await keystore.readVaultKey();
        if (!key) {
          set({ status: 'setup', busy: false });
          return;
        }
        try {
          await openVault(key);
        } finally {
          key.fill(0);
        }
      } catch (e) {
        closeSession();
        set({ status: 'locked', busy: false, error: e instanceof Error ? e.message : 'Unlock failed.' });
      }
    },

    lock: () => {
      if (get().status !== 'unlocked') return;
      closeSession();
      clearImageCache();
      flushSensitiveClipboard();
      useVault.getState().clear();
      set({ status: 'locked', error: null, notice: null, autoLockSuspended: 0 });
    },

    confirmSensitive: async (reason, force = false) => {
      if (!force && !get().settings.revealRequiresAuth) return true;
      return get().withAutoLockSuspended(async () => {
        const res = await authenticate(reason);
        return res.ok || (res.reason === 'unavailable' && get().settings.insecureAcknowledged);
      });
    },

    updateSettings: async (patch) => {
      const settings = { ...get().settings, ...patch };
      set({ settings });
      await Promise.all(
        Object.entries(patch).map(([k, v]) => storage.writeSetting(k, JSON.stringify(v)))
      );
    },

    eraseEverything: async () => {
      closeSession();
      await storage.clearAllItems();
      await storage.clearSettings();
      deleteAllImages();
      purgePlaintextCaches();
      await keystore.destroyVaultKey();
      await flushSensitiveClipboard();
      useVault.getState().clear();
      set({ status: 'setup', settings: DEFAULT_SETTINGS, notice: null, error: null });
    },

    withAutoLockSuspended: async (fn) => {
      set((s) => ({ autoLockSuspended: s.autoLockSuspended + 1 }));
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        set((s) => ({ autoLockSuspended: Math.max(0, s.autoLockSuspended - 1) }));
      };
      // A native hand-off that never calls back (lost activity result, a
      // second launch replacing the first) must not keep auto-lock suspended
      // for the rest of the session.
      const ceiling = setTimeout(release, SUSPEND_CEILING_MS);
      try {
        return await fn();
      } finally {
        clearTimeout(ceiling);
        // Give the OS a beat to report the app as active again before re-arming.
        setTimeout(release, 800);
      }
    },

    dismissNotice: () => set({ notice: null }),
  };
});

/**
 * Opening the editor reveals every masked value and hidden photo, so with
 * “Ask before revealing” on it needs the same confirmation as tapping Show.
 */
export function confirmEdit(item: Parameters<typeof hasHiddenContent>[0]): Promise<boolean> {
  if (!hasHiddenContent(item)) return Promise.resolve(true);
  return useSession.getState().confirmSensitive('Edit this item');
}
