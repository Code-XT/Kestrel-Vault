import { monthGrid, parseCardExpiry, parseDateTime, toDateTimeValue, toDateValue, toExpiryValue } from '../dates';

describe('picker values', () => {
  it('round-trips through the parsers the rest of the app uses', () => {
    const d = new Date(2027, 2, 7);
    expect(toDateValue(d)).toBe('2027-03-07');
    expect(parseDateTime(toDateValue(d))?.getTime()).toBe(d.getTime());
    expect(toDateTimeValue(d, { hour: 9, minute: 5 })).toBe('2027-03-07 09:05');
    expect(parseDateTime('2027-03-07 09:05')?.getHours()).toBe(9);
    expect(toDateTimeValue(d, null)).toBe('2027-03-07');
    expect(toExpiryValue(4, 2031)).toBe('04/31');
    expect(parseCardExpiry(toExpiryValue(4, 2031))?.getMonth()).toBe(3);
  });

  it('builds Monday-first month grids', () => {
    // 1 March 2027 is a Monday; February 2027 starts on a Monday and has 28 days.
    const mar = monthGrid(2027, 2);
    expect(mar[0][0]).toBe(1);
    expect(monthGrid(2027, 1)).toHaveLength(4);
    // 1 Jan 2026 is a Thursday: three blanks first.
    const jan = monthGrid(2026, 0);
    expect(jan[0].slice(0, 4)).toEqual([null, null, null, 1]);
    expect(jan.flat().filter(Boolean)).toHaveLength(31);
    expect(jan.every((w) => w.length === 7)).toBe(true);
  });
});
