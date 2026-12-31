import { useEffect } from 'react';
import { PrivacyShield } from '@/components/ui/PrivacyShield';
import { Image, Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import * as Brightness from 'expo-brightness';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useVault } from '@/store/vaultStore';
import { useImage } from '@/hooks/useImage';
import { BarcodeView, canRender } from '@/components/BarcodeView';
import { Button } from '@/components/ui/Button';
import { formatDate, formatTime } from '@/domain/dates';
import { font } from '@/theme/theme';
import { themed } from '@/theme/useTheme';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Present'>;

/**
 * Gate / till mode: white page, maximum brightness, screen kept awake, the
 * code as large as fits. Brightness is restored on the way out.
 */
export default function PresentScreen({ route, navigation }: Props) {
  const styles = useStyles();
  const item = useVault((s) => s.items[route.params.id]);
  const summary = useVault((s) => s.summaries[route.params.id]);
  const { width } = useWindowDimensions();
  useKeepAwake();

  useEffect(() => {
    let alive = true;
    let previous: number | null = null;
    Brightness.getBrightnessAsync()
      .then((b) => {
        if (!alive) return;
        previous = b;
        return Brightness.setBrightnessAsync(1);
      })
      .catch(() => {});
    return () => {
      alive = false;
      // Android: hand control back to the system (keeps auto-brightness working)
      // instead of pinning the window to a fixed value.
      if (Platform.OS === 'android') Brightness.restoreSystemBrightnessAsync().catch(() => {});
      else if (previous != null) Brightness.setBrightnessAsync(previous).catch(() => {});
    };
  }, []);

  const renderable = !!item?.barcode && canRender(item.barcode.format);
  // Boarding-pass formats can't be redrawn: show the saved photo of the pass instead.
  const { uri } = useImage(item?.images.front, !!item && !renderable);

  if (!item?.barcode) return null;

  return (
    <SafeAreaView style={styles.page}>
      <StatusBar style="dark" />
      <View style={styles.head}>
        <Text style={styles.title} numberOfLines={2}>
          {summary?.from && summary?.to ? `${summary.from} to ${summary.to}` : item.title}
        </Text>
        {summary?.when && (
          <Text style={styles.sub}>
            {formatDate(summary.when)}
            {summary.whenHasTime ? `, ${formatTime(summary.when)}` : ''}
            {summary.seat ? `, seat ${summary.seat}` : ''}
          </Text>
        )}
      </View>
      <View style={styles.code}>
        {renderable ? (
          <BarcodeView barcode={item.barcode} size={Math.min(width - 64, 340)} />
        ) : uri ? (
          <Image source={{ uri }} style={styles.photo} resizeMode="contain" />
        ) : (
          <BarcodeView barcode={item.barcode} size={Math.min(width - 64, 340)} />
        )}
      </View>
      <View style={styles.foot}>
        <Button label="Done" size="lg" onPress={navigation.goBack} style={styles.done} />
      </View>
      {/* On iOS this screen is a native modal above the root shield. */}
      <PrivacyShield />
    </SafeAreaView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: '#fff' },
    head: { paddingHorizontal: 28, paddingTop: 24, gap: 4 },
    title: { color: '#000', fontSize: 38, lineHeight: 42, fontFamily: font.heavy, letterSpacing: -0.5 },
    sub: { color: '#333', fontSize: 18, fontFamily: font.semibold },
    code: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    photo: { width: '92%', height: '90%' },
    foot: { padding: 24 },
    done: { backgroundColor: colors.paperInk },
  }),
);
