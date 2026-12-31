import { Platform, type TextStyle } from 'react-native';

/**
 * Kestrel design tokens.
 *
 * Two themes share one idea. The app is the wallet on its icon: a cobalt wallet lying on a pale desk.
 * Cobalt belongs to the wallet (pockets, the lock screen, primary actions);
 * everything else is paper and ink, and the only other colour comes from the
 * user's own cards and tickets. Mint marks what is happening now.
 */
const light = {
  bg: '#ECF0F9', // the desk
  surface: '#FFFFFF', // paper: grouped lists, sheets
  raised: '#E1E7F5', // controls on paper or desk
  sunken: '#F6F8FD', // inputs
  line: 'rgba(10,20,64,0.10)',
  lineStrong: 'rgba(10,20,64,0.22)',

  text: '#0A1440',
  textDim: '#464F73',
  textMute: '#5D6687',

  accent: '#0A48F5',
  accentInk: '#FFFFFF',
  /** Cobalt as text or an icon, where the fill colour would be too dark at night. */
  link: '#0A48F5',
  accentSoft: 'rgba(10,72,245,0.10)',

  /** Wallet interior, behind the cards. */
  lining: '#002CA8',
  /** Secondary text on cobalt. */
  onAccentDim: '#D3DEFF',
  /** White things lying on cobalt or a coloured card: the same day and night. */
  paper: '#FFFFFF',
  paperInk: '#0A1440',
  paperDanger: '#C0222B',
  /** Floating controls and toasts. */
  dock: '#0A1440',
  dockInk: '#FFFFFF',
  /** A ticket whose day has passed. */
  faded: '#C6CFE6',
  /** Switched-off track. */
  track: '#B4BDD6',
  mint: '#1DE9B6',
  mintInk: '#00382B',

  success: '#08704D',
  successSoft: 'rgba(8,112,77,0.12)',
  warning: '#865000',
  warningSoft: 'rgba(255,184,31,0.24)',
  danger: '#C0222B',
  dangerSoft: 'rgba(192,34,43,0.10)',
  /** Destructive buttons, under white text. */
  dangerFill: '#C0222B',

  /** Outline that lifts dark card stock off a dark desk. */
  cardEdge: 'transparent',

  scrim: 'rgba(5,12,48,0.55)',
};

export type Colors = typeof light;

/** The same wallet with the lights off: the desk goes night blue, the cobalt a shade deeper. */
const dark: Colors = {
  bg: '#0D1533',
  surface: '#1A2449',
  raised: '#2A3563',
  sunken: '#121B3D',
  line: 'rgba(214,224,255,0.12)',
  lineStrong: 'rgba(214,224,255,0.26)',

  text: '#EDF1FF',
  textDim: '#B6C0E0',
  textMute: '#98A3C8',

  accent: '#1546DB',
  accentInk: '#FFFFFF',
  link: '#9DB8FF',
  accentSoft: 'rgba(120,155,255,0.18)',

  lining: '#0B2A94',
  onAccentDim: '#D3DEFF',
  paper: '#FFFFFF',
  paperInk: '#0A1440',
  paperDanger: '#C0222B',
  dock: '#33407A',
  dockInk: '#FFFFFF',
  faded: '#2D3866',
  track: '#46507A',
  mint: '#1DE9B6',
  mintInk: '#00382B',

  success: '#5FD6A8',
  successSoft: 'rgba(95,214,168,0.16)',
  warning: '#FFC861',
  warningSoft: 'rgba(255,200,97,0.16)',
  danger: '#FF9292',
  dangerSoft: 'rgba(255,120,120,0.15)',
  dangerFill: '#C0222B',

  cardEdge: 'rgba(255,255,255,0.14)',

  scrim: 'rgba(2,4,16,0.72)',
};

export const radii = { xs: 6, sm: 10, md: 14, lg: 18, xl: 28, pill: 999 };

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };

/**
 * Atkinson Hyperlegible Next: drawn so 0/O, 1/l/I and 5/S can't be confused,
 * which is what a booking reference or an IBAN needs. Custom fonts on Android
 * pick their weight by family name, so use `font` and never `fontWeight`.
 */
export const font = {
  regular: 'Atkinson-Regular',
  medium: 'Atkinson-Medium',
  semibold: 'Atkinson-SemiBold',
  bold: 'Atkinson-Bold',
  heavy: 'Atkinson-ExtraBold',
} as const;

const typeFor = (colors: Colors) =>
  ({
    display: { fontSize: 36, lineHeight: 40, fontFamily: font.heavy, letterSpacing: -1, color: colors.text },
    title: { fontSize: 25, lineHeight: 30, fontFamily: font.heavy, letterSpacing: -0.5, color: colors.text },
    heading: { fontSize: 18, fontFamily: font.bold, letterSpacing: -0.2, color: colors.text },
    body: { fontSize: 16.5, fontFamily: font.regular, color: colors.text },
    bodyStrong: { fontSize: 16.5, fontFamily: font.bold, letterSpacing: -0.1, color: colors.text },
    small: { fontSize: 14.5, fontFamily: font.regular, color: colors.textDim },
    caption: { fontSize: 13, fontFamily: font.medium, color: colors.textMute },
    /** Section and field label: quiet, sentence case. */
    overline: { fontSize: 14, fontFamily: font.semibold, color: colors.textDim },
    value: { fontSize: 17, fontFamily: font.semibold, color: colors.text, fontVariant: ['tabular-nums'] },
    /** Card numbers, codes: the body face with fixed-width digits and a little air. */
    mono: {
      fontSize: 17,
      fontFamily: font.semibold,
      letterSpacing: 0.6,
      color: colors.text,
      fontVariant: ['tabular-nums'],
    },
  }) satisfies Record<string, TextStyle>;

const shadowFor = (SHADE: string) => ({
  card: Platform.select({
    ios: { shadowColor: SHADE, shadowOpacity: 0.28, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
    default: { elevation: 5, shadowColor: SHADE },
  }),
  float: Platform.select({
    ios: { shadowColor: SHADE, shadowOpacity: 0.24, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
    default: { elevation: 10, shadowColor: SHADE },
  }),
});

export const hitSlop = { top: 10, bottom: 10, left: 10, right: 10 };

export type Scheme = 'light' | 'dark';

export const themes = {
  light: { scheme: 'light' as Scheme, colors: light, type: typeFor(light), shadow: shadowFor('#0A1B5C') },
  dark: { scheme: 'dark' as Scheme, colors: dark, type: typeFor(dark), shadow: shadowFor('#000000') },
};

export type Theme = (typeof themes)['light'];
