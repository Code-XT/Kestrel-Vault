import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';
import type { Category } from '@/domain/types';
import type { Swatch } from '@/theme/palette';
import { font } from '@/theme/theme';

/**
 * What is printed on each kind of card, in the second ink of its colour:
 * a kestrel's fanned tail on payment cards, engraved waves on bank accounts,
 * a passport rosette on IDs, a big initial on memberships, shields on insurance.
 */
export const CardArt = React.memo(function CardArt({
  category,
  s,
  width: w,
  height: h,
  title,
}: {
  category: Category;
  s: Swatch;
  width: number;
  height: number;
  title: string;
}) {
  if (category === 'membership') {
    const initial = [...title.trim()][0]?.toUpperCase() ?? '';
    const size = Math.max(w, h) * 0.98;
    return (
      <View
        style={styles.fill}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text
          allowFontScaling={false}
          style={[
            styles.initial,
            { color: s.deep, fontSize: size, lineHeight: size, right: -w * 0.04, top: h * 0.5 - size * 0.42 },
          ]}
        >
          {initial}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.fill} pointerEvents="none">
      <Svg width={w} height={h}>
        {category === 'bank_account' ? (
          <Waves w={w} h={h} color={s.deep} />
        ) : category === 'identity' ? (
          <G x={w * 0.8} y={h * 0.56}>
            {Array.from({ length: 14 }, (_, i) => (
              <Ellipse
                key={i}
                rx={Math.min(w, h) * 0.62}
                ry={Math.min(w, h) * 0.2}
                rotation={(i * 180) / 14}
                stroke={s.deep}
                strokeWidth={2}
                fill="none"
              />
            ))}
          </G>
        ) : category === 'insurance' ? (
          <G x={w * 0.78} y={h * 0.58}>
            {[1, 0.76, 0.52, 0.28].map((k, i) => (
              <Path key={k} d={shield(Math.min(w, h) * 0.66 * k)} fill={i % 2 ? s.base : s.deep} />
            ))}
          </G>
        ) : (
          <Tail w={w} h={h} s={s} />
        )}
      </Svg>
    </View>
  );
});

function shield(r: number) {
  return `M0 ${-r}Q${r * 0.5} ${-r * 0.72} ${r * 0.9} ${-r * 0.7}V${r * 0.05}Q${r * 0.86} ${r * 0.72} 0 ${r * 1.08}Q${-r * 0.86} ${r * 0.72} ${-r * 0.9} ${r * 0.05}V${-r * 0.7}Q${-r * 0.5} ${-r * 0.72} 0 ${-r}Z`;
}

/** Tail feathers spread for a hover, with the dark band near the tips. */
function Tail({ w, h, s }: { w: number; h: number; s: Swatch }) {
  const long = Math.max(w, h);
  const L = long * 0.72;
  const b = long * 0.085;
  return (
    <G x={w * 1.02} y={h * 1.1}>
      {Array.from({ length: 7 }, (_, i) => (
        <G key={i} rotation={184 + i * 13.5}>
          <Path
            d={`M0 0L${L * 0.86} ${-b}Q${L} ${-b * 0.9} ${L} 0Q${L} ${b * 0.9} ${L * 0.86} ${b}Z`}
            fill={s.deep}
            stroke={s.base}
            strokeWidth={2.5}
          />
          <Path
            d={`M${L * 0.74} ${-b * 0.86}L${L * 0.83} ${-b * 0.965}V${b * 0.965}L${L * 0.74} ${b * 0.86}Z`}
            fill={s.base}
          />
        </G>
      ))}
    </G>
  );
}

function Waves({ w, h, color }: { w: number; h: number; color: string }) {
  const lines = 13;
  return (
    <>
      {Array.from({ length: lines }, (_, i) => {
        const amp = h * 0.13 * Math.cos((i / (lines - 1)) * Math.PI);
        const y = h * 0.62;
        const q = w / 4;
        return (
          <Path
            key={i}
            d={`M${-q * 0.5} ${y}q${q / 2} ${-amp * 2} ${q} 0t${q} 0t${q} 0t${q} 0t${q} 0`}
            stroke={color}
            strokeWidth={2}
            fill="none"
          />
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  initial: { position: 'absolute', fontFamily: font.heavy, includeFontPadding: false },
});
