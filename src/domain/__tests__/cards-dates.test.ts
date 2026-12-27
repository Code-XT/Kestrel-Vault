import { detectNetwork, luhnValid } from '../cards';
import { eventStatus, expiryStatus, parseCardExpiry, parseDateTime, relativeDay } from '../dates';
import { extractCardDetails, extractDocumentDetails } from '../ocrParse';

describe('detectNetwork', () => {
  it.each([
    ['4111111111111111', 'visa'],
    ['5555555555554444', 'mastercard'],
    ['2223003122003222', 'mastercard'],
    ['378282246310005', 'amex'],
    ['6011111111111117', 'discover'],
    ['3530111333300000', 'jcb'],
    ['30569309025904', 'diners'],
    ['6200000000000005', 'unionpay'],
    ['6080000000000000', 'rupay'],
    ['9999', null],
  ])('%s → %s', (num, net) => {
    expect(detectNetwork(num)).toBe(net);
  });
});

describe('luhnValid', () => {
  it('accepts valid test numbers', () => {
    expect(luhnValid('4111 1111 1111 1111')).toBe(true);
    expect(luhnValid('378282246310005')).toBe(true);
  });
  it('rejects typos and short input', () => {
    expect(luhnValid('4111111111111112')).toBe(false);
    expect(luhnValid('1234')).toBe(false);
  });
});

describe('dates', () => {
  it('parses card expiry to the end of the month', () => {
    const d = parseCardExpiry('02/28')!;
    expect(d.getFullYear()).toBe(2028);
    expect(d.getMonth()).toBe(1);
    expect(d.getDate()).toBe(29); // leap year
    expect(parseCardExpiry('13/28')).toBeNull();
  });

  it('parses dates with and without time and rejects impossible ones', () => {
    expect(parseDateTime('2026-12-24 18:30')!.getHours()).toBe(18);
    expect(parseDateTime('2026-12-24')!.getDate()).toBe(24);
    expect(parseDateTime('2026-02-31')).toBeNull();
    expect(parseDateTime('2026-12-24 25:00')).toBeNull();
    expect(parseDateTime('next tuesday')).toBeNull();
  });

  const now = new Date(2026, 11, 18, 12, 0);

  it('classifies expiry', () => {
    expect(expiryStatus(new Date(2026, 10, 30), now)).toBe('expired');
    expect(expiryStatus(new Date(2027, 0, 31), now)).toBe('expiring');
    expect(expiryStatus(new Date(2028, 0, 31), now)).toBe('valid');
  });

  it('classifies events with a grace window after start', () => {
    expect(eventStatus(new Date(2026, 11, 18, 11, 0), now)).toBe('now');
    expect(eventStatus(new Date(2026, 11, 18, 8, 0), now)).toBe('past');
    expect(eventStatus(new Date(2026, 11, 18, 20, 0), now)).toBe('today');
    expect(eventStatus(new Date(2026, 11, 21), now)).toBe('soon');
    expect(eventStatus(new Date(2027, 1, 1), now)).toBe('later');
  });

  it('describes relative days', () => {
    expect(relativeDay(new Date(2026, 11, 19), now)).toBe('Tomorrow');
    expect(relativeDay(new Date(2026, 11, 21), now)).toBe('In 3 days');
    expect(relativeDay(new Date(2026, 11, 17), now)).toBe('Yesterday');
    expect(relativeDay(new Date(2027, 2, 18), now)).toBe('In 3 months');
  });
});

describe('extractCardDetails', () => {
  it('finds a Luhn-valid number, the latest expiry, and the holder', () => {
    const text = ['BANK OF EXAMPLE', 'MEMBER SINCE 03/19', '4111 1111 1111 1111', 'VALID THRU 08/29', 'JANE Q DOE'].join('\n');
    expect(extractCardDetails(text)).toEqual({ number: '4111111111111111', expiry: '08/29', holder: 'JANE Q DOE' });
  });

  it('ignores digit runs that fail Luhn', () => {
    expect(extractCardDetails('CALL 1800 123 456 7890').number).toBeUndefined();
  });
});

describe('extractDocumentDetails', () => {
  it('delegates payment_card to extractCardDetails', () => {
    const text = '4111 1111 1111 1111\nVALID THRU 08/29\nJANE Q DOE';
    expect(extractDocumentDetails(text, 'payment_card')).toEqual(extractCardDetails(text));
  });

  it('extracts IBAN, account number, and holder for bank_account', () => {
    const text = [
      'JOINT CHECKING',
      'ACCOUNT HOLDER: ALEX SMITH',
      'ACCOUNT NO: 1234 5678 90',
      'GB82 WEST 1234 5698 7654 32',
    ].join('\n');
    expect(extractDocumentDetails(text, 'bank_account')).toEqual({
      iban: 'GB82WEST12345698765432',
      number: '1234567890',
      holder: 'ALEX SMITH',
    });
  });

  it('rejects IBAN with bad checksum', () => {
    expect(extractDocumentDetails('GB82 WEST 1234 5698 7654 33', 'bank_account').iban).toBeUndefined();
  });

  it('extracts labeled number, ISO expiryDate, and holder for identity', () => {
    const text = [
      'DRIVER LICENCE',
      'FULL NAME',
      'MARIA ELENA GOMEZ',
      'DL NO: AB123456',
      'EXPIRES: 15/06/2030',
    ].join('\n');
    expect(extractDocumentDetails(text, 'identity')).toEqual({
      holder: 'MARIA ELENA GOMEZ',
      number: 'AB123456',
      expiryDate: '2030-06-15',
    });
  });

  it('extracts labeled policy number and expiry for insurance', () => {
    const text = [
      'HEALTH INSURANCE CARD',
      'INSURED: SAM TAYLOR',
      'POLICY NO: POL-998877',
      'VALID UNTIL: 2028-12-31',
    ].join('\n');
    expect(extractDocumentDetails(text, 'insurance')).toEqual({
      holder: 'SAM TAYLOR',
      number: 'POL-998877',
      expiryDate: '2028-12-31',
    });
  });

  it('extracts labeled member number for membership', () => {
    const text = ['LOYALTY REWARDS', 'MEMBER NO: M-445566', 'CHRIS LEE'].join('\n');
    expect(extractDocumentDetails(text, 'membership')).toEqual({
      holder: 'CHRIS LEE',
      number: 'M-445566',
    });
  });
});
