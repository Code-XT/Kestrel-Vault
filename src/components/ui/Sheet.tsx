import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { PrivacyShield } from './PrivacyShield';

/** Bottom sheet built on the native Modal (slide animation, back-button dismiss). */
export function Sheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}>
          <View style={styles.grabber} />
          {title && <Text style={[type.title, subtitle ? styles.title : styles.titleAlone]}>{title}</Text>}
          {subtitle && <Text style={[type.small, styles.subtitle]}>{subtitle}</Text>}
          {children}
        </View>
      </KeyboardAvoidingView>
      <PrivacyShield />
    </Modal>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    flex: { flex: 1, justifyContent: 'flex-end' },
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radii.xl,
      borderTopRightRadius: radii.xl,
      paddingHorizontal: space.xl,
      paddingTop: space.sm,
      maxHeight: '92%',
    },
    grabber: {
      alignSelf: 'center',
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.lineStrong,
      marginBottom: space.lg,
    },
    title: { marginBottom: space.xs },
    titleAlone: { marginBottom: space.lg },
    subtitle: { marginBottom: space.lg, lineHeight: 19 },
  }),
);
