import type { CategoryDef, FieldTemplate } from './categories';
import { newId } from './ids';
import type { FieldKind, VaultField } from './types';

export interface KindDef {
  label: string;
  /** Sensitive by default: masked, excluded from search, clipboard auto-cleared. */
  sensitive: boolean;
  keyboard: 'default' | 'number-pad' | 'phone-pad' | 'email-address' | 'numbers-and-punctuation';
  autoCapitalize: 'none' | 'words' | 'characters' | 'sentences';
  /** Render in a monospaced / tabular face. */
  mono: boolean;
  maxLength?: number;
}

export const KINDS: Record<FieldKind, KindDef> = {
  text: { label: 'Text', sensitive: false, keyboard: 'default', autoCapitalize: 'sentences', mono: false },
  name: { label: 'Name', sensitive: false, keyboard: 'default', autoCapitalize: 'words', mono: false },
  card_number: { label: 'Card number', sensitive: true, keyboard: 'number-pad', autoCapitalize: 'none', mono: true, maxLength: 23 },
  expiry: { label: 'Expiry (MM/YY)', sensitive: false, keyboard: 'number-pad', autoCapitalize: 'none', mono: true, maxLength: 5 },
  cvv: { label: 'Security code', sensitive: true, keyboard: 'number-pad', autoCapitalize: 'none', mono: true, maxLength: 4 },
  pin: { label: 'PIN', sensitive: true, keyboard: 'number-pad', autoCapitalize: 'none', mono: true, maxLength: 12 },
  password: { label: 'Password', sensitive: true, keyboard: 'default', autoCapitalize: 'none', mono: true },
  account_number: { label: 'Account number', sensitive: true, keyboard: 'number-pad', autoCapitalize: 'none', mono: true },
  iban: { label: 'IBAN', sensitive: true, keyboard: 'default', autoCapitalize: 'characters', mono: true, maxLength: 42 },
  id_number: { label: 'ID number', sensitive: true, keyboard: 'default', autoCapitalize: 'characters', mono: true },
  code: { label: 'Code', sensitive: false, keyboard: 'default', autoCapitalize: 'characters', mono: true },
  date: { label: 'Date', sensitive: false, keyboard: 'numbers-and-punctuation', autoCapitalize: 'none', mono: false, maxLength: 10 },
  datetime: { label: 'Date & time', sensitive: false, keyboard: 'numbers-and-punctuation', autoCapitalize: 'none', mono: false, maxLength: 16 },
  phone: { label: 'Phone', sensitive: false, keyboard: 'phone-pad', autoCapitalize: 'none', mono: false },
  email: { label: 'Email', sensitive: false, keyboard: 'email-address', autoCapitalize: 'none', mono: false },
};

/** Kinds offered when the user adds a custom field. */
export const CUSTOM_FIELD_KINDS: FieldKind[] = ['text', 'code', 'password', 'pin', 'date', 'phone', 'email'];

export function fieldFromTemplate(t: FieldTemplate): VaultField {
  return {
    id: newId('f_'),
    label: t.label,
    value: '',
    kind: t.kind,
    role: t.role,
    sensitive: t.sensitive ?? KINDS[t.kind].sensitive,
  };
}

export function newCustomField(kind: FieldKind = 'text', label = ''): VaultField {
  return { id: newId('f_'), label, value: '', kind, sensitive: KINDS[kind].sensitive };
}

// ---------------------------------------------------------------- template matching

/**
 * Pairs saved fields with the category template they came from, one template
 * to one field. Roles are matched first (so a renamed template field still
 * claims its template), then labels for the rest. Fields that match nothing
 * are the user's own.
 *
 * Returns field id → template index in `def.fields`.
 */
export function matchTemplates(def: CategoryDef, fields: VaultField[]): Map<string, number> {
  const takenFields = new Set<string>();
  const takenTemplates = new Set<number>();
  const out = new Map<string, number>();
  const pair = (index: number, test: (f: VaultField) => boolean) => {
    if (takenTemplates.has(index)) return;
    const f = fields.find((f) => !takenFields.has(f.id) && test(f));
    if (!f) return;
    takenFields.add(f.id);
    takenTemplates.add(index);
    out.set(f.id, index);
  };
  def.fields.forEach((t, index) => {
    if (t.role) pair(index, (f) => f.role === t.role);
  });
  def.fields.forEach((t, index) => {
    pair(index, (f) => f.label.toLowerCase() === t.label.toLowerCase());
  });
  return out;
}

/**
 * The editor's field list. Saved fields keep the order the user arranged them
 * in; the item's own custom fields stay where they are too. Template fields it
 * doesn't have yet are added behind the template they follow.
 */
