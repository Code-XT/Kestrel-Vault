import {
  fieldFromTemplate,
  formatCardNumber,
  formatExpiryInput,
  maskValue,
  normaliseForStorage,
  renderField,
} from '../fields';
import { CATEGORIES } from '../categories';

describe('sensitivity defaults', () => {
  const sensitiveLabels = (key: keyof typeof CATEGORIES) =>
    CATEGORIES[key].fields.map(fieldFromTemplate).filter((f) => f.sensitive).map((f) => f.label);

  it('masks card number and CVV on payment cards, but not name or expiry', () => {
    expect(sensitiveLabels('payment_card')).toEqual(['Card number', 'CVV']);
  });

  it('masks account number and IBAN on bank accounts', () => {
    expect(sensitiveLabels('bank_account')).toEqual(['Account number', 'IBAN']);
  });

  it('masks the document number on IDs', () => {
    expect(sensitiveLabels('identity')).toEqual(['Document number']);
  });

  it.each(['flight', 'train', 'bus', 'movie', 'concert', 'sports', 'event', 'membership'] as const)(
    'masks nothing on %s',
    (key) => {
      expect(sensitiveLabels(key)).toEqual([]);
    }
  );
});

describe('maskValue', () => {
  it('shows only the last 4 of a card number', () => {
    expect(maskValue('card_number', '5129884211900764')).toBe('•••• 0764');
  });

  it('uses a fixed-length mask for secrets so length is not leaked', () => {
    expect(maskValue('cvv', '123')).toBe('••••');
    expect(maskValue('cvv', '1234')).toBe('••••');
    expect(maskValue('pin', '123456')).toBe('••••');
    expect(maskValue('password', 'x')).toBe('••••••••');
  });

  it('keeps the tail of identifiers', () => {
    expect(maskValue('iban', 'GB82 WEST 1234 5698 7654 32')).toBe('•••• 5432');
    expect(maskValue('id_number', 'AB12')).toBe('••••');
  });

  it('returns empty for empty values', () => {
    expect(maskValue('cvv', '')).toBe('');
  });
});

describe('renderField', () => {
  it('never masks non-sensitive fields', () => {
    expect(renderField({ kind: 'code', value: 'ABC123', sensitive: false }, false)).toBe('ABC123');
  });

  it('masks sensitive fields until revealed, then formats them', () => {
    const f = { kind: 'card_number' as const, value: '4111111111111111', sensitive: true };
    expect(renderField(f, false)).toBe('•••• 1111');
    expect(renderField(f, true)).toBe('4111 1111 1111 1111');
  });
});

describe('input formatting', () => {
  it('groups card numbers 4-4-4-4 and Amex 4-6-5', () => {
    expect(formatCardNumber('4111111111111111')).toBe('4111 1111 1111 1111');
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005');
    expect(formatCardNumber('4111 11')).toBe('4111 11');
  });

  it('auto-inserts the expiry slash and pads single-digit months', () => {
    expect(formatExpiryInput('1', '')).toBe('1');
    expect(formatExpiryInput('12', '1')).toBe('12/');
    expect(formatExpiryInput('4', '')).toBe('04/');
    expect(formatExpiryInput('12/2', '12/')).toBe('12/2');
    expect(formatExpiryInput('12/279', '12/27')).toBe('12/27');
  });

  it('lets backspace remove the auto slash', () => {
    expect(formatExpiryInput('12', '12/')).toBe('1');
  });

  it('strips spacing from card numbers before storage', () => {
    expect(normaliseForStorage('card_number', ' 4111 1111 1111 1111 ')).toBe('4111111111111111');
    expect(normaliseForStorage('iban', 'gb82 west')).toBe('GB82WEST');
    expect(normaliseForStorage('text', '  hi  ')).toBe('hi');
  });
});
