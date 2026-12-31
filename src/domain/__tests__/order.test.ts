import { assignCardOrder, sortCards } from '../order';

const card = (id: string, updatedAt: number, sortOrder?: number) => ({ id, updatedAt, sortOrder });

describe('sortCards', () => {
  it('sorts unarranged cards newest first (the default order)', () => {
    expect(sortCards([card('a', 10), card('b', 30), card('c', 20)]).map((c) => c.id)).toEqual(['b', 'c', 'a']);
  });

  it('puts new cards above manually arranged ones until dragged', () => {
    const arranged = [card('a', 1, 2), card('b', 1, 0), card('c', 1, 1)];
    const fresh = card('n', 5);
    expect(sortCards([...arranged, fresh]).map((c) => c.id)).toEqual(['n', 'b', 'c', 'a']);
  });

  it('keeps the manual order even when a card is edited later', () => {
    const cards = [card('a', 100, 1), card('b', 50, 0)];
    expect(sortCards(cards).map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('falls back to recency, then id, on ties', () => {
    expect(sortCards([card('b', 1, 0), card('a', 1, 0)]).map((c) => c.id)).toEqual(['a', 'b']);
  });
});

describe('assignCardOrder', () => {
  const withPositions = (cards: ReturnType<typeof card>[], orderedIds: string[]) => {
    const positions = assignCardOrder(cards, orderedIds);
    return sortCards(cards.map((c) => ({ ...c, sortOrder: positions.get(c.id) }))).map((c) => c.id);
  };

  it('numbers cards in the dragged order', () => {
    const cards = [card('a', 30), card('b', 20), card('c', 10)];
    const positions = assignCardOrder(cards, ['c', 'a', 'b']);
    expect([...positions.entries()]).toEqual([
      ['c', 0],
      ['a', 1],
      ['b', 2],
    ]);
    expect(withPositions(cards, ['c', 'a', 'b'])).toEqual(['c', 'a', 'b']);
  });

  it('keeps hidden group cards (e.g. starred) in their slots while reordering the visible stack', () => {
    // Group order: a, starred f, b, c. The visible stack excludes f.
    const cards = [card('a', 40), card('f', 30), card('b', 20), card('c', 10)];
    expect(withPositions(cards, ['c', 'a', 'b'])).toEqual(['c', 'f', 'a', 'b']);
    expect(withPositions(cards, ['b', 'c', 'a'])).toEqual(['b', 'f', 'c', 'a']);
  });

  it('ignores ids not in the group and duplicates', () => {
    const cards = [card('a', 20), card('b', 10)];
    const positions = assignCardOrder(cards, ['b', 'ghost', 'b', 'a']);
    expect(positions.get('a')).toBe(1);
    expect(positions.get('b')).toBe(0);
    expect(positions.has('ghost')).toBe(false);
  });

  it('keeps new cards at the top when arranging around them', () => {
    const cards = [card('a', 1, 1), card('b', 1, 0), card('n', 5)];
    expect(withPositions(cards, ['a', 'n', 'b'])).toEqual(['a', 'n', 'b']);
  });
});
