import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Header } from '@/components/ui/Header';
import { Row, Section, SwitchRow } from '@/components/ui/Section';
import { Segmented } from '@/components/ui/primitives';
import { toast } from '@/components/ui/Toast';
import { confirm, notify } from '@/components/ui/Dialog';
import { PassphraseSheet } from '@/components/PassphraseSheet';
import { methodLabel } from '@/services/biometrics';
import { BACKUP_PBKDF2_ITERATIONS } from '@/services/crypto';
import { InvalidBackupError, WrongPassphraseError } from '@/services/backup';
import {
  currentGoogleAccount,
  restoreGoogleSession,
  signInToGoogle,
  signOutOfGoogle,
  type GoogleAccount,
} from '@/services/googleDrive';
import {
  backupToDrive,
  exportToFile,
  pickBackupFile,
  restoreFromDrive,
  restoreFromFileContents,
  type RestoreSummary,
} from '@/services/vaultBackup';
import { relativeDay } from '@/domain/dates';
import { useSession } from '@/store/sessionStore';
import { useVault } from '@/store/vaultStore';
import { space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;
type Pending = 'drive-backup' | 'drive-restore' | 'file-export' | 'file-import';

function Control({ label, detail, children }: { label: string; detail?: string; children: ReactNode }) {
  const { type } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.control}>
      <Text style={type.body}>{label}</Text>
      {detail && <Text style={[type.caption, { marginTop: 2, lineHeight: 16 }]}>{detail}</Text>}
      <View style={{ marginTop: space.md }}>{children}</View>
    </View>
  );
}

function describeRestore(r: RestoreSummary) {
  const parts = [];
  if (r.added) parts.push(`${r.added} added`);
  if (r.updated) parts.push(`${r.updated} updated`);
  if (r.skipped) parts.push(`${r.skipped} already up to date`);
  if (r.rejected) parts.push(`${r.rejected} skipped because ${r.rejected === 1 ? 'it was' : 'they were'} damaged`);
  return parts.length ? parts.join(', ') : 'Nothing to restore';
}

