import type { Category, CategoryGroup, FieldKind, FieldRole } from './types';

export interface FieldTemplate {
  label: string;
  kind: FieldKind;
  role?: FieldRole;
  /** Override the kind's default sensitivity. */
  sensitive?: boolean;
  placeholder?: string;
}

export interface CategoryDef {
  key: Category;
  label: string;
  group: CategoryGroup;
  /** MaterialCommunityIcons glyph name. */
  icon: string;
  /** Default palette key (see theme/palette). */
  color: string;
  /** Rendered as a physical card (credit-card aspect) vs a ticket stub. */
  shape: 'card' | 'ticket' | 'plain';
  /**
   * Default for hiding this kind of item's photos until revealed. Only payment
   * cards default to hidden; any item can override it (VaultItem.hidePhotos).
   */
  sensitivePhotos: boolean;
  supportsBarcode: boolean;
  /** Offer OCR auto-fill when a front photo is added. */
  ocr: boolean;
  titlePlaceholder: string;
  fields: FieldTemplate[];
}

const dt = 'YYYY-MM-DD HH:mm';

export const CATEGORIES: Record<Category, CategoryDef> = {
  payment_card: {
    key: 'payment_card',
    label: 'Payment card',
    group: 'cards',
    icon: 'credit-card-outline',
    color: 'midnight',
    shape: 'card',
    sensitivePhotos: true,
    supportsBarcode: false,
    ocr: true,
    titlePlaceholder: 'e.g. Everyday Visa',
    fields: [
      { label: 'Cardholder', kind: 'name', role: 'holder' },
      { label: 'Card number', kind: 'card_number', role: 'number' },
      { label: 'Expiry', kind: 'expiry', role: 'expiry' },
      { label: 'CVV', kind: 'cvv' },
      { label: 'Issuer', kind: 'text', role: 'issuer', placeholder: 'Bank name' },
    ],
  },
  bank_account: {
    key: 'bank_account',
    label: 'Bank account',
    group: 'cards',
    icon: 'bank-outline',
    color: 'forest',
    shape: 'card',
    sensitivePhotos: false,
    supportsBarcode: false,
    ocr: false,
    titlePlaceholder: 'e.g. Joint checking',
    fields: [
      { label: 'Account holder', kind: 'name', role: 'holder' },
      { label: 'Bank', kind: 'text', role: 'issuer' },
      { label: 'Account number', kind: 'account_number', role: 'number' },
      { label: 'IBAN', kind: 'iban' },
      { label: 'BIC / SWIFT', kind: 'code' },
      { label: 'Routing / sort code', kind: 'code' },
    ],
  },
  identity: {
    key: 'identity',
    label: 'ID document',
    group: 'ids',
    icon: 'card-account-details-outline',
    color: 'slate',
    shape: 'card',
    sensitivePhotos: false,
    supportsBarcode: false,
    ocr: false,
    titlePlaceholder: "e.g. Passport, Driver's licence",
    fields: [
      { label: 'Full name', kind: 'name', role: 'holder' },
      { label: 'Document number', kind: 'id_number', role: 'number' },
      { label: 'Date of birth', kind: 'date' },
      { label: 'Issued', kind: 'date' },
      { label: 'Expires', kind: 'date', role: 'expiry' },
      { label: 'Issuing country', kind: 'text', role: 'issuer' },
    ],
  },
  membership: {
    key: 'membership',
    label: 'Loyalty & membership',
    group: 'cards',
    icon: 'star-circle-outline',
    color: 'amber',
    shape: 'card',
    sensitivePhotos: false,
    supportsBarcode: true,
    ocr: false,
    titlePlaceholder: 'e.g. Gym, Coffee rewards',
    fields: [
      { label: 'Member', kind: 'name', role: 'holder' },
      { label: 'Member number', kind: 'code', role: 'number' },
      { label: 'Tier', kind: 'text' },
      { label: 'Valid until', kind: 'date', role: 'expiry' },
    ],
  },
  insurance: {
    key: 'insurance',
    label: 'Insurance',
    group: 'ids',
    icon: 'shield-check-outline',
    color: 'teal',
    shape: 'card',
    sensitivePhotos: false,
    supportsBarcode: false,
    ocr: false,
    titlePlaceholder: 'e.g. Health insurance',
    fields: [
      { label: 'Insured', kind: 'name', role: 'holder' },
      { label: 'Provider', kind: 'text', role: 'issuer' },
      { label: 'Policy number', kind: 'id_number', role: 'number' },
      { label: 'Group number', kind: 'code' },
      { label: 'Valid until', kind: 'date', role: 'expiry' },
      { label: 'Claims phone', kind: 'phone' },
    ],
  },
  flight: {
    key: 'flight',
    label: 'Flight',
    group: 'tickets',
    icon: 'airplane',
    color: 'sky',
    shape: 'ticket',
    sensitivePhotos: false,
    supportsBarcode: true,
    ocr: false,
    titlePlaceholder: 'e.g. Trip to Lisbon',
    fields: [
      { label: 'From', kind: 'code', role: 'from', placeholder: 'SFO' },
      { label: 'To', kind: 'code', role: 'to', placeholder: 'JFK' },
      { label: 'Departure', kind: 'datetime', role: 'when', placeholder: dt },
      { label: 'Flight', kind: 'code', placeholder: 'UA 1234' },
      { label: 'Booking ref', kind: 'code' },
      { label: 'Seat', kind: 'code', role: 'seat' },
      { label: 'Gate', kind: 'code' },
      { label: 'Terminal', kind: 'code' },
      { label: 'Boarding', kind: 'text', placeholder: '17:45' },
    ],
  },
  train: {
    key: 'train',
    label: 'Train',
    group: 'tickets',
    icon: 'train',
    color: 'sky',
    shape: 'ticket',
    sensitivePhotos: false,
    supportsBarcode: true,
    ocr: false,
    titlePlaceholder: 'e.g. Paris weekend',
    fields: [
      { label: 'From', kind: 'text', role: 'from' },
      { label: 'To', kind: 'text', role: 'to' },
      { label: 'Departure', kind: 'datetime', role: 'when', placeholder: dt },
      { label: 'Train', kind: 'code' },
      { label: 'Booking ref', kind: 'code' },
      { label: 'Coach', kind: 'code' },
      { label: 'Seat', kind: 'code', role: 'seat' },
    ],
  },
  bus: {
    key: 'bus',
    label: 'Bus & coach',
    group: 'tickets',
    icon: 'bus',
    color: 'sky',
    shape: 'ticket',
    sensitivePhotos: false,
    supportsBarcode: true,
    ocr: false,
    titlePlaceholder: 'e.g. Airport shuttle',
    fields: [
      { label: 'From', kind: 'text', role: 'from' },
      { label: 'To', kind: 'text', role: 'to' },
      { label: 'Departure', kind: 'datetime', role: 'when', placeholder: dt },
      { label: 'Operator', kind: 'text' },
      { label: 'Booking ref', kind: 'code' },
      { label: 'Seat', kind: 'code', role: 'seat' },
    ],
  },
  movie: {
    key: 'movie',
    label: 'Movie',
    group: 'tickets',
    icon: 'movie-open-outline',
    color: 'violet',
    shape: 'ticket',
    sensitivePhotos: false,
    supportsBarcode: true,
    ocr: false,
    titlePlaceholder: 'Film title',
    fields: [
      { label: 'Cinema', kind: 'text', role: 'venue' },
      { label: 'Showtime', kind: 'datetime', role: 'when', placeholder: dt },
      { label: 'Screen', kind: 'code' },
      { label: 'Seats', kind: 'code', role: 'seat' },
      { label: 'Booking ref', kind: 'code' },
    ],
  },
  concert: {
    key: 'concert',
    label: 'Concert',
    group: 'tickets',
    icon: 'music',
    color: 'violet',
    shape: 'ticket',
    sensitivePhotos: false,
    supportsBarcode: true,
    ocr: false,
    titlePlaceholder: 'Artist or tour',
    fields: [
      { label: 'Venue', kind: 'text', role: 'venue' },
      { label: 'Doors', kind: 'datetime', role: 'when', placeholder: dt },
      { label: 'Section', kind: 'code' },
      { label: 'Row', kind: 'code' },
      { label: 'Seat', kind: 'code', role: 'seat' },
      { label: 'Order number', kind: 'code' },
    ],
  },
  sports: {
    key: 'sports',
    label: 'Sports',
    group: 'tickets',
    icon: 'stadium-variant',
    color: 'ember',
    shape: 'ticket',
    sensitivePhotos: false,
    supportsBarcode: true,
    ocr: false,
    titlePlaceholder: 'e.g. Home vs Away',
    fields: [
      { label: 'Venue', kind: 'text', role: 'venue' },
      { label: 'Kick-off', kind: 'datetime', role: 'when', placeholder: dt },
      { label: 'Gate', kind: 'code' },
      { label: 'Section', kind: 'code' },
      { label: 'Row', kind: 'code' },
      { label: 'Seat', kind: 'code', role: 'seat' },
    ],
  },
  event: {
    key: 'event',
    label: 'Event',
    group: 'tickets',
    icon: 'ticket-outline',
    color: 'rose',
    shape: 'ticket',
    sensitivePhotos: false,
    supportsBarcode: true,
    ocr: false,
    titlePlaceholder: 'e.g. Museum, Conference',
    fields: [
      { label: 'Venue', kind: 'text', role: 'venue' },
      { label: 'Starts', kind: 'datetime', role: 'when', placeholder: dt },
      { label: 'Ticket type', kind: 'text' },
      { label: 'Order number', kind: 'code' },
    ],
  },
  other: {
    key: 'other',
    label: 'Other',
    group: 'other',
    icon: 'archive-outline',
    color: 'graphite',
    shape: 'plain',
    sensitivePhotos: false,
    supportsBarcode: true,
    ocr: false,
    titlePlaceholder: 'Name this item',
    fields: [],
  },
};

