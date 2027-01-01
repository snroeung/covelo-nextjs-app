import { describe, expect, it } from 'vitest';
import {
  backFeatures, cardPhrases, cardTone, cardsInWallet, formatAnnualFee, mentionsCard, moveItem, newCardId,
  offersForCard, onboardingCards, tipQuery,
} from '@/lib/cards/catalog';
import { fanProgress, isPullDown, stickyTop } from '@/lib/cards/stackGesture';
import { CARD_PORTAL_MAP } from '@/lib/points/types';
import type { CatalogCard } from '@/lib/types/cards';
import type { SpendingBonus, TransferBonus } from '@/lib/types/offers';

const card = (over: Partial<CatalogCard> = {}): CatalogCard => ({
  id: 'c1_venture', issuer: 'c1', name: 'Venture', annual_fee: 95, points_currency: 'Capital One miles', earn_rates: '',
  issuer_url: null, image_key: null, features: [], sort_order: 0, visible: true, updated_at: '2026-12-31T00:00:00Z', ...over,
});
const feature = (title: string, short_label = '') => ({ title, description: '', short_label });

describe('card back', () => {
  it('takes the first three features that have a short label', () => {
    const picked = backFeatures([feature('a', 'A'), feature('b'), feature('c', ' '), feature('d', 'D'), feature('e', 'E'), feature('f', 'F')]);
    expect(picked.map((f) => f.title)).toEqual(['a', 'd', 'e']);
  });

  it('formats fees, telling "none" apart from "unknown"', () => {
    expect(formatAnnualFee(0)).toBe('No annual fee');
    expect(formatAnnualFee(895)).toBe('$895');
    expect(formatAnnualFee(null)).toBe('—');
  });

  it('keeps white text readable on every tone (4.5:1)', () => {
    const lum = (hex: string) => [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    for (const [id, issuer] of Object.entries(CARD_PORTAL_MAP)) {
      expect(1.05 / (lum(cardTone({ id, issuer })) + 0.05), id).toBeGreaterThan(4.5);
    }
  });
});

describe('offersForCard()', () => {
  const offer = (id: string, issuer: string, card_ids: string[]) => ({ id, issuer, card_ids }) as unknown as TransferBonus | SpendingBonus;

  it('keeps issuer-wide offers and ones naming the card, and nothing else', () => {
    const offers = [
      offer('all-c1', 'c1', []), offer('venture', 'c1', ['c1_venture_x', 'c1_venture']),
      offer('x-only', 'c1', ['c1_venture_x']), offer('other-issuer', 'chase', []),
    ];
    expect(offersForCard(card(), offers).map((o) => o.id)).toEqual(['all-c1', 'venture']);
  });
});

describe('cardsInWallet()', () => {
  it('filters to the wallet and keeps display order', () => {
    const cards = [card({ id: 'a' }), card({ id: 'b' }), card({ id: 'c' })];
    expect(cardsInWallet(cards, ['c', 'a']).map((c) => c.id)).toEqual(['a', 'c']);
    expect(cardsInWallet(cards, [])).toEqual([]);
  });
});

describe('board tips', () => {
  const names = ['Venture', 'Venture X', 'Gold', 'Sapphire Preferred'];
  const gold = card({ id: 'amex_gold', issuer: 'amex', name: 'Gold' });

  it('never searches for a bare one-word name', () => {
    expect(cardPhrases(gold)).toEqual(['Amex Gold', 'American Express Gold']);
    expect(tipQuery(card({ name: 'Venture X' }))).toBe('"Venture X"');
    expect(tipQuery(gold)).toBe('"Amex Gold" or "American Express Gold"');
  });

  it('does not mistake Venture X for Venture', () => {
    expect(mentionsCard('Capital One Venture X lounge trick', card(), names)).toBe(false);
    expect(mentionsCard('Capital One Venture erases travel', card(), names)).toBe(true);
    expect(mentionsCard('Capital One Venture X vs Capital One Venture', card(), names)).toBe(true);
    expect(mentionsCard('capital one venture x lounge', card({ name: 'Venture X' }), names)).toBe(true);
  });

  it('ignores the ordinary word', () => {
    expect(mentionsCard('Struck gold with this fare', gold, names)).toBe(false);
    expect(mentionsCard('Delta SkyMiles Gold Card bags', gold, names)).toBe(false);
    expect(mentionsCard('amex gold dining credit', gold, names)).toBe(true);
  });
});

describe('admin helpers', () => {
  it('moves features and refuses to go out of range', () => {
    expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('builds ids the table accepts', () => {
    expect(newCardId('citi', 'Strata Elite')).toBe('citi_strata_elite');
    expect(newCardId('chase', ' Ink — Business+ ')).toBe('chase_ink_business');
    expect(newCardId('amex', 'x'.repeat(80))).toMatch(/^[a-z0-9_]{2,60}$/);
  });
});

describe('onboardingCards()', () => {
  it('lists every supported card without the catalog, with no fee claims', () => {
    const cards = onboardingCards();
    expect(cards.map((c) => c.id)).toEqual(Object.keys(CARD_PORTAL_MAP));
    expect(cards.every((c) => c.annualFee === undefined)).toBe(true);
    expect(cards.find((c) => c.id === 'c1_venture_x')?.name).toBe('Venture X');
    expect(cards.find((c) => c.id === 'amex_gold')?.name).toBe('Gold');
  });

  it('takes name and fee from the catalog, and ignores cards the points engine lacks', () => {
    const cards = onboardingCards([card({ annual_fee: 0, name: 'Venture One' }), card({ id: 'c1_new', name: 'New' })]);
    expect(cards.find((c) => c.id === 'c1_venture')).toMatchObject({ name: 'Venture One', annualFee: 0 });
    expect(cards.some((c) => (c.id as string) === 'c1_new')).toBe(false);
  });
});

describe('stack gesture', () => {
  it('tucks each card a strip below the last', () => {
    expect(stickyTop(1) - stickyTop(0)).toBe(stickyTop(5) - stickyTop(4));
    expect(stickyTop(1)).toBeGreaterThan(stickyTop(0));
  });

  it('fans from 0 to 1 and never past it', () => {
    expect(fanProgress(-40)).toBe(0);
    expect(fanProgress(0)).toBe(0);
    expect(fanProgress(60)).toBeGreaterThan(0);
    expect(fanProgress(60)).toBeLessThan(fanProgress(100));
    expect(fanProgress(5000)).toBe(1);
  });

  it('only a downward drag at the very top counts', () => {
    expect(isPullDown(0, 0, 10)).toBe(true);
    expect(isPullDown(-20, 0, 10)).toBe(true);
    expect(isPullDown(40, 0, 10)).toBe(false);
    expect(isPullDown(0, 0, -10)).toBe(false);
    // A tap that drifts a little must still be a tap
    expect(isPullDown(0, 0, 3)).toBe(false);
    expect(isPullDown(0, 30, 10)).toBe(false);
  });
});
