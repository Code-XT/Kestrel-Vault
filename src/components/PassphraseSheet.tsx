import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radii, space } from '@/theme/theme';
import { useTheme } from '@/theme/useTheme';
import { Button } from './ui/Button';
import { Sheet } from './ui/Sheet';
import { TextField } from './ui/TextField';
import { IconButton } from './ui/primitives';

/** Rough strength estimate: length + character variety, penalising obvious repeats. */
export function passphraseStrength(p: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!p) return { score: 0, label: '' };
  let pool = 0;
  if (/[a-z]/.test(p)) pool += 26;
  if (/[A-Z]/.test(p)) pool += 26;
  if (/\d/.test(p)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(p)) pool += 33;
  const unique = new Set(p).size;
  const bits = Math.log2(Math.max(pool, 2)) * Math.min(p.length, unique * 2);
  if (bits < 40) return { score: 1, label: 'Weak' };
  if (bits < 60) return { score: 2, label: 'Fair' };
  if (bits < 80) return { score: 3, label: 'Good' };
  return { score: 4, label: 'Strong' };
}

export const MIN_PASSPHRASE = 10;

/**
 * Collects the backup passphrase. When creating a backup it must be typed
 * twice and meet a minimum length — it can't be recovered if forgotten.
 */
export function PassphraseSheet({
  visible,
  mode,
  title,
  onCancel,
  onSubmit,
  busy,
}: {
  visible: boolean;
  mode: 'create' | 'enter';
  title: string;
  onCancel: () => void;
  onSubmit: (passphrase: string) => void;
  busy?: boolean;
}) {
  return (
    <Sheet
      visible={visible}
      onClose={busy ? () => {} : onCancel}
      title={title}
      subtitle={
        mode === 'create'
          ? 'This passphrase encrypts the backup before it leaves your phone. It can’t be recovered — without it the backup is unreadable, by anyone.'
          : 'Enter the passphrase you chose when you made this backup.'
      }
    >
      {/* Mounted only while open, so typed passphrases never linger in state. */}
      {visible && <PassphraseForm mode={mode} onSubmit={onSubmit} busy={busy} />}
    </Sheet>
  );
}

function PassphraseForm({
  mode,
  onSubmit,
  busy,
}: {
  mode: 'create' | 'enter';
  onSubmit: (passphrase: string) => void;
  busy?: boolean;
}) {
  const { colors, type } = useTheme();
  const meter = [colors.lineStrong, colors.danger, colors.warning, colors.link, colors.success];
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);

  const strength = passphraseStrength(pass);
  const creating = mode === 'create';
  const tooShort = creating && pass.length > 0 && pass.length < MIN_PASSPHRASE;
  const mismatch = creating && confirm.length > 0 && confirm !== pass;
  const valid = creating ? pass.length >= MIN_PASSPHRASE && confirm === pass && strength.score >= 2 : pass.length > 0;

  return (
    <View style={{ gap: space.md }}>
      <TextField
        value={pass}
        onChangeText={setPass}
        placeholder="Passphrase"
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        importantForAutofill="no"
        autoFocus
        error={tooShort ? `Use at least ${MIN_PASSPHRASE} characters — a few unrelated words works well.` : null}
        right={
          <IconButton
            icon={show ? 'eye-off' : 'eye'}
            label={show ? 'Hide' : 'Show'}
            tone="bare"
            size={36}
            onPress={() => setShow((s) => !s)}
          />
        }
      />
      {creating && pass.length > 0 && (
        <View style={styles.meterRow}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={[styles.meter, { backgroundColor: i <= strength.score ? meter[strength.score] : colors.line }]}
            />
          ))}
          <Text style={[type.caption, { color: meter[strength.score], width: 52, textAlign: 'right' }]}>
            {strength.label}
          </Text>
        </View>
      )}
      {creating && (
        <TextField
          value={confirm}
          onChangeText={setConfirm}
          placeholder="Repeat passphrase"
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          importantForAutofill="no"
          error={mismatch ? 'Passphrases don’t match' : null}
        />
      )}
      <Button
        label={creating ? 'Encrypt & continue' : 'Unlock backup'}
        icon="lock"
        size="lg"
        onPress={() => onSubmit(pass)}
        disabled={!valid}
        loading={busy}
        style={{ marginTop: space.sm }}
      />
      {busy && (
        <Text style={[type.caption, { textAlign: 'center' }]}>Deriving key — this takes a moment on purpose.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meter: { flex: 1, height: 4, borderRadius: radii.pill },
});
