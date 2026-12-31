import { cleanVaultItem } from '../validate';

const good = {
  id: 'v_abc',
  schema: 2,
  category: 'payment_card',
  title: 'Everyday',
  createdAt: 1,
  updatedAt: 2,
  fields: [{ id: 'f_1', label: 'Card number', value: '4111111111111111', kind: 'card_number', sensitive: true, role: 'number' }],
  images: { front: 'img_1' },
  orientation: 'portrait',
  hidePhotos: false,
  barcode: { value: 'ABC', format: 'qr' },
};

describe('cleanVaultItem', () => {
  it('keeps a well-formed item and drops unknown keys', () => {
    const out = cleanVaultItem({ ...good, evil: '<script>' });
    expect(out).toMatchObject({ id: 'v_abc', category: 'payment_card', orientation: 'portrait', hidePhotos: false });
    expect(out).not.toHaveProperty('evil');
    expect(out?.fields[0].role).toBe('number');
  });

  it.each([
    ['no fields', { ...good, fields: undefined }],
    ['non-string value', { ...good, fields: [{ ...good.fields[0], value: 7 }] }],
    ['unknown kind', { ...good, fields: [{ ...good.fields[0], kind: 'shell' }] }],
    ['unknown category', { ...good, category: 'nope' }],
    ['bad id', { ...good, id: '../../etc' }],
    ['non-finite time', { ...good, updatedAt: Infinity }],
    ['wrong schema', { ...good, schema: 3 }],
    ['not an object', 'item'],
  ])('rejects an item with %s', (_label, raw) => {
    expect(cleanVaultItem(raw)).toBeNull();
  });

  it('drops invalid optional parts but keeps the item', () => {
    const out = cleanVaultItem({ ...good, images: { front: '../x', back: 'img_2' }, barcode: { value: 'A', format: 'zip' } });
    expect(out?.images).toEqual({ front: undefined, back: 'img_2' });
    expect(out?.barcode).toBeUndefined();
  });

  it('keeps a valid card position and drops invalid ones', () => {
    expect(cleanVaultItem({ ...good, sortOrder: 0 })?.sortOrder).toBe(0);
    expect(cleanVaultItem({ ...good, sortOrder: 4 })?.sortOrder).toBe(4);
    expect(cleanVaultItem({ ...good, sortOrder: -1 })?.sortOrder).toBeUndefined();
    expect(cleanVaultItem({ ...good, sortOrder: Infinity })?.sortOrder).toBeUndefined();
    expect(cleanVaultItem({ ...good, sortOrder: '2' })?.sortOrder).toBeUndefined();
  });
});
