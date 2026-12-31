import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { luhnValid } from '@/domain/cards';
import { formatDate, formatTime, hasTime, parseCardExpiry, parseDateTime } from '@/domain/dates';
import { displayValue, formatInput, KINDS } from '@/domain/fields';
import type { VaultField } from '@/domain/types';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { IconButton } from './ui/primitives';
import { Tap } from './ui/Tap';
import { DatePickerSheet, type PickerKind } from './DatePickerSheet';

const SECRET_INPUT = new Set(['cvv', 'pin', 'password']);
const PICKER_KINDS = new Set<string>(['date', 'datetime', 'expiry']);

/** Human form of a picked value; raw text if it doesn't parse (e.g. typed in 1.x). */
function pickedLabel(kind: PickerKind, value: string): string {
  if (!value) return '';
  if (kind === 'expiry') return value;
  const d = parseDateTime(value);
  if (!d) return value;
  return kind === 'datetime' && hasTime(value)
    ? `${formatDate(d, { year: true })} · ${formatTime(d)}`
    : formatDate(d, { year: true });
}

export function validateField(f: Pick<VaultField, 'kind' | 'value'>): string | null {
  const v = f.value.trim();
  if (!v) return null;
  switch (f.kind) {
    case 'card_number':
      return v.replace(/\D/g, '').length >= 12 && !luhnValid(v)
        ? 'This number doesn’t pass the card checksum — check for a typo.'
        : null;
    case 'expiry':
      return v.length >= 4 && !parseCardExpiry(v) ? 'Use MM/YY' : null;
    case 'date':
      return parseDateTime(v) ? null : 'Use YYYY-MM-DD';
    case 'datetime':
      return parseDateTime(v) ? null : 'Use YYYY-MM-DD HH:mm (time optional)';
    case 'email':
      return /^\S+@\S+\.\S+$/.test(v) ? null : 'That doesn’t look like an email address';
    default:
      return null;
  }
}

/**
 * Editable field. Template fields have a fixed label; custom fields let you
 * name them. The lock pill toggles masking for this one value.
 */
