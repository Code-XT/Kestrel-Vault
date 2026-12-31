import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Barcode from 'react-native-barcode-svg';
import type { BarcodeFormat, VaultBarcode } from '@/domain/types';
import { font } from '@/theme/theme';
import { themed } from '@/theme/useTheme';

/** JsBarcode format names for the 1D symbologies we can render. */
const LINEAR: Partial<Record<BarcodeFormat, string>> = {
  code128: 'CODE128',
  code39: 'CODE39',
  ean13: 'EAN13',
  ean8: 'EAN8',
  upc_a: 'UPC',
  itf14: 'ITF14',
  codabar: 'codabar',
};

export const BARCODE_FORMAT_LABEL: Record<BarcodeFormat, string> = {
  qr: 'QR code',
  code128: 'Code 128',
  code39: 'Code 39',
  ean13: 'EAN-13',
  ean8: 'EAN-8',
  upc_a: 'UPC-A',
  itf14: 'ITF-14',
  codabar: 'Codabar',
  pdf417: 'PDF417',
  aztec: 'Aztec',
  datamatrix: 'Data Matrix',
};

export function canRender(format: BarcodeFormat): boolean {
  return format === 'qr' || !!LINEAR[format];
}

/**
 * Always black-on-white: scanners at gates and tills need the contrast,
 * whatever the app theme. Boarding-pass formats (Aztec / PDF417) can't be
 * redrawn faithfully, so we say so and point at the saved photo instead.
 */
export const BarcodeView = React.memo(function BarcodeView({
  barcode,
  size = 180,
  showValue = true,
}: {
  barcode: VaultBarcode;
  size?: number;
  showValue?: boolean;
}) {
  const styles = useStyles();
  const linear = LINEAR[barcode.format];
  return (
    <View style={styles.paper} accessibilityLabel={`${BARCODE_FORMAT_LABEL[barcode.format]}: ${barcode.value}`}>
      {barcode.format === 'qr' ? (
        <QRCode value={barcode.value || ' '} size={size} backgroundColor="#fff" color="#000" ecl="M" quietZone={8} />
      ) : linear ? (
        <Barcode
          value={barcode.value}
          format={linear}
          height={size * 0.45}
          maxWidth={size * 1.6}
          singleBarWidth={2}
          lineColor="#000"
          backgroundColor="#fff"
          onError={() => {}}
        />
      ) : (
        <Text style={styles.unsupported}>
          {BARCODE_FORMAT_LABEL[barcode.format]} can’t be redrawn. Show the saved photo of the pass instead.
        </Text>
      )}
      {showValue && (
        <Text style={styles.value} selectable numberOfLines={2}>
          {barcode.value}
        </Text>
      )}
    </View>
  );
});

const useStyles = themed(({ type }) =>
  StyleSheet.create({
    paper: {
      backgroundColor: '#fff',
      borderRadius: 14,
      padding: 14,
      alignItems: 'center',
      gap: 8,
      alignSelf: 'center',
    },
    value: { ...type.mono, color: '#111', fontSize: 13, textAlign: 'center' },
    unsupported: {
      color: '#333',
      fontFamily: font.regular,
      fontSize: 14,
      textAlign: 'center',
      maxWidth: 220,
      lineHeight: 18,
    },
  }),
);
