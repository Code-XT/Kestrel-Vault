import { useState } from 'react';
import { ActivityIndicator, Image, Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useImage } from '@/hooks/useImage';
import { useReveal } from '@/hooks/useReveal';
import { radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { IconButton } from './ui/primitives';
import { PrivacyShield } from './ui/PrivacyShield';
import { Tap } from './ui/Tap';

/**
 * Thumbnail for an encrypted photo. Photos that expose sensitive data (card
 * fronts, ID scans) aren't even decrypted until the user asks to see them.
 * Tap a visible photo to view it full-screen.
 */
export function SecurePhoto({
  id,
  label,
  sensitive,
  portrait,
}: {
  id: string;
  label: string;
  sensitive: boolean;
  portrait?: boolean;
}) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const { revealed, reveal } = useReveal(`Show ${label.toLowerCase()} photo`);
  const visible = !sensitive || revealed;
  const { uri, loading } = useImage(id, visible);
  const [viewer, setViewer] = useState(false);
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.wrap}>
      <Tap
        style={[styles.thumb, { aspectRatio: portrait ? 1 / 1.586 : 1.586 }]}
        onPress={() => (visible ? uri && setViewer(true) : reveal())}
        accessibilityLabel={visible ? `View ${label} photo` : `Reveal ${label} photo`}
        pressedStyle={{ transform: [] }}
      >
        {visible && uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : visible && loading ? (
          <ActivityIndicator color={colors.textDim} />
        ) : (
          <View style={styles.locked}>
            <Feather name="eye-off" size={18} color={colors.textDim} />
            <Text style={type.caption}>Tap to reveal</Text>
          </View>
        )}
      </Tap>
      <Text style={[type.caption, styles.label]}>{label}</Text>

      <Modal visible={viewer} animationType="fade" onRequestClose={() => setViewer(false)} statusBarTranslucent>
        <View style={styles.viewer}>
          {uri && <Image source={{ uri }} style={styles.full} resizeMode="contain" />}
          <View style={[styles.close, { top: insets.top + space.md }]}>
            <IconButton icon="x" label="Close" onPress={() => setViewer(false)} />
          </View>
        </View>
        <PrivacyShield />
      </Modal>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    wrap: { flex: 1, gap: 6 },
    thumb: {
      borderRadius: radii.md,
      backgroundColor: colors.raised,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.line,
    },
    locked: { alignItems: 'center', gap: 6 },
    label: { paddingHorizontal: 2 },
    viewer: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
    full: { width: '100%', height: '80%' },
    close: { position: 'absolute', right: space.lg },
  }),
);