export const FieldEditor = React.memo(function FieldEditor({
  field,
  placeholder,
  custom,
  dragHandle,
  onChange,
  onRemove,
}: {
  field: VaultField;
  placeholder?: string;
  custom?: boolean;
  /** Rendered before the label (the list's reorder grip). */
  dragHandle?: React.ReactNode;
  onChange: (next: VaultField) => void;
  onRemove?: () => void;
}) {
  const { colors, scheme, type } = useTheme();
  const styles = useStyles();
  const kind = KINDS[field.kind];
  const [showSecret, setShowSecret] = useState(false);
  const [touched, setTouched] = useState(false);
  const [picking, setPicking] = useState(false);
  const picker = PICKER_KINDS.has(field.kind) ? (field.kind as PickerKind) : null;
  const secret = SECRET_INPUT.has(field.kind);
  const error = touched ? validateField(field) : null;
  const shown =
    field.kind === 'card_number' || field.kind === 'iban' ? displayValue(field.kind, field.value) : field.value;

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        {dragHandle}
        {custom ? (
          <TextInput
            value={field.label}
            onChangeText={(label) => onChange({ ...field, label })}
            placeholder="Field name"
            placeholderTextColor={colors.textMute}
            style={[type.overline, styles.labelInput]}
            autoCapitalize="words"
            keyboardAppearance={scheme}
            accessibilityLabel="Field name"
          />
        ) : (
          <Text style={[type.overline, { flex: 1 }]}>{field.label}</Text>
        )}
        <Tap
          onPress={() => onChange({ ...field, sensitive: !field.sensitive })}
          haptic
          accessibilityRole="switch"
          accessibilityState={{ checked: field.sensitive }}
          accessibilityLabel={`Mask ${field.label || 'field'}`}
          style={[styles.pill, field.sensitive && styles.pillOn]}
        >
          <Feather
            name={field.sensitive ? 'lock' : 'unlock'}
            size={11}
            color={field.sensitive ? colors.link : colors.textMute}
          />
          <Text style={[styles.pillText, field.sensitive && { color: colors.link }]}>
            {field.sensitive ? 'Masked' : 'Visible'}
          </Text>
        </Tap>
        {onRemove && (
          <IconButton icon="x" label={`Remove ${field.label || 'field'}`} tone="bare" size={30} onPress={onRemove} />
        )}
      </View>

      {picker ? (
        <Tap
          onPress={() => setPicking(true)}
          style={[styles.box, !!validateField(field) && { borderColor: colors.danger }]}
          pressedStyle={{ transform: [], backgroundColor: colors.raised }}
          accessibilityLabel={`${field.label}: ${pickedLabel(picker, field.value) || 'not set'}`}
          accessibilityHint="Opens a picker"
        >
          <Text
            style={[
              styles.input,
              styles.pickedText,
              picker === 'expiry' && type.mono,
              !field.value && { color: colors.textMute },
            ]}
            numberOfLines={1}
          >
            {pickedLabel(picker, field.value) ||
              (picker === 'expiry' ? 'MM/YY' : picker === 'datetime' ? 'Pick date & time' : 'Pick a date')}
          </Text>
          <Feather
            name={picker === 'datetime' ? 'clock' : 'calendar'}
            size={17}
            color={colors.textDim}
            style={styles.pickIcon}
          />
        </Tap>
      ) : (
        <View style={[styles.box, !!error && { borderColor: colors.danger }]}>
          <TextInput
            value={shown}
            onChangeText={(t) => onChange({ ...field, value: formatInput(field.kind, t, shown) })}
            onBlur={() => setTouched(true)}
            placeholder={placeholder ?? kind.label}
            placeholderTextColor={colors.textMute}
            keyboardType={kind.keyboard}
            autoCapitalize={kind.autoCapitalize}
            autoCorrect={false}
            maxLength={kind.maxLength}
            secureTextEntry={secret && !showSecret}
            // Keep secrets out of keyboard learning, autofill and suggestions.
            autoComplete="off"
            importantForAutofill={field.sensitive ? 'no' : 'auto'}
            textContentType="none"
            keyboardAppearance={scheme}
            selectionColor={colors.link}
            accessibilityLabel={field.label}
            style={[styles.input, kind.mono && type.mono]}
          />
          {secret && (
            <IconButton
              icon={showSecret ? 'eye-off' : 'eye'}
              label={showSecret ? 'Hide' : 'Show'}
              tone="bare"
              size={36}
              onPress={() => setShowSecret((s) => !s)}
            />
          )}
        </View>
      )}
      {picker
        ? validateField(field) && <Text style={styles.error}>{validateField(field)}</Text>
        : error && <Text style={styles.error}>{error}</Text>}
      {picking && picker && (
        <DatePickerSheet
          kind={picker}
          title={field.label || KINDS[field.kind].label}
          value={field.value}
          onPick={(value) => onChange({ ...field, value })}
          onClose={() => setPicking(false)}
        />
      )}
    </View>
  );
});

const useStyles = themed(({ colors, type }) =>
  StyleSheet.create({
    wrap: { gap: 6 },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      minHeight: 30,
    },
    labelInput: { flex: 1, paddingVertical: 2, color: colors.textDim },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      height: 24,
      borderRadius: radii.pill,
      backgroundColor: colors.raised,
    },
    pillOn: { backgroundColor: colors.accentSoft },
    pillText: { fontSize: 11, fontFamily: font.bold, color: colors.textMute },
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      borderWidth: 1.5,
      borderColor: colors.line,
      paddingRight: space.xs,
    },
    input: {
      flex: 1,
      color: colors.text,
      fontFamily: font.regular,
      fontSize: 17,
      paddingHorizontal: space.md,
      paddingVertical: 12,
      minHeight: 48,
    },
    pickedText: { textAlignVertical: 'center', lineHeight: 22 },
    pickIcon: { marginRight: space.sm },
    error: { ...type.caption, color: colors.warning, paddingHorizontal: 2 },
  }),
);
