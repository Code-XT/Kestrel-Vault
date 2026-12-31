import { useEffect, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { useSession } from '@/store/sessionStore';
import { themes } from './theme';
import { ThemeContext } from './useTheme';

/** Follows the phone unless Settings › Appearance says otherwise. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const choice = useSession((s) => s.settings.appearance);
  const system = useColorScheme();
  const forced = choice === 'light' || choice === 'dark' ? choice : null;
  const theme = themes[forced ?? (system === 'dark' ? 'dark' : 'light')];

  // Native parts (keyboard, switches, the biometric sheet) follow the same choice.
  useEffect(() => {
    Appearance.setColorScheme?.(forced ?? 'unspecified');
  }, [forced]);

  // The window behind the screens, seen while the keyboard slides or a screen animates.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.bg).catch(() => {});
  }, [theme]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
