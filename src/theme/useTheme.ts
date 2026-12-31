import { createContext, useContext } from 'react';
import { themes, type Scheme, type Theme } from './theme';

export const ThemeContext = createContext<Theme>(themes.light);

/** Colours, type and shadows for the theme on screen now. Re-renders the caller when it changes. */
export const useTheme = () => useContext(ThemeContext);

/**
 * StyleSheet that depends on the theme: `const useStyles = themed(({ colors }) => StyleSheet.create({…}))`,
 * then `const styles = useStyles()` in the component. Built once per theme.
 */
export function themed<T>(build: (theme: Theme) => T): () => T {
  const cache: Partial<Record<Scheme, T>> = {};
  return function useStyles() {
    const theme = useTheme();
    return (cache[theme.scheme] ??= build(theme));
  };
}
