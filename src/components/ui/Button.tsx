import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radii, space } from '@/theme/theme';
import { Tap } from './Tap';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

interface Props {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Feather.glyphMap;
  variant?: Variant;
  size?: 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}

const FG: Record<Variant, string> = {
  primary: colors.accentInk,
  secondary: colors.text,
  ghost: colors.accent,
  danger: colors.danger,
};

export function Button({ label, onPress, icon, variant = 'primary', size = 'md', loading, disabled, style, accessibilityHint }: Props) {
  const fg = FG[variant];
  return (
    <Tap
      onPress={onPress}
      disabled={disabled || loading}
      haptic
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={[styles.base, size === 'lg' && styles.lg, styles[variant], style]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Feather name={icon} size={size === 'lg' ? 18 : 16} color={fg} />}
          <Text style={[styles.label, size === 'lg' && styles.labelLg, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 46,
    paddingHorizontal: space.lg,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lg: { minHeight: 54, paddingHorizontal: space.xl, borderRadius: radii.lg - 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  label: { fontSize: 15.5, fontWeight: '600', letterSpacing: -0.15 },
  labelLg: { fontSize: 16.5 },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: colors.raised },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: colors.dangerSoft },
});
