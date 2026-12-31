import { useRef } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import type { BarcodeFormat, VaultBarcode } from '@/domain/types';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { Button } from './ui/Button';
import { IconButton } from './ui/primitives';

const TYPES: BarcodeType[] = [
  'qr',
  'pdf417',
  'aztec',
  'datamatrix',
  'code128',
  'code39',
  'ean13',
  'ean8',
  'upc_a',
  'itf14',
  'codabar',
];

function toFormat(t: string): BarcodeFormat {
  const k = t.toLowerCase().replace(/[^a-z0-9]/g, '');
  const map: Record<string, BarcodeFormat> = {
    qr: 'qr',
    pdf417: 'pdf417',
    aztec: 'aztec',
    datamatrix: 'datamatrix',
    code128: 'code128',
    code39: 'code39',
    ean13: 'ean13',
    ean8: 'ean8',
    upca: 'upc_a',
    itf14: 'itf14',
    codabar: 'codabar',
  };
  return map[k] ?? 'qr';
}

/**
 * In-app camera scanner. Runs inside our own process (no app switch), so it
 * doesn't trip auto-lock; frames never leave the device.
 */
export function ScannerModal({
  visible,
  onClose,
  onScanned,
}: {
  visible: boolean;
  onClose: () => void;
  onScanned: (b: VaultBarcode) => void;
}) {
  const { type } = useTheme();
  const styles = useStyles();
  const [permission, requestPermission] = useCameraPermissions();
  const insets = useSafeAreaInsets();
  const done = useRef(false);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      onShow={() => (done.current = false)}
      statusBarTranslucent
    >
      <View style={styles.root}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: TYPES }}
            onBarcodeScanned={({ data, type: t }) => {
              if (done.current || !data) return;
              done.current = true;
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              onScanned({ value: data, format: toFormat(String(t)) });
            }}
          />
        ) : (
          <View style={styles.permission}>
            <Text style={[type.title, { textAlign: 'center' }]}>Camera access</Text>
            <Text style={[type.small, { textAlign: 'center', lineHeight: 20 }]}>
              Kestrel uses the camera only to read the code on your pass. Nothing is recorded or uploaded.
            </Text>
            <Button label="Allow camera" onPress={requestPermission} />
          </View>
        )}

        {permission?.granted && (
          <View style={styles.overlay} pointerEvents="none">
            <View style={styles.frame} />
            <Text style={styles.hint}>Point at the QR code or barcode</Text>
          </View>
        )}

        <View style={[styles.close, { top: insets.top + space.md }]}>
          <IconButton icon="x" label="Close scanner" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: '#000' },
    permission: { flex: 1, justifyContent: 'center', padding: space.xxl, gap: space.lg, backgroundColor: colors.bg },
    overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: space.xl },
    frame: {
      width: '72%',
      aspectRatio: 1,
      borderRadius: radii.xl,
      borderWidth: 3,
      borderColor: 'rgba(255,255,255,0.9)',
    },
    hint: { color: '#fff', fontSize: 15, fontFamily: font.semibold, textShadowColor: '#000', textShadowRadius: 6 },
    close: { position: 'absolute', right: space.lg },
  }),
);