function errorMessage(e: unknown) {
  if (e instanceof WrongPassphraseError || e instanceof InvalidBackupError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
}

export default function SettingsScreen({ navigation }: Props) {
  const styles = useStyles();
  const caps = useSession((s) => s.caps);
  const settings = useSession((s) => s.settings);
  const updateSettings = useSession((s) => s.updateSettings);
  const eraseEverything = useSession((s) => s.eraseEverything);
  const confirmSensitive = useSession((s) => s.confirmSensitive);
  const suspend = useSession((s) => s.withAutoLockSuspended);
  const count = useVault((s) => s.order.length);

  const [account, setAccount] = useState<GoogleAccount | null>(() => {
    try {
      return currentGoogleAccount();
    } catch {
      return null;
    }
  });
  const [pending, setPending] = useState<Pending | null>(null);
  const [importJson, setImportJson] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!account)
      restoreGoogleSession()
        .then(setAccount)
        .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    try {
      const a = await suspend(signInToGoogle);
      if (a) {
        setAccount(a);
        toast(`Connected ${a.email}`, 'cloud');
      }
    } catch (e) {
      notify('Couldn’t connect to Google', errorMessage(e), 'cloud-off');
    }
  };

  const disconnect = async () => {
    const ok = await confirm({
      title: 'Disconnect Google Drive?',
      message: 'Your existing backup stays in Drive. You can reconnect any time.',
      confirmLabel: 'Disconnect',
      icon: 'cloud-off',
    });
    if (!ok) return;
    await signOutOfGoogle().catch(() => {});
    setAccount(null);
  };

  /**
   * A backup is the whole vault under a passphrase of the exporter's choosing,
   * so it always needs the device unlock, whatever the reveal setting.
   */
  const startExport = async (kind: 'drive-backup' | 'file-export') => {
    if (await confirmSensitive('Back up your vault', true)) setPending(kind);
  };

  const startImport = async () => {
    try {
      const json = await suspend(pickBackupFile);
      if (!json) return;
      setImportJson(json);
      setPending('file-import');
    } catch (e) {
      notify('Couldn’t open file', errorMessage(e), 'file');
    }
  };

  const run = async (passphrase: string) => {
    setBusy(true);
    try {
      switch (pending) {
        case 'drive-backup': {
          const n = await backupToDrive(passphrase);
          await updateSettings({ lastBackupAt: Date.now() });
          toast(`Backed up ${n} item${n === 1 ? '' : 's'} to Google Drive`, 'upload-cloud');
          break;
        }
        case 'drive-restore': {
          const r = await restoreFromDrive(passphrase);
          if (!r) notify('No backup found', 'This Google account doesn’t have a Kestrel Vault backup yet.', 'cloud');
          else notify('Restore complete', describeRestore(r), 'check-circle');
          break;
        }
        case 'file-export': {
          await suspend(() => exportToFile(passphrase));
          await updateSettings({ lastBackupAt: Date.now() });
          break;
        }
        case 'file-import': {
          if (!importJson) break;
          const r = await restoreFromFileContents(importJson, passphrase);
          notify('Restore complete', describeRestore(r), 'check-circle');
          break;
        }
      }
      setPending(null);
      setImportJson(null);
    } catch (e) {
      // Keep the sheet open on a wrong passphrase so the user can retry.
      if (e instanceof WrongPassphraseError) notify('Wrong passphrase', e.message, 'key');
      else {
        setPending(null);
        setImportJson(null);
        notify('That didn’t work', errorMessage(e), 'alert-circle');
      }
    } finally {
      setBusy(false);
    }
  };

  const erase = async () => {
    const ok = await confirm({
      title: 'Erase everything?',
      message: `This permanently deletes ${count} item${count === 1 ? '' : 's'}, every photo, and the encryption key on this device. Backups you’ve made elsewhere aren’t touched.`,
      confirmLabel: 'Erase',
      destructive: true,
    });
    if (!ok) return;
    if (!(await confirmSensitive('Confirm erasing your vault', true))) return;
    await eraseEverything();
  };

  const creating = pending === 'drive-backup' || pending === 'file-export';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Header title="Settings" onBack={navigation.goBack} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Section title="Appearance">
          <Control label="Theme">
            <Segmented
              options={[
                { value: 'system', label: 'System' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
              value={settings.appearance}
              onChange={(appearance) => updateSettings({ appearance })}
            />
          </Control>
        </Section>

        <Section title="Security">
          <Row icon="shield" label="Unlock with" value={methodLabel(caps.method)} />
          <Control label="Auto-lock" detail="Lock the vault after leaving the app for…">
            <Segmented
              options={[
                { value: 0, label: 'Instantly' },
                { value: 30, label: '30 s' },
                { value: 60, label: '1 min' },
                { value: 300, label: '5 min' },
              ]}
              value={settings.autoLockSeconds}
              onChange={(v) => updateSettings({ autoLockSeconds: v })}
            />
          </Control>
          <SwitchRow
            icon="eye-off"
            label="Block screenshots"
            detail="Also hides the vault in the app switcher."
            value={settings.blockScreenshots}
            onChange={(v) => updateSettings({ blockScreenshots: v })}
          />
          <SwitchRow
            icon="key"
            label="Ask before revealing"
            detail="Require biometrics or your screen lock to show or copy a masked value."
            value={settings.revealRequiresAuth}
            onChange={async (v) => {
              // Turning protection off is itself sensitive.
              if (!v && !(await confirmSensitive('Turn off reveal protection', true))) return;
              updateSettings({ revealRequiresAuth: v });
            }}
          />
          <Control label="Re-hide revealed values after">
            <Segmented
              options={[
                { value: 15, label: '15 s' },
                { value: 30, label: '30 s' },
                { value: 60, label: '1 min' },
                { value: 0, label: 'Never' },
              ]}
              value={settings.autoHideSeconds}
              onChange={(v) => updateSettings({ autoHideSeconds: v })}
            />
          </Control>
          <Control
            label="Clear copied secrets after"
            detail="Only masked values are cleared, and only if they’re still on the clipboard."
          >
            <Segmented
              options={[
                { value: 20, label: '20 s' },
                { value: 45, label: '45 s' },
                { value: 90, label: '90 s' },
                { value: 0, label: 'Never' },
              ]}
              value={settings.clipboardClearSeconds}
              onChange={(v) => updateSettings({ clipboardClearSeconds: v })}
            />
          </Control>
        </Section>

        <Section
          title="Backup"
          footer={`Backups are encrypted on this phone with your passphrase (PBKDF2-SHA256, ${(BACKUP_PBKDF2_ITERATIONS / 1000).toFixed(0)}k rounds, AES-256-GCM) and include photos. Restoring merges — it never deletes, and keeps anything you changed here more recently.`}
        >
          <Row
            icon="clock"
            label="Last backup"
            value={settings.lastBackupAt ? relativeDay(new Date(settings.lastBackupAt)) : 'Never'}
          />
          {account ? (
            <Row
              icon="cloud"
              label="Google Drive"
              detail={account.email}
              value="Disconnect"
              onPress={disconnect}
              chevron={false}
            />
          ) : (
            <Row
              icon="cloud"
              label="Connect Google Drive"
              detail="Stored in a hidden app folder only Kestrel can see."
              onPress={connect}
            />
          )}
          {account && <Row icon="upload-cloud" label="Back up to Drive" onPress={() => startExport('drive-backup')} />}
          {account && (
            <Row icon="download-cloud" label="Restore from Drive" onPress={() => setPending('drive-restore')} />
          )}
          <Row
            icon="share"
            label="Export backup file"
            detail="Save or send an encrypted .kvault file."
            onPress={() => startExport('file-export')}
          />
          <Row icon="file-plus" label="Restore from file" onPress={startImport} />
        </Section>

        <Section title="About">
          <Row icon="lock" label="Vault encryption" value="AES-256-GCM" />
          <Row icon="cpu" label="Key storage" value="Hardware keystore" />
          <Row icon="archive" label="Items" value={String(count)} />
        </Section>

        <Section title="Danger zone">
          <Row
            icon="trash-2"
            label="Erase vault"
            detail="Delete everything on this device."
            destructive
            onPress={erase}
          />
        </Section>
      </ScrollView>

      <PassphraseSheet
        visible={pending !== null}
        mode={creating ? 'create' : 'enter'}
        title={creating ? 'Protect your backup' : 'Unlock backup'}
        busy={busy}
        onCancel={() => {
          setPending(null);
          setImportJson(null);
        }}
        onSubmit={run}
      />
    </SafeAreaView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    scroll: { paddingHorizontal: space.xl, paddingBottom: space.xxxl },
    control: { paddingHorizontal: space.lg, paddingVertical: space.md },
  }),
);
