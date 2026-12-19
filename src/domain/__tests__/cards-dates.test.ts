import { detectNetwork, luhnValid } from '../cards';
import { eventStatus, expiryStatus, parseCardExpiry, parseDateTime, relativeDay } from '../dates';
import { extractCardDetails } from '../ocrParse';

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
