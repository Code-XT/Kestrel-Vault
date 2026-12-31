import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Feather } from '@expo/vector-icons';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { Tap } from './ui/Tap';

/** The app icon's wallet, drawn so its openings show whatever is behind it. */
export function WalletMark({ size = 32, color: colorProp }: { size?: number; color?: string }) {
  const { colors } = useTheme();
  const color = colorProp ?? colors.accent;
  return (
    <Svg width={size} height={size * (238 / 298)} viewBox="0 0 298 238">
      <Path
        fill={color}
        fillRule="evenodd"
        d="M56 0H242Q298 0 298 56V182Q298 238 242 238H56Q0 238 0 182V56Q0 0 56 0Z
           M30 67V58Q30 30 62 30H236Q268 30 268 58V67Q252 60 236 60H62Q46 60 30 67Z
           M32 108Q38 90 62 90H236Q256 90 262 101L214 142Q206 150 196 147Z"
      />
    </Svg>
  );
}

/** How far the notch dips below the pocket's top edge. */
export const NOTCH = 34;

/**
 * The icon's off-centre notch, as the top edge of anything `w` wide: straight
 * lines from both top corners down to one low point, every corner rounded
 * tangentially so the edge reads as one cut.
 */
function notchedTop(w: number, r: number) {
  const vx = w * 0.66;
  const vy = NOTCH + 7; // the curve cuts the corner, so the vertex sits lower
  const soft = 30;
  const left = Math.hypot(vx, vy);
  const right = Math.hypot(w - vx, vy);
  const p = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;
  return [
    `M0 ${r}`,
    `Q0 0 ${p((vx / left) * r, (vy / left) * r)}`,
    `L${p(vx - (vx / left) * soft, vy - (vy / left) * soft)}`,
    `Q${p(vx, vy)} ${p(vx + ((w - vx) / right) * soft, vy - (vy / right) * soft)}`,
    `L${p(w - ((w - vx) / right) * r, (vy / right) * r)}`,
    `Q${w} 0 ${w} ${r}`,
  ].join('');
}

/** Notched top edge of a full-width sheet: the lip of the pocket a card was just pulled from. */
export function PocketLip() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const h = NOTCH + 14;
  return (
    <Svg width={width + 2} height={h} style={{ marginBottom: -2 }}>
      <Path d={`${notchedTop(width + 2, 22)}V${h}H0Z`} fill={colors.bg} />
    </Svg>
  );
}

/** A plain pocket front, `width` × `height`, with the notch on top. */
export function PocketShape({
  width,
  height,
  color: colorProp,
  square,
}: {
  width: number;
  height: number;
  color?: string;
  square?: boolean;
}) {
  const { colors } = useTheme();
  const color = colorProp ?? colors.accent;
  const r = square ? 0 : radii.xl;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Path
        d={`${notchedTop(width, 22)}V${height - r}Q${width} ${height} ${width - r} ${height}H${r}Q0 ${height} 0 ${height - r}Z`}
        fill={color}
      />
    </Svg>
  );
}

const FRONT = 118;

/** Width available to things inside a pocket. */
export function usePocketSize() {
  const { width: screen } = useWindowDimensions();
  const width = Math.min(screen - space.lg * 2, 480);
  return { width, inner: width - space.md * 2 };
}

/**
 * One wallet pocket on the home screen. Children stand in it, back to front,
 * and the cobalt front covers the lower `overlap` points of the last one.
 * Tapping the front opens the group as a plain list.
 */
export function Pocket({
  title,
  detail,
  overlap,
  open,
  settled,
  onPress,
  children,
}: {
  title: string;
  detail: string;
  overlap: number;
  /** 0 → contents tucked in, 1 → standing at full height. */
  open: SharedValue<number>;
  /** Done rising. Until then the pocket clips, so nothing shows below its front. */
  settled: boolean;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width } = usePocketSize();
  const rise = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - open.value) * 84 }] }));
  const covered = Math.min(overlap, FRONT - space.lg);
  return (
    <View style={[styles.pocket, { width }, !settled && styles.clip]}>
      <View style={styles.lining} />
      <Animated.View style={[styles.contents, rise]}>{children}</Animated.View>
      <Tap
        onPress={onPress}
        style={{ height: FRONT, marginTop: -covered }}
        pressedStyle={{ opacity: 1, transform: [] }}
        accessibilityLabel={`${title}, ${detail}`}
        accessibilityHint="Shows this pocket as a list"
      >
        <PocketShape width={width} height={FRONT} />
        <View style={styles.label}>
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.detail}>{detail}</Text>
          <Feather name="chevron-right" size={20} color={colors.onAccentDim} />
        </View>
      </Tap>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    pocket: { alignSelf: 'center', marginTop: space.xl },
    clip: { overflow: 'hidden', borderRadius: radii.xl },
    lining: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: FRONT + 26,
      borderRadius: radii.xl,
      backgroundColor: colors.lining,
    },
    contents: { alignItems: 'center' },
    label: {
      position: 'absolute',
      left: space.xl,
      right: space.lg,
      bottom: space.lg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.xs,
    },
    title: { flex: 1, color: colors.accentInk, fontFamily: font.heavy, fontSize: 27, letterSpacing: -0.6 },
    detail: { color: colors.onAccentDim, fontFamily: font.semibold, fontSize: 15.5, fontVariant: ['tabular-nums'] },
  }),
);
