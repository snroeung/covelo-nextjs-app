import { describe, expect, it } from 'vitest';
import { groupOffers, rowsForChip } from '@/lib/cards/offerGroups';
import type { SpendingBonus, TransferBonus } from '@/lib/types/offers';

const spend = (id: string, over: Partial<SpendingBonus> = {}) => ({
  id, issuer: 'c1', merchant_name: id, category: null, bonus_type: 'cash_back_pct', bonus_multiplier: 5,
  spending_minimum: null, minimum_nights: null, end_date: '2027-01-15', ...over,
}) as SpendingBonus;
const transfer = (id: string, over: Partial<TransferBonus> = {}) => ({
  id, issuer: 'c1', transfer_partner: id, bonus_pct: 20, min_transfer_points: null, end_date: '2027-02-28', ...over,
}) as TransferBonus;

describe('groupOffers()', () => {
  it('splits by kind, in a fixed order, and leaves out empty kinds', () => {
    const groups = groupOffers([
      spend('p', { bonus_type: 'points_multiplier' }), spend('cr', { bonus_type: 'dollar_amount' }), transfer('t'),
    ]);
    expect(groups.map((g) => [g.id, g.title])).toEqual([['transfer', 'Transfer bonuses'], ['credit', 'Credits'], ['points', 'Extra points']]);
    expect(groupOffers([])).toEqual([]);
  });

  it('puts the highest value first and names it, "up to" only when there are several', () => {
    const [cash] = groupOffers([spend('a'), spend('b', { bonus_multiplier: 15 }), spend('c', { bonus_multiplier: 10 })]);
    expect(cash.rows.map((r) => r.value)).toEqual(['15%', '10%', '5%']);
    expect(cash.best).toBe('up to 15%');
    expect(groupOffers([transfer('t', { bonus_pct: 30 })])[0].best).toBe('+30%');
  });

  it('keeps the given order for equal values', () => {
    expect(groupOffers([spend('a'), spend('b'), spend('c')])[0].rows.map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('compares amounts as numbers when the database sends strings', () => {
    const [cash] = groupOffers([spend('a', { bonus_multiplier: '9.00' as unknown as number }), spend('b', { bonus_multiplier: '10.00' as unknown as number })]);
    expect(cash.rows.map((r) => r.value)).toEqual(['10%', '9%']);
  });

  it('formats credits, multipliers and flat points', () => {
    const value = (over: Partial<SpendingBonus>) => groupOffers([spend('x', over)])[0].rows[0].value;
    expect(value({ bonus_type: 'dollar_amount', bonus_multiplier: 1500 })).toBe('$1,500');
    expect(value({ bonus_type: 'dollar_amount', bonus_multiplier: 7.5 })).toBe('$7.50');
    expect(value({ bonus_type: 'points_multiplier', bonus_multiplier: 10 })).toBe('10x');
    expect(value({ bonus_type: 'points_multiplier', bonus_multiplier: 1200 })).toBe('1,200 pts');
  });

  it('never lets flat points outrank a multiplier', () => {
    const points = (id: string, n: number) => spend(id, { bonus_type: 'points_multiplier', bonus_multiplier: n });
    const [g] = groupOffers([points('flat', 500), points('x3', 3), points('bigger', 1200), points('x10', 10)]);
    expect(g.rows.map((r) => r.id)).toEqual(['x10', 'x3', 'bigger', 'flat']);
    expect(g.best).toBe('up to 10x');
  });

  it('says the minimum and the end date', () => {
    const sub = (o: SpendingBonus | TransferBonus) => groupOffers([o])[0].rows[0].sub;
    expect(sub(spend('a'))).toBe('Ends Jan 15');
    expect(sub(spend('a', { spending_minimum: 1500 }))).toBe('$1,500 minimum, ends Jan 15');
    expect(sub(spend('a', { minimum_nights: 2, spending_minimum: 50 }))).toBe('2 nights minimum, ends Jan 15');
    expect(sub(spend('a', { end_date: null }))).toBe('No end date');
    expect(sub(transfer('t', { min_transfer_points: 50000 }))).toBe('50,000 points minimum, ends Feb 28');
  });

  it('shows a status match, which has no percentage', () => {
    const [g] = groupOffers([transfer('match', { bonus_pct: null, min_transfer_points: 10000 }), transfer('bonus')]);
    expect(g.rows.map((r) => r.value)).toEqual(['+20%', '10,000+ pts']);
  });
});

describe('category chips', () => {
  const [cash] = groupOffers([
    spend('a', { category: 'dining' }), spend('b', { category: 'travel' }), spend('c', { category: 'dining' }), spend('d'),
  ]);

  it('counts add up to All, with uncategorised offers under Other and empty categories left out', () => {
    expect(cash.chips.map((c) => `${c.label} ${c.count}`)).toEqual(['All 4', 'Dining 2', 'Travel 1', 'Other 1']);
    for (const c of cash.chips) expect(rowsForChip(cash, c.id)).toHaveLength(c.count);
    expect(rowsForChip(cash, 'other').map((r) => r.id)).toEqual(['d']);
  });

  it('are left out when there is nothing to choose between', () => {
    expect(groupOffers([spend('a'), spend('b')])[0].chips).toEqual([]);
    expect(groupOffers([transfer('a'), transfer('b')])[0].chips).toEqual([]);
  });

  it('treat an offer cached before categories existed as Other', () => {
    const old = spend('old');
    delete (old as Partial<SpendingBonus>).category;
    expect(groupOffers([old, spend('a', { category: 'dining' })])[0].chips.at(-1)).toMatchObject({ id: 'other', count: 1 });
  });
});
