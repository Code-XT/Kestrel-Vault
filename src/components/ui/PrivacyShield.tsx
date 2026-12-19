import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { create } from 'zustand';
import { colors } from '@/theme/theme';

/**
 * What the app switcher snapshot shows instead of the vault. Native modals
 * (sheets, dialogs, photo viewers, the present screen on iOS) draw above the
 * root view, so each of them renders its own copy of the shield.
 */
export const usePrivacyShield = create<{ obscured: boolean }>(() => ({ obscured: false }));

export const setObscured = (obscured: boolean) => usePrivacyShield.setState({ obscured });

export function PrivacyShield() {
  const obscured = usePrivacyShield((s) => s.obscured);
  if (!obscured) return null;
  return (
    <View style={styles.shield} pointerEvents="none">
      <MaterialCommunityIcons name="shield-lock-outline" size={48} color={colors.textDim} />
    </View>
  );
}

const styles = StyleSheet.create({
  shield: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