export const CATEGORY_LIST: CategoryDef[] = Object.values(CATEGORIES);

export const GROUPS: { key: CategoryGroup; label: string }[] = [
  { key: 'cards', label: 'Cards & accounts' },
  { key: 'ids', label: 'IDs & documents' },
  { key: 'tickets', label: 'Tickets & passes' },
  { key: 'other', label: 'Other' },
];

export function categoryDef(c: Category): CategoryDef {
  return CATEGORIES[c] ?? CATEGORIES.other;
}

/** Whether an item's photos are blurred until revealed: its own setting, else its category's default. */
export function photosHidden(item: { category: Category; hidePhotos?: boolean }): boolean {
  return item.hidePhotos ?? categoryDef(item.category).sensitivePhotos;
}

/**
 * Whether opening the item shows anything normally kept hidden. The editor
 * shows masked values and hidden photos in full, so it sits behind the same
 * reveal check as tapping Show.
 */
export function hasHiddenContent(item: {
  category: Category;
  hidePhotos?: boolean;
  fields: { sensitive: boolean; value: string }[];
  images: { front?: string; back?: string };
}): boolean {
  const photos = !!(item.images.front || item.images.back) && photosHidden(item);
  return photos || item.fields.some((f) => f.sensitive && f.value.trim() !== '');
}

export function isTicket(c: Category): boolean {
  return categoryDef(c).group === 'tickets';
}
