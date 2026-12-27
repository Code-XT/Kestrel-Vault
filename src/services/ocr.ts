import TextRecognition from '@react-native-ml-kit/text-recognition';
import { extractDocumentDetails, type CardOcrResult } from '@/domain/ocrParse';
import type { Category } from '@/domain/types';

/**
 * On-device text recognition (ML Kit; nothing leaves the phone). Needs a
 * development/production build — it isn't available in Expo Go, in which
 * case this resolves to an empty result and the user fills fields manually.
 */
export async function recogniseCard(imageUri: string, category: Category = 'payment_card'): Promise<CardOcrResult> {
  try {
    const result = await TextRecognition.recognize(imageUri);
    return extractDocumentDetails(result.text ?? '', category);
  } catch (e) {
    console.warn('OCR unavailable; falling back to manual entry', e);
    return {};
  }
}