export function seedFields(def: CategoryDef, existing: VaultField[] = []): VaultField[] {
  if (existing.length === 0) return def.fields.map(fieldFromTemplate);
  const matched = matchTemplates(def, existing);
  const out: VaultField[] = [];
  const slots: number[] = []; // template index of each entry, -1 for custom
  for (const f of existing) {
    const index = matched.get(f.id);
    out.push(index === undefined ? f : { ...f, role: def.fields[index].role ?? f.role });
    slots.push(index ?? -1);
  }
  def.fields.forEach((t, index) => {
    if (slots.includes(index)) return;
    // After the closest preceding template (or before the first later one, else at the end).
    let at = -1;
    for (let i = slots.length - 1; i >= 0; i--) {
      if (slots[i] >= 0 && slots[i] < index) {
        at = i + 1;
        break;
      }
    }
    if (at < 0) at = slots.findIndex((s) => s > index);
    if (at < 0) at = out.length;
    out.splice(at, 0, fieldFromTemplate(t));
    slots.splice(at, 0, index);
  });
  return out;
}

const digitsOnly = (v: string) => v.replace(/\D/g, '');

// ---------------------------------------------------------------- masking

const DOT = '•';

/**
 * Masked rendering. Secrets (CVV, PIN, password) use a fixed-length mask so
 * their length isn't leaked; identifiers keep their last 4 characters so the
 * user can still tell their cards apart.
 */
export function maskValue(kind: FieldKind, value: string): string {
  if (!value) return '';
  switch (kind) {
    case 'cvv':
    case 'pin':
    case 'password':
      return DOT.repeat(kind === 'password' ? 8 : 4);
    case 'card_number':
    case 'account_number': {
      const d = digitsOnly(value);
      return d.length >= 4 ? `${DOT.repeat(4)} ${d.slice(-4)}` : DOT.repeat(4);
    }
    default: {
      const compact = value.replace(/\s/g, '');
      if (compact.length <= 4) return DOT.repeat(4);
      return `${DOT.repeat(4)} ${compact.slice(-4)}`;
    }
  }
}

/** Value as shown when not masked: grouped and human readable. */
export function displayValue(kind: FieldKind, value: string): string {
  switch (kind) {
    case 'card_number':
      return formatCardNumber(value);
    case 'iban':
      return value.replace(/\s/g, '').toUpperCase().replace(/(.{4})/g, '$1 ').trim();
    default:
      return value;
  }
}

export function renderField(field: Pick<VaultField, 'kind' | 'value' | 'sensitive'>, revealed: boolean): string {
  if (field.sensitive && !revealed) return maskValue(field.kind, field.value);
  return displayValue(field.kind, field.value);
}

/** Last 4 digits of a card/account number, or '' if not available. */
export function lastFour(value: string): string {
  const d = digitsOnly(value);
  return d.length >= 4 ? d.slice(-4) : '';
}

// ---------------------------------------------------------------- input formatting

/** Groups card digits as the user types: 4-4-4-4, or 4-6-5 for Amex. */
export function formatCardNumber(value: string): string {
  const d = digitsOnly(value).slice(0, 19);
  if (/^3[47]/.test(d)) {
    return [d.slice(0, 4), d.slice(4, 10), d.slice(10, 15)].filter(Boolean).join(' ');
  }
  return d.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiryInput(value: string, previous = ''): string {
  let d = digitsOnly(value).slice(0, 4);
  // "4" → "04/" so single-digit months don't need a leading zero.
  if (d.length === 1 && Number(d) > 1) d = `0${d}`;
  // Let backspace remove the slash naturally.
  if (d.length === 2 && previous.length === 3 && value.length === 2) return d.slice(0, 1);
  if (d.length >= 2) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return d;
}

/** Applies live formatting for kinds that have a canonical shape. */
export function formatInput(kind: FieldKind, value: string, previous = ''): string {
  switch (kind) {
    case 'card_number':
      return formatCardNumber(value);
    case 'expiry':
      return formatExpiryInput(value, previous);
    case 'cvv':
    case 'pin':
    case 'account_number':
      return digitsOnly(value);
    case 'iban':
      return value.toUpperCase().replace(/[^A-Z0-9 ]/g, '');
    default:
      return value;
  }
}

/** Normalises a value for storage (e.g. strips card number spacing). */
export function normaliseForStorage(kind: FieldKind, value: string): string {
  const v = value.trim();
  switch (kind) {
    case 'card_number':
      return digitsOnly(v);
    case 'iban':
      return v.replace(/\s/g, '').toUpperCase();
    default:
      return v;
  }
}
