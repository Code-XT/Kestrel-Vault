import TextRecognition from '@react-native-ml-kit/text-recognition';
import { extractCardDetails, type CardOcrResult } from '@/domain/ocrParse';

/**
 * On-device text recognition (ML Kit; nothing leaves the phone). Needs a
 * development/production build — it isn't available in Expo Go, in which
 * case this resolves to an empty result and the user fills fields manually.
 */
export async function recogniseCard(imageUri: string): Promise<CardOcrResult> {
  try {
    const result = await TextRecognition.recognize(imageUri);
    return extractCardDetails(result.text ?? '');
  } catch (e) {
    console.warn('OCR unavailable; falling back to manual entry', e);
    return {};
  }
}
