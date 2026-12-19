import { matchesQuery, summarize } from '../summary';
import { migrateLegacyItem } from '../migrate';
import type { VaultItem } from '../types';

const base = { schema: 2 as const, createdAt: 0, updatedAt: 0, images: {} };

const visa: VaultItem = {
  ...base,
  id: 'c1',
  category: 'payment_card',
  title: 'Everyday card',
  fields: [
    { id: 'a', label: 'Cardholder', value: 'Jane Doe', kind: 'name', role: 'holder', sensitive: false },
    { id: 'b', label: 'Card number', value: '4111111111111111', kind: 'card_number', role: 'number', sensitive: true },
    { id: 'c', label: 'Expiry', value: '01/27', kind: 'expiry', role: 'expiry', sensitive: false },
    { id: 'd', label: 'CVV', value: '987', kind: 'cvv', sensitive: true },
  ],
};

const flight: VaultItem = {
  ...base,
  id: 't1',
  category: 'flight',
  title: 'Lisbon',
  fields: [
    { id: 'a', label: 'From', value: 'SFO', kind: 'code', role: 'from', sensitive: false },
    { id: 'b', label: 'To', value: 'LIS', kind: 'code', role: 'to', sensitive: false },
    { id: 'c', label: 'Departure', value: '2026-12-21 07:15', kind: 'datetime', role: 'when', sensitive: false },
    { id: 'd', label: 'Booking ref', value: 'XK29QZ', kind: 'code', sensitive: false },
  ],
};

const now = new Date(2026, 11, 18, 12, 0);

describe('summarize', () => {
  it('presents a card with network, last 4 and an expiring badge', () => {
    const s = summarize(visa, now);
    expect(s.network).toBe('visa');
    expect(s.last4).toBe('1111');
    expect(s.line).toBe('Visa •••• 1111');
    expect(s.badge).toEqual({ text: 'Expires in 6 weeks', tone: 'warning' });
  });

  it('presents a ticket with route, date and countdown', () => {
    const s = summarize(flight, now);
    expect(s.line.startsWith('SFO → LIS, ')).toBe(true);
    expect(s.event).toBe('soon');
    expect(s.badge).toEqual({ text: 'In 3 days', tone: 'accent' });
  });

  it('never puts secrets in the search index', () => {
    const s = summarize(visa, now);
    expect(s.search).not.toContain('4111111111111111');
    expect(s.search).not.toContain('987');
    expect(matchesQuery(s, '1111')).toBe(true); // last 4 is searchable
    expect(matchesQuery(s, 'jane visa')).toBe(true);
    expect(matchesQuery(s, '987')).toBe(false);
  });

  it('searches ticket details', () => {
    expect(matchesQuery(summarize(flight, now), 'xk29')).toBe(true);
    expect(matchesQuery(summarize(flight, now), 'lis sfo')).toBe(true);
  });
});

describe('migrateLegacyItem', () => {
  it('upgrades a 1.x payment card, keeping sensitivity and mapping roles', () => {
    const { item, legacyImages } = migrateLegacyItem({
      id: 'old1',
      category: 'payment_card',
      title: 'Chase',
      createdAt: 1,
      updatedAt: 2,
      frontImageUri: 'file:///cache/front.jpg',
      issuer: 'Chase',
      fields: [
        { id: 'f1', label: 'Card Number', value: '4111111111111111', sensitive: true, format: 'card_number' },
        { id: 'f2', label: 'CVV', value: '123', sensitive: false, format: 'cvv' },
        { id: 'f3', label: 'Full Name', value: 'JANE DOE', sensitive: false, format: 'generic' },
      ],
    });
    expect(item.schema).toBe(2);
    expect(item.fields.map((f) => [f.kind, f.role, f.sensitive])).toEqual([
      ['card_number', 'number', true],
      ['cvv', undefined, true], // CVV is always secret
      ['name', 'holder', false],
      ['text', 'issuer', false],
    ]);
    expect(legacyImages.front).toBe('file:///cache/front.jpg');
  });

  it('maps renamed categories', () => {
    const m = (category: string) =>
      migrateLegacyItem({ id: 'x', category, title: 't', createdAt: 0, updatedAt: 0 }).item.category;
    expect(m('identity_card')).toBe('identity');
    expect(m('loyalty_card')).toBe('membership');
    expect(m('weird')).toBe('other');
  });
});
