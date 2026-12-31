import { StyleSheet, View } from 'react-native';
import { create } from 'zustand';
import { WalletMark } from '@/components/Wallet';
import { themed, useTheme } from '@/theme/useTheme';

/**
 * What the app switcher snapshot shows instead of the vault. Native modals
 * (sheets, dialogs, photo viewers, the present screen on iOS) draw above the
 * root view, so each of them renders its own copy of the shield.
 */
export const usePrivacyShield = create<{ obscured: boolean }>(() => ({ obscured: false }));

export const setObscured = (obscured: boolean) => usePrivacyShield.setState({ obscured });

export function PrivacyShield() {
  const { colors } = useTheme();
  const styles = useStyles();
  const obscured = usePrivacyShield((s) => s.obscured);
  if (!obscured) return null;
  return (
    <View style={styles.shield} pointerEvents="none">
      <WalletMark size={84} color={colors.accentInk} />
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    shield: {
      ...StyleSheet.absoluteFill,
      zIndex: 1000,
      elevation: 1000,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
  }),
);
