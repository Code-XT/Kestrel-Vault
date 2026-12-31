import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { Tap } from './Tap';

export function Section({
  title,
  footer,
  children,
  right,
}: {
  title?: string;
  footer?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  const { type } = useTheme();
  const styles = useStyles();
  const kids = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.section}>
      {(title || right) && (
        <View style={styles.titleRow}>
          {title ? (
            <Text style={type.heading} accessibilityRole="header">
              {title}
            </Text>
          ) : (
            <View />
          )}
          {right}
        </View>
      )}
      <View style={styles.group}>
        {kids.map((child, i) => (
          <React.Fragment key={i}>
            {i > 0 && <View style={styles.sep} />}
            {child}
          </React.Fragment>
        ))}
      </View>
      {footer && <Text style={styles.footer}>{footer}</Text>}
    </View>
  );
}

interface RowProps {
  icon?: keyof typeof Feather.glyphMap;
  label: string;
  detail?: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  right?: React.ReactNode;
  chevron?: boolean;
}

export function Row({ icon, label, detail, value, onPress, destructive, right, chevron }: RowProps) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const fg = destructive ? colors.danger : colors.text;
  const content = (
    <View style={styles.row}>
      {icon && (
        <View style={[styles.iconWrap, destructive && { backgroundColor: colors.dangerSoft }]}>
          <Feather name={icon} size={16} color={destructive ? colors.danger : colors.textDim} />
        </View>
      )}
      <View style={styles.rowText}>
        <Text style={[type.body, { color: fg }]}>{label}</Text>
        {detail && <Text style={[type.caption, styles.detail]}>{detail}</Text>}
      </View>
      {value !== undefined && (
        <Text style={[type.small, styles.value]} numberOfLines={1}>
          {value}
        </Text>
      )}
      {right}
      {(chevron ?? !!onPress) && !right && <Feather name="chevron-right" size={18} color={colors.textMute} />}
    </View>
  );
  if (!onPress) return content;
  return (
    <Tap onPress={onPress} accessibilityLabel={label} pressedStyle={{ transform: [] }}>
      {content}
    </Tap>
  );
}

export function SwitchRow({
  icon,
  label,
  detail,
  value,
  onChange,
}: {
  icon?: keyof typeof Feather.glyphMap;
  label: string;
  detail?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <Row
      icon={icon}
      label={label}
      detail={detail}
      right={
        <Switch
          value={value}
          onValueChange={onChange}
          accessibilityLabel={label}
          trackColor={{ true: colors.accent, false: colors.track }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={colors.track}
        />
      }
    />
  );
}

const useStyles = themed(({ colors, type }) =>
  StyleSheet.create({
    section: { marginTop: space.xxl },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: space.xs,
      marginBottom: space.sm,
    },
    group: {
      backgroundColor: colors.surface,
      borderRadius: radii.lg,
      overflow: 'hidden',
    },
    sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginLeft: space.lg },
    footer: { ...type.caption, marginTop: space.sm, paddingHorizontal: space.xs, lineHeight: 18 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      minHeight: 58,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
    },
    iconWrap: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowText: { flex: 1 },
    detail: { marginTop: 1, lineHeight: 17 },
    value: { maxWidth: '45%', textAlign: 'right' },
  }),
);
