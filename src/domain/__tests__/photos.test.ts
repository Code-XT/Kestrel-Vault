import { hasHiddenContent, photosHidden } from '../categories';

describe('photosHidden', () => {
  it('defaults to hidden only for payment cards', () => {
    expect(photosHidden({ category: 'payment_card' })).toBe(true);
    for (const c of ['identity', 'bank_account', 'insurance', 'membership', 'flight', 'other'] as const) {
      expect(photosHidden({ category: c })).toBe(false);
    }
  });

  it('lets each item override its category default', () => {
    expect(photosHidden({ category: 'payment_card', hidePhotos: false })).toBe(false);
    expect(photosHidden({ category: 'identity', hidePhotos: true })).toBe(true);
  });
});

describe('hasHiddenContent', () => {
  const base = { category: 'membership' as const, fields: [], images: {} };

  it('is false when nothing is masked or hidden', () => {
    expect(hasHiddenContent(base)).toBe(false);
    expect(hasHiddenContent({ ...base, images: { front: 'img_1' } })).toBe(false);
    expect(hasHiddenContent({ ...base, fields: [{ sensitive: true, value: '  ' }] })).toBe(false);
  });

  it('is true for a filled masked field or a hidden photo', () => {
    expect(hasHiddenContent({ ...base, fields: [{ sensitive: true, value: '1234' }] })).toBe(true);
    expect(hasHiddenContent({ ...base, hidePhotos: true, images: { back: 'img_2' } })).toBe(true);
    expect(hasHiddenContent({ ...base, category: 'payment_card', images: { front: 'img_3' } })).toBe(true);
  });
});
