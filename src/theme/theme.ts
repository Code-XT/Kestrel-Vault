import { Platform, type TextStyle } from 'react-native';

/**
 * Kestrel design tokens.
 *
 * The wallet idea: a black leather inside, neutral greys for structure, and
 * colour only where the user's own cards and tickets put it. Interface chrome
 * stays monochrome; green, amber and red appear only as status.
 */
export const colors = {
  bg: '#000000',
  surface: '#141416', // grouped lists, sheets
  raised: '#212124', // controls on a surface
  sunken: '#0A0A0B', // inputs
  line: 'rgba(255,255,255,0.08)',
  lineStrong: 'rgba(255,255,255,0.16)',

  text: '#F5F5F3',
  textDim: '#A1A1A6',
  textMute: '#6B6B70',

  // Primary actions are ink-on-paper: white fill, black label.
  accent: '#F5F5F3',
  accentInk: '#000000',
  accentSoft: 'rgba(255,255,255,0.08)',

  success: '#4CC38A',
  warning: '#F0B357',
  warningSoft: 'rgba(240,179,87,0.13)',
  danger: '#FF6961',
  dangerSoft: 'rgba(255,105,97,0.13)',

  scrim: 'rgba(0,0,0,0.66)',
};

export const radii = { xs: 6, sm: 10, md: 12, lg: 16, xl: 24, pill: 999 };

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };

/**
 * System type (SF Pro / Roboto): native, nothing to download. Hierarchy comes
 * from size and weight; labels are sentence case, never tracked capitals.
 */
export const type = {
  display: { fontSize: 34, fontWeight: '700', letterSpacing: -0.9, color: colors.text },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.45, color: colors.text },
  heading: { fontSize: 17, fontWeight: '600', letterSpacing: -0.25, color: colors.text },
  body: { fontSize: 16, fontWeight: '400', letterSpacing: -0.1, color: colors.text },
  bodyStrong: { fontSize: 16, fontWeight: '600', letterSpacing: -0.15, color: colors.text },
  small: { fontSize: 14, fontWeight: '400', color: colors.textDim },
  caption: { fontSize: 12.5, fontWeight: '500', color: colors.textMute },
  /** Section and group label: quiet, sentence case. */
  overline: { fontSize: 13.5, fontWeight: '600', letterSpacing: -0.1, color: colors.textDim },
  value: { fontSize: 16, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  /** Card numbers, codes: the body face with fixed-width digits and a little air. */
  mono: { fontSize: 16, fontWeight: '500', letterSpacing: 0.6, color: colors.text, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

export const shadow = {
  card: Platform.select({
    ios: { shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
    default: { elevation: 8 },
  }),
  float: Platform.select({
    ios: { shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
    default: { elevation: 8 },
  }),
};

export const hitSlop = { top: 10, bottom: 10, left: 10, right: 10 };
