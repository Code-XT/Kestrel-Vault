import React, { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { KINDS, renderField } from '@/domain/fields';
import type { VaultField } from '@/domain/types';
import { useReveal } from '@/hooks/useReveal';
import { copyText } from '@/services/clipboard';
import { useSession } from '@/store/sessionStore';
import { space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { IconButton } from './ui/primitives';
import { Tap } from './ui/Tap';
import { toast } from './ui/Toast';

/**
 * One detail value. Non-sensitive values are just shown, tap to copy.
 * Sensitive ones are masked with an explicit eye toggle; copying them
 * doesn't require revealing (the value never has to appear on screen), and
 * the clipboard is wiped after the configured delay.
 */
export const FieldRow = React.memo(function FieldRow({ field }: { field: VaultField }) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { revealed, toggle } = useReveal(`Reveal ${field.label}`);
  const clearSeconds = useSession((s) => s.settings.clipboardClearSeconds);
  const confirmSensitive = useSession((s) => s.confirmSensitive);
  const mono = KINDS[field.kind].mono;

  const copy = useCallback(async () => {
    if (field.sensitive && !(await confirmSensitive(`Copy ${field.label}`))) return;
    await copyText(field.value, { sensitive: field.sensitive, clearAfterMs: clearSeconds * 1000 });
    toast(
      field.sensitive && clearSeconds > 0
        ? `${field.label} copied, clears in ${clearSeconds}s`
        : `${field.label} copied`,
      'copy',
    );
  }, [field, clearSeconds, confirmSensitive]);

  const shown = renderField(field, revealed);

  return (
    <Tap
      onPress={field.sensitive ? toggle : copy}
      onLongPress={copy}
      delayLongPress={350}
      pressedStyle={{ transform: [] }}
      accessibilityLabel={`${field.label}, ${field.sensitive && !revealed ? 'hidden' : shown}`}
      accessibilityHint={field.sensitive ? 'Tap to show or hide. Long press to copy.' : 'Tap to copy.'}
      style={styles.row}
    >
      <View style={styles.text}>
        <View style={styles.labelRow}>
          <Text style={type.overline}>{field.label}</Text>
          {field.sensitive && <Feather name="lock" size={10} color={colors.textMute} />}
        </View>
        <Text
          style={[type.value, mono && type.mono, styles.value, field.sensitive && !revealed && styles.masked]}
          selectable={!field.sensitive || revealed}
        >
          {shown}
        </Text>
      </View>
      <View style={styles.actions}>
        {field.sensitive && (
          <IconButton
            icon={revealed ? 'eye-off' : 'eye'}
            label={revealed ? `Hide ${field.label}` : `Reveal ${field.label}`}
            onPress={toggle}
            tone="bare"
            size={36}
          />
        )}
        <IconButton icon="copy" label={`Copy ${field.label}`} onPress={copy} tone="bare" size={36} />
      </View>
    </Tap>
  );
});

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: space.md,
      paddingLeft: space.lg,
      paddingRight: space.sm,
      minHeight: 68,
    },
    text: { flex: 1, gap: 2 },
    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    value: { fontSize: 19 },
    masked: { color: colors.textDim, letterSpacing: 2 },
    actions: { flexDirection: 'row', alignItems: 'center' },
  }),
);
