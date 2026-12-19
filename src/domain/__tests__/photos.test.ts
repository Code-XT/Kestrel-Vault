import { photosHidden } from '../categories';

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
