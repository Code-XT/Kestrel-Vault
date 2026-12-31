import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { type Colors, font, hitSlop, radii } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { swatch } from '@/theme/palette';
import { Tap } from './Tap';

// ---------------------------------------------------------------- IconButton

export function IconButton({
  icon,
  onPress,
  label,
  tone = 'default',
  size = 40,
  disabled,
}: {
  icon: keyof typeof Feather.glyphMap;
  onPress: () => void;
  label: string;
  tone?: 'default' | 'accent' | 'danger' | 'bare' | 'onAccent' | 'onAccentActive';
  size?: number;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const fg =
    tone === 'accent'
      ? colors.link
      : tone === 'onAccentActive'
        ? colors.paperInk
        : tone === 'danger'
          ? colors.danger
          : tone === 'onAccent'
            ? colors.accentInk
            : colors.text;
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      hitSlop={hitSlop}
      style={[
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
        tone !== 'bare' && {
          backgroundColor:
            tone === 'onAccent' ? colors.lining : tone === 'onAccentActive' ? colors.paper : colors.raised,
        },
      ]}
    >
      <Feather name={icon} size={Math.round(size * 0.45)} color={fg} />
    </Tap>
  );
}

// ---------------------------------------------------------------- Badge

export type Tone = 'neutral' | 'accent' | 'warning' | 'danger' | 'success';

const toneColors = (colors: Colors): Record<Tone, { fg: string; bg: string }> => ({
  neutral: { fg: colors.textDim, bg: colors.raised },
  accent: { fg: colors.link, bg: colors.accentSoft },
  warning: { fg: colors.warning, bg: colors.warningSoft },
  danger: { fg: colors.danger, bg: colors.dangerSoft },
  success: { fg: colors.success, bg: colors.successSoft },
});

export function Badge({
  text,
  tone = 'neutral',
  icon,
}: {
  text: string;
  tone?: Tone;
  icon?: keyof typeof Feather.glyphMap;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const t = toneColors(colors)[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      {icon && <Feather name={icon} size={11} color={t.fg} />}
      <Text style={[styles.badgeText, { color: t.fg }]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------- Chip

export function Chip({
  label,
  active,
  onPress,
  count,
  icon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  count?: number;
  icon?: keyof typeof Feather.glyphMap;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Tap
      onPress={onPress}
      haptic
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}
    >
      {icon && <Feather name={icon} size={13} color={active ? colors.accentInk : colors.textDim} />}
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
      {count !== undefined && count > 0 && (
        <Text style={[styles.chipCount, active && styles.chipTextActive]}>{count}</Text>
      )}
    </Tap>
  );
}

// ---------------------------------------------------------------- Segmented

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Tap
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            haptic
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{o.label}</Text>
          </Tap>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- CategoryTile

export function CategoryTile({ icon, color, size = 44 }: { icon: string; color?: string; size?: number }) {
  const { colors } = useTheme();
  const s = swatch(color);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: s.base,
        borderWidth: 1,
        borderColor: colors.cardEdge,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons name={icon as never} size={size * 0.5} color={s.ink} />
    </View>
  );
}

// ---------------------------------------------------------------- Card surface

export function Surface({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return <View style={[styles.surface, style]}>{children}</View>;
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginLeft: inset }} />;
}

const useStyles = themed(({ colors, scheme }) =>
  StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radii.pill,
      alignSelf: 'flex-start',
    },
    badgeText: { fontSize: 12, fontFamily: font.semibold, fontVariant: ['tabular-nums'] },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 40,
      paddingHorizontal: 17,
      borderRadius: radii.pill,
      backgroundColor: colors.surface,
    },
    chipActive: { backgroundColor: colors.accent },
    chipText: { color: colors.text, fontSize: 15, fontFamily: font.semibold, letterSpacing: -0.1 },
    chipTextActive: { color: colors.accentInk },
    chipCount: { color: colors.textMute, fontSize: 12, fontFamily: font.bold, fontVariant: ['tabular-nums'] },
    segmented: {
      flexDirection: 'row',
      backgroundColor: colors.raised,
      borderRadius: radii.md,
      padding: 3,
      gap: 3,
    },
    segment: { flex: 1, height: 38, borderRadius: radii.md - 3, alignItems: 'center', justifyContent: 'center' },
    segmentActive: { backgroundColor: scheme === 'dark' ? colors.accent : colors.surface },
    segmentText: { color: colors.textDim, fontSize: 14.5, fontFamily: font.semibold },
    segmentTextActive: { color: scheme === 'dark' ? colors.accentInk : colors.accent },
    surface: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      overflow: 'hidden',
    },
  }),
);
