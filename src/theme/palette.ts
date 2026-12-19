/**
 * Item colours. Each is a two-stop gradient tuned so white text stays above
 * WCAG AA on both stops, plus a tint for small icon tiles on dark surfaces.
 */
export interface Swatch {
  key: string;
  label: string;
  from: string;
  to: string;
  tint: string;
}

export const SWATCHES: Swatch[] = [
  { key: 'midnight', label: 'Midnight', from: '#2A3A6B', to: '#121A33', tint: '#8DB6FF' },
  { key: 'graphite', label: 'Graphite', from: '#3B3F4A', to: '#16181D', tint: '#B7BDCB' },
  { key: 'slate', label: 'Slate', from: '#36506A', to: '#16222F', tint: '#9CC3E6' },
  { key: 'sky', label: 'Sky', from: '#1F6FB2', to: '#0D2F52', tint: '#7CC4FF' },
  { key: 'teal', label: 'Teal', from: '#127A73', to: '#08332F', tint: '#5FD9CB' },
  { key: 'forest', label: 'Forest', from: '#2D6A45', to: '#0F2A1B', tint: '#7FD9A1' },
  { key: 'amber', label: 'Amber', from: '#9A6416', to: '#3D2508', tint: '#F6C36B' },
  { key: 'ember', label: 'Ember', from: '#A8452A', to: '#40160B', tint: '#FF9C7A' },
  { key: 'rose', label: 'Rose', from: '#9C3460', to: '#3A1024', tint: '#FF8DB9' },
  { key: 'violet', label: 'Violet', from: '#6744B8', to: '#25164A', tint: '#B9A0FF' },
];

const BY_KEY = Object.fromEntries(SWATCHES.map((s) => [s.key, s]));

export function swatch(key?: string): Swatch {
  return (key && BY_KEY[key]) || SWATCHES[0];
}
