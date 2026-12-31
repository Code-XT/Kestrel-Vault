import { CATEGORIES } from './categories';
import { KINDS } from './fields';
import type { BarcodeFormat, FieldRole, VaultBarcode, VaultField, VaultItem } from './types';

/**
 * Structural check for items coming from outside the app (backups). A
 * backup decrypts with whatever passphrase its author chose, so its contents
 * are untrusted: anything malformed is dropped rather than written to the
 * vault, where it could break rendering on every later unlock.
 *
 * Returns a clean copy (unknown keys dropped) or null.
 */

const ID = /^[\w-]{1,128}$/;
const MAX_TEXT = 20_000;
const MAX_FIELDS = 200;

const BARCODE_FORMATS: readonly BarcodeFormat[] = [
  'qr',
  'code128',
  'code39',
  'ean13',
  'ean8',
  'upc_a',
  'itf14',
  'codabar',
  'pdf417',
  'aztec',
  'datamatrix',
];
const ROLES: readonly FieldRole[] = ['holder', 'number', 'expiry', 'from', 'to', 'when', 'venue', 'seat', 'issuer'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown, max = MAX_TEXT): v is string => typeof v === 'string' && v.length <= max;
const optText = (v: unknown, max = MAX_TEXT): string | undefined => (isText(v, max) && v !== '' ? v : undefined);
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const optId = (v: unknown): string | undefined => (typeof v === 'string' && ID.test(v) ? v : undefined);

function cleanField(raw: unknown): VaultField | null {
  if (!isObj(raw)) return null;
  if (!optId(raw.id) || !isText(raw.label, 200) || !isText(raw.value)) return null;
  if (typeof raw.kind !== 'string' || !(raw.kind in KINDS)) return null;
  if (typeof raw.sensitive !== 'boolean') return null;
  const field: VaultField = {
    id: raw.id as string,
    label: raw.label,
    value: raw.value,
    kind: raw.kind as VaultField['kind'],
    sensitive: raw.sensitive,
  };
  if (ROLES.includes(raw.role as FieldRole)) field.role = raw.role as FieldRole;
  return field;
}

function cleanBarcode(raw: unknown): VaultBarcode | undefined {
  if (!isObj(raw) || !isText(raw.value, 4096) || raw.value === '') return undefined;
  if (!BARCODE_FORMATS.includes(raw.format as BarcodeFormat)) return undefined;
  return { value: raw.value, format: raw.format as BarcodeFormat };
}

export function cleanVaultItem(raw: unknown): VaultItem | null {
  if (!isObj(raw) || raw.schema !== 2) return null;
  const id = optId(raw.id);
  if (!id) return null;
  if (typeof raw.category !== 'string' || !(raw.category in CATEGORIES)) return null;
  if (!isText(raw.title, 500)) return null;
  if (!isTime(raw.createdAt) || !isTime(raw.updatedAt)) return null;
  if (!Array.isArray(raw.fields) || raw.fields.length > MAX_FIELDS) return null;

  const fields: VaultField[] = [];
  for (const f of raw.fields) {
    const clean = cleanField(f);
    if (!clean) return null; // a damaged field means a damaged item
    fields.push(clean);
  }

  const images = isObj(raw.images) ? raw.images : {};
  const item: VaultItem = {
    id,
    schema: 2,
    category: raw.category as VaultItem['category'],
    title: raw.title,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    fields,
    images: { front: optId(images.front), back: optId(images.back) },
  };
  const subtitle = optText(raw.subtitle, 500);
  if (subtitle) item.subtitle = subtitle;
  const color = optText(raw.color, 40);
  if (color) item.color = color;
  const notes = optText(raw.notes);
  if (notes) item.notes = notes;
  if (raw.favorite === true) item.favorite = true;
  if (raw.orientation === 'portrait' || raw.orientation === 'landscape') item.orientation = raw.orientation;
  if (typeof raw.hidePhotos === 'boolean') item.hidePhotos = raw.hidePhotos;
  if (typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder) && raw.sortOrder >= 0) {
    item.sortOrder = raw.sortOrder;
  }
  const barcode = cleanBarcode(raw.barcode);
  if (barcode) item.barcode = barcode;
  return item;
}
