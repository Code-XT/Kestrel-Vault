import { CATEGORIES } from '../categories';
import { fieldFromTemplate, matchTemplates, newCustomField, seedFields } from '../fields';
import type { VaultField } from '../types';

const card = CATEGORIES.payment_card;
const names = (fields: VaultField[]) => fields.map((f) => f.label || '(custom)');

describe('seedFields', () => {
  it('starts a new item with the template fields in template order', () => {
    expect(names(seedFields(card))).toEqual(card.fields.map((f) => f.label));
  });

  it('keeps the order the user arranged, with custom fields in place', () => {
    const [holder, number, expiry, cvv, issuer] = card.fields.map(fieldFromTemplate);
    const custom = { ...newCustomField('text', 'Nickname'), value: 'Home' };
    const arranged = [custom, cvv, holder, issuer, number, expiry].map((f) => ({ ...f, value: 'x' }));

    const out = seedFields(card, arranged);

    expect(out.map((f) => f.id)).toEqual(arranged.map((f) => f.id));
    expect(names(out)).toEqual(['Nickname', 'CVV', 'Cardholder', 'Issuer', 'Card number', 'Expiry']);
  });

  it('adds template fields the item is missing behind the template they follow', () => {
    const [holder, , expiry] = card.fields.map(fieldFromTemplate);
    const saved = [
      { ...holder, value: 'Sam' },
      { ...expiry, value: '12/29' },
    ];

    const out = seedFields(card, saved);

    expect(names(out)).toEqual(['Cardholder', 'Card number', 'Expiry', 'CVV', 'Issuer']);
    // Saved fields keep their ids and values; the added ones start empty.
    expect(out[0]).toMatchObject({ id: holder.id, value: 'Sam' });
    expect(out[2]).toMatchObject({ id: expiry.id, value: '12/29' });
    expect(out[1].value).toBe('');
  });

  it('restores the role of a template field matched by label', () => {
    const [number] = card.fields.slice(1, 2).map(fieldFromTemplate);
    const out = seedFields(card, [{ ...number, role: undefined, value: '4111111111111111' }]);

    const kept = out.find((f) => f.id === number.id);
    expect(kept?.role).toBe('number');
  });

  it('appends new template fields after custom-only items', () => {
    const custom = [{ ...newCustomField('text', 'Note'), value: 'hi' }];
    const out = seedFields(card, custom);
    expect(names(out)).toEqual(['Note', ...card.fields.map((f) => f.label)]);
  });
});

describe('matchTemplates', () => {
  it('matches every template field regardless of order, and never custom ones', () => {
    const [holder, number, expiry, cvv, issuer] = card.fields.map(fieldFromTemplate);
    const custom = newCustomField('text', 'Nickname');
    const shuffled = [cvv, custom, issuer, number, expiry, holder];

    const matched = matchTemplates(card, shuffled);

    expect(matched.size).toBe(5);
    expect(matched.has(custom.id)).toBe(false);
    expect(matched.get(number.id)).toBe(1);
    expect(matched.get(holder.id)).toBe(0);
  });

  it('matches one template to one field, preferring the role over the label', () => {
    const [expiry] = card.fields.slice(2, 3).map(fieldFromTemplate);
    const byLabel = { ...newCustomField('date', 'Expiry') };
    const byRole = { ...expiry, label: 'Valid until' };

    const matched = matchTemplates(card, [byLabel, byRole]);

    expect(matched.size).toBe(1);
    expect(matched.has(byRole.id)).toBe(true);
    expect(matched.has(byLabel.id)).toBe(false);
  });
});
