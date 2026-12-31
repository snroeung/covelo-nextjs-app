// Pure helpers behind the Cards page, its admin tab and onboarding's card picker.

import { CARD_NAMES, CARD_PORTAL_MAP, type CardId, type PortalId } from '@/lib/points/types';
import type { SpendingBonus, TransferBonus } from '@/lib/types/offers';
import type { CardFeature, CatalogCard } from '@/lib/types/cards';

/** The card's back has room for three lines. */
export const BACK_FEATURE_LIMIT = 3;

export function backFeatures(features: readonly CardFeature[]): CardFeature[] {
  return features.filter((f) => f.short_label.trim()).slice(0, BACK_FEATURE_LIMIT);
}

export function formatAnnualFee(fee: number | null): string {
  if (fee === null) return '—';
  return fee === 0 ? 'No annual fee' : `$${fee.toLocaleString('en-US')}`;
}

// Back-of-card and placeholder colour. White text on every one is above 4.5:1.
const CARD_TONES: Record<string, string> = {
  chase_preferred: '#1e3a8a',
  c1_venture_x: '#1f2937',
  c1_venture: '#7f1d1d',
  amex_gold: '#854d0e',
  amex_platinum: '#4b5563',
  amex_green: '#14532d',
  citi_strata_elite: '#312e81',
};
const ISSUER_TONES: Record<PortalId, string> = {
  chase: '#1e3a8a',
  amex: '#1e40af',
  c1: '#1f2937',
  bilt: '#27272a',
  citi: '#312e81',
};

export function cardTone(card: Pick<CatalogCard, 'id' | 'issuer'>): string {
  return CARD_TONES[card.id] ?? ISSUER_TONES[card.issuer];
}

/** Offers that apply to a card: same issuer, and either open to all its cards or naming this one. */
export function offersForCard<T extends TransferBonus | SpendingBonus>(
  card: Pick<CatalogCard, 'id' | 'issuer'>,
  offers: readonly T[],
): T[] {
  return offers.filter((o) => o.issuer === card.issuer && (o.card_ids.length === 0 || o.card_ids.includes(card.id)));
}

export function cardsInWallet(cards: readonly CatalogCard[], wallet: readonly string[]): CatalogCard[] {
  return cards.filter((c) => wallet.includes(c.id));
}

// ─── Board tips about a card ─────────────────────────────────────────────────

const ISSUER_WORDS: Record<PortalId, string[]> = {
  chase: ['Chase'],
  amex: ['Amex', 'American Express'],
  c1: ['Capital One'],
  bilt: ['Bilt'],
  citi: ['Citi'],
};

/**
 * Phrases that name this card in a post. A one-word name ("Gold", "Blue") is an ordinary
 * word, so it only counts next to its issuer or the word "card".
 */
export function cardPhrases(card: Pick<CatalogCard, 'name' | 'issuer'>): string[] {
  if (card.name.includes(' ')) return [card.name];
  return [...ISSUER_WORDS[card.issuer].map((w) => `${w} ${card.name}`), `${card.name} Card`];
}

/** Board search query: any of the card's phrases (the feed uses Postgres websearch syntax). */
export function tipQuery(card: Pick<CatalogCard, 'name' | 'issuer'>): string {
  return cardPhrases(card).map((p) => `"${p}"`).join(' or ');
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Full-text search stems words and also finds "Capital One Venture" inside "Capital One
 * Venture X", so re-check the words, skipping any longer card name that starts the same way.
 */
export function mentionsCard(
  text: string,
  card: Pick<CatalogCard, 'name' | 'issuer'>,
  allNames: readonly string[],
): boolean {
  const longer = allNames
    .filter((n) => n.toLowerCase().startsWith(`${card.name.toLowerCase()} `))
    .map((n) => escapeRe(n.slice(card.name.length)));
  const notLonger = longer.length > 0 ? `(?!(?:${longer.join('|')})\\b)` : '';
  return cardPhrases(card).some((p) => new RegExp(`\\b${escapeRe(p)}\\b${notLonger}`, 'i').test(text));
}

// ─── Admin editor ────────────────────────────────────────────────────────────

/** Move one item up (-1) or down (+1); out-of-range moves change nothing. */
export function moveItem<T>(items: readonly T[], index: number, by: -1 | 1): T[] {
  const next = [...items];
  const to = index + by;
  if (to < 0 || to >= next.length) return next;
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Id for a card added by an admin: "citi" + "Strata Elite" → citi_strata_elite. */
export function newCardId(issuer: PortalId, name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return `${issuer}_${slug}`.slice(0, 60);
}

// ─── Onboarding ──────────────────────────────────────────────────────────────

export interface OnboardingCard {
  id: CardId;
  issuer: PortalId;
  name: string;
  /** undefined until the catalog has loaded (or when it can't be) */
  annualFee?: number;
}

/**
 * Onboarding's picker lists every card the points engine supports; the catalog fills in the
 * name and fee. Without the catalog the picker still works, just with no fee line.
 */
export function onboardingCards(catalog: readonly CatalogCard[] = []): OnboardingCard[] {
  const byId = new Map(catalog.map((c) => [c.id, c]));
  return (Object.keys(CARD_PORTAL_MAP) as CardId[]).map((id) => {
    const issuer = CARD_PORTAL_MAP[id];
    const row = byId.get(id);
    const brand = ISSUER_WORDS[issuer].find((w) => CARD_NAMES[id].startsWith(`${w} `));
    return {
      id,
      issuer,
      name: row?.name ?? (brand ? CARD_NAMES[id].slice(brand.length + 1) : CARD_NAMES[id]),
      annualFee: row?.annual_fee ?? undefined,
    };
  });
}
