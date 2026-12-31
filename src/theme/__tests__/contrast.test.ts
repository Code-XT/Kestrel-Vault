import { SWATCHES } from '../palette';
import { themes } from '../theme';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const AA = 4.5;

describe.each(['light', 'dark'] as const)('%s theme', (scheme) => {
  const c = themes[scheme].colors;

  it.each(['text', 'textDim', 'textMute', 'link', 'danger', 'warning', 'success'] as const)(
    '%s is readable on the desk and on paper',
    (ink) => {
      expect(contrast(c[ink], c.bg)).toBeGreaterThanOrEqual(AA);
      expect(contrast(c[ink], c.surface)).toBeGreaterThanOrEqual(AA);
    }
  );

  it.each([
    ['accentInk', 'accent'],
    ['onAccentDim', 'accent'],
    ['dockInk', 'dock'],
    ['paperInk', 'paper'],
    ['paperDanger', 'paper'],
    ['mintInk', 'mint'],
    ['textDim', 'faded'],
    ['textDim', 'raised'],
    ['accentInk', 'dangerFill'],
  ] as const)('%s is readable on %s', (ink, ground) => {
    expect(contrast(c[ink], c[ground])).toBeGreaterThanOrEqual(AA);
  });
});

it.each(SWATCHES)('$label card stock keeps its text readable', ({ base, deep, ink }) => {
  expect(contrast(ink, base)).toBeGreaterThanOrEqual(AA);
  expect(contrast(ink, deep)).toBeGreaterThanOrEqual(AA);
});
