/**
 * Core data model (schema v2).
 *
 * A VaultItem is only ever persisted encrypted. Nothing in here — not even the
 * title or category — is written to disk in the clear.
 */

export type Category =
  | 'payment_card'
  | 'bank_account'
  | 'identity'
  | 'membership'
  | 'insurance'
  | 'flight'
  | 'train'
  | 'bus'
  | 'movie'
  | 'concert'
  | 'sports'
  | 'event'
  | 'other';

export type CategoryGroup = 'cards' | 'ids' | 'tickets' | 'other';

/**
 * What a field holds. The kind drives keyboard, input formatting, masking
 * strategy, and whether the field is sensitive by default.
 */
export type FieldKind =
  | 'text'
  | 'name'
  | 'card_number'
  | 'expiry' // MM/YY
  | 'cvv'
  | 'pin'
  | 'password'
  | 'account_number'
  | 'iban'
  | 'id_number'
  | 'code' // booking refs, member numbers, flight numbers
  | 'date' // YYYY-MM-DD
  | 'datetime' // YYYY-MM-DD HH:mm
  | 'phone'
  | 'email';

/**
 * Semantic role of a field within its category, used for presentation
 * (e.g. the big "SFO → JFK" on a boarding pass, or the name on a card face)
 * so it keeps working after the user renames a label.
 */
export type FieldRole = 'holder' | 'number' | 'expiry' | 'from' | 'to' | 'when' | 'venue' | 'seat' | 'issuer';

export interface VaultField {
  id: string;
  label: string;
  value: string;
  kind: FieldKind;
  /** Masked in the UI, excluded from search, clipboard auto-cleared. */
  sensitive: boolean;
  role?: FieldRole;
}

export type BarcodeFormat =
  | 'qr'
  | 'code128'
  | 'code39'
  | 'ean13'
  | 'ean8'
  | 'upc_a'
  | 'itf14'
  | 'codabar'
  | 'pdf417'
  | 'aztec'
  | 'datamatrix';

export interface VaultBarcode {
  value: string;
  format: BarcodeFormat;
}

export type Orientation = 'landscape' | 'portrait';

export interface VaultItem {
  id: string;
  schema: 2;
  category: Category;
  title: string;
  subtitle?: string;
  /** Palette key for the card face / ticket accent. */
  color?: string;
  favorite?: boolean;
  createdAt: number;
  updatedAt: number;
  fields: VaultField[];
  notes?: string;
  /** Ids of encrypted image blobs (see services/images). */
  images: { front?: string; back?: string };
  /**
   * Physical orientation of a card-shaped item. Many ID cards, staff badges
   * and some newer payment cards are vertical. Detected from the scan; absent
   * means landscape (all 1.x items and earlier 2.0 items).
   */
  orientation?: Orientation;
  /** Blur photos until revealed. Absent = category default (see photosHidden). */
  hidePhotos?: boolean;
  /**
   * Manual position within its home-screen card stack (lower comes first).
   * Absent = unarranged, so the card sits above the manually ordered ones
   * until the user drags it.
   */
  sortOrder?: number;
  barcode?: VaultBarcode;
}

export type DraftItem = Omit<VaultItem, 'id' | 'schema' | 'createdAt' | 'updatedAt'> & {
  id?: string;
  createdAt?: number;
};
