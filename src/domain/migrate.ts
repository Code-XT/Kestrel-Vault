import { KINDS } from './fields';
import { newId } from './ids';
import { parseDateTime } from './dates';
import type { BarcodeFormat, Category, FieldKind, FieldRole, VaultField, VaultItem } from './types';

/** Shape written by Kestrel Vault 1.x. */
export interface LegacyItem {
  id: string;
  category: string;
  title: string;
  subtitle?: string;
  createdAt: number;
  updatedAt: number;
  frontImageUri?: string;
  backImageUri?: string;
  fields?: { id?: string; label?: string; value?: string; sensitive?: boolean; format?: string }[];
  barcodeValue?: string;
  barcodeType?: 'qr' | 'barcode';
  accentColor?: string;
  issuer?: string;
  network?: string;
}

const CATEGORY_MAP: Record<string, Category> = {
  payment_card: 'payment_card',
  identity_card: 'identity',
  loyalty_card: 'membership',
  flight: 'flight',
  train: 'train',
  bus: 'bus',
  movie: 'movie',
  concert: 'concert',
  sports: 'sports',
};

function guessField(label: string, value: string, format?: string): { kind: FieldKind; role?: FieldRole } {
  const l = label.toLowerCase();
  if (format === 'card_number') return { kind: 'card_number', role: 'number' };
  if (format === 'expiry') return { kind: 'expiry', role: 'expiry' };
  if (format === 'cvv') return { kind: 'cvv' };
  if (/name|holder/.test(l)) return { kind: 'name', role: 'holder' };
  if (/seat/.test(l)) return { kind: 'code', role: 'seat' };
  if (/departure|showtime|date|time/.test(l)) {
    return parseDateTime(value) ? { kind: 'datetime', role: 'when' } : { kind: 'text' };
  }
  if (/pnr|ref|gate|coach|screen|section|row|number/.test(l)) return { kind: 'code' };
  return { kind: 'text' };
}

export interface MigrationResult {
  item: VaultItem;
  /** Plaintext image files from 1.x that still need to be encrypted and linked. */
  legacyImages: { front?: string; back?: string };
}

export function isLegacyItem(raw: unknown): raw is LegacyItem {
  return !!raw && typeof raw === 'object' && (raw as { schema?: number }).schema !== 2;
}

export function migrateLegacyItem(old: LegacyItem): MigrationResult {
  const category = CATEGORY_MAP[old.category] ?? 'other';
  const fields: VaultField[] = (old.fields ?? []).map((f) => {
    const label = f.label?.trim() || 'Field';
    const value = f.value ?? '';
    const { kind, role } = guessField(label, value, f.format);
    return {
      id: f.id ?? newId('f_'),
      label,
      value,
      kind,
      role,
      // Keep the user's explicit choice, but never downgrade a kind that is
      // inherently secret (a v1 CVV saved as non-sensitive becomes sensitive).
      sensitive: Boolean(f.sensitive) || KINDS[kind].sensitive,
    };
  });

  if (old.issuer && !fields.some((f) => f.role === 'issuer')) {
    fields.push({ id: newId('f_'), label: 'Issuer', value: old.issuer, kind: 'text', role: 'issuer', sensitive: false });
  }

  const barcodeFormat: BarcodeFormat = old.barcodeType === 'barcode' ? 'code128' : 'qr';

  return {
    item: {
      id: old.id,
      schema: 2,
      category,
      title: old.title || 'Untitled',
      subtitle: old.subtitle,
      createdAt: old.createdAt || Date.now(),
      updatedAt: old.updatedAt || Date.now(),
      fields,
      images: {},
      barcode: old.barcodeValue ? { value: old.barcodeValue, format: barcodeFormat } : undefined,
    },
    legacyImages: { front: old.frontImageUri, back: old.backImageUri },
  };
}
