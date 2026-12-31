/**
 * Item colours: flat, printed card stock. `ink` is the text colour that stays
 * above WCAG AA on `base`; `deep` is a second pass of the same ink, used for
 * bands and printed artwork (never behind small text on its own).
 */
export interface Swatch {
  key: string;
  label: string;
  base: string;
  deep: string;
  ink: string;
}

export const SWATCHES: Swatch[] = [
  { key: 'midnight', label: 'Midnight', base: '#17235C', deep: '#0C143B', ink: '#FFFFFF' },
  { key: 'graphite', label: 'Graphite', base: '#363A45', deep: '#22252D', ink: '#FFFFFF' },
  { key: 'slate', label: 'Slate', base: '#45617F', deep: '#334A63', ink: '#FFFFFF' },
  { key: 'sky', label: 'Sky', base: '#0B6CBF', deep: '#07508F', ink: '#FFFFFF' },
  { key: 'teal', label: 'Teal', base: '#00746B', deep: '#00544E', ink: '#FFFFFF' },
  { key: 'forest', label: 'Forest', base: '#17643B', deep: '#0D4527', ink: '#FFFFFF' },
  { key: 'amber', label: 'Amber', base: '#FFB81F', deep: '#F09A00', ink: '#2B1A00' },
  { key: 'ember', label: 'Ember', base: '#C93A17', deep: '#9E2A0D', ink: '#FFFFFF' },
  { key: 'rose', label: 'Rose', base: '#CB2C66', deep: '#A01C4C', ink: '#FFFFFF' },
  { key: 'violet', label: 'Violet', base: '#6539DB', deep: '#4A24AD', ink: '#FFFFFF' },
];

const BY_KEY = Object.fromEntries(SWATCHES.map((s) => [s.key, s]));

export function swatch(key?: string): Swatch {
  return (key && BY_KEY[key]) || SWATCHES[0];
}
