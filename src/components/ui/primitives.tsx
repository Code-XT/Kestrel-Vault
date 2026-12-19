import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, hitSlop, radii } from '@/theme/theme';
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
  tone?: 'default' | 'accent' | 'danger' | 'bare';
  size?: number;
  disabled?: boolean;
}) {
  const fg = tone === 'accent' ? colors.accent : tone === 'danger' ? colors.danger : colors.text;
  return (
    <Tap
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      hitSlop={hitSlop}
      style={[
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' },
        tone !== 'bare' && { backgroundColor: colors.raised },
      ]}
    >
      <Feather name={icon} size={Math.round(size * 0.45)} color={fg} />
    </Tap>
  );
}

// ---------------------------------------------------------------- Badge

export type Tone = 'neutral' | 'accent' | 'warning' | 'danger' | 'success';

const TONE: Record<Tone, { fg: string; bg: string }> = {
  neutral: { fg: colors.textDim, bg: 'rgba(255,255,255,0.06)' },
  accent: { fg: colors.accent, bg: colors.accentSoft },
  warning: { fg: colors.warning, bg: colors.warningSoft },
  danger: { fg: colors.danger, bg: colors.dangerSoft },
  success: { fg: colors.success, bg: 'rgba(76,195,138,0.13)' },
};

export function Badge({ text, tone = 'neutral', icon }: { text: string; tone?: Tone; icon?: keyof typeof Feather.glyphMap }) {
  const t = TONE[tone];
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
  const s = swatch(color);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: `${s.tint}1F`,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons name={icon as never} size={size * 0.5} color={s.tint} />
    </View>
  );
}

// ---------------------------------------------------------------- Card surface

export function Surface({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.surface, style]}>{children}</View>;
}

export function Divider({ inset = 0 }: { inset?: number }) {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginLeft: inset }} />;
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 15,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.accent },
  chipText: { color: colors.textDim, fontSize: 14, fontWeight: '600', letterSpacing: -0.1 },
  chipTextActive: { color: colors.accentInk },
  chipCount: { color: colors.textMute, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.sunken,
    borderRadius: radii.sm,
    padding: 3,
    gap: 3,
  },
  segment: { flex: 1, height: 32, borderRadius: radii.sm - 2, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: colors.raised },
  segmentText: { color: colors.textMute, fontSize: 13, fontWeight: '600' },
  segmentTextActive: { color: colors.text },
  surface: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
});

