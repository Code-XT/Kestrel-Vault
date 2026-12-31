import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { type Colors, font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { Tap } from './Tap';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'inverse' | 'ghostInverse';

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

const labelColors = (colors: Colors): Record<Variant, string> => ({
  primary: colors.accentInk,
  secondary: colors.text,
  ghost: colors.link,
  danger: colors.danger,
  inverse: colors.paperInk,
  ghostInverse: colors.accentInk,
});

export function Button({
  label,
  onPress,
  icon,
  variant = 'primary',
  size = 'md',
  loading,
  disabled,
  style,
  accessibilityHint,
}: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const fg = labelColors(colors)[variant];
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

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    base: {
      minHeight: 48,
      paddingHorizontal: space.lg,
      borderRadius: radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    lg: { minHeight: 56, paddingHorizontal: space.xl },
    row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
    label: { fontSize: 16, fontFamily: font.bold, letterSpacing: -0.15 },
    labelLg: { fontSize: 18 },
    primary: { backgroundColor: colors.accent },
    secondary: { backgroundColor: colors.raised },
    ghost: { backgroundColor: 'transparent' },
    danger: { backgroundColor: colors.dangerSoft },
    // On cobalt or on a coloured ticket.
    inverse: { backgroundColor: colors.paper },
    ghostInverse: { backgroundColor: 'transparent' },
  }),
);
