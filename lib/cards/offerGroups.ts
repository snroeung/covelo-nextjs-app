// Live offers for one card, grouped by kind so a long list stays short on screen.

import { formatDateShort, isTransfer } from '@/lib/discover/offerCopy';
import { OFFER_CATEGORIES, OFFER_CATEGORY_LABELS, type OfferCategory, type SpendingBonus, type TransferBonus } from '@/lib/types/offers';

type Offer = TransferBonus | SpendingBonus;
type GroupId = 'transfer' | 'cash' | 'credit' | 'points';
export type ChipId = 'all' | 'other' | OfferCategory;

export interface OfferRow {
  id: string;
  name: string;
  /** Minimum and end date */
  sub: string;
  value: string;
  category: OfferCategory | null;
}

export interface OfferGroup {
  id: GroupId;
  title: string;
  /** "up to 15%", or just "15%" for a single offer */
  best: string;
  /** Highest value first */
  rows: OfferRow[];
  /** Empty when there is nothing to choose between */
  chips: Array<{ id: ChipId; label: string; count: number }>;
}

const TITLES: Record<GroupId, string> = {
  transfer: 'Transfer bonuses',
  cash: 'Cash back',
  credit: 'Credits',
  points: 'Extra points',
};
const BY_BONUS_TYPE: Record<SpendingBonus['bonus_type'], GroupId> = {
  cash_back_pct: 'cash',
  dollar_amount: 'credit',
  points_multiplier: 'points',
};
/** "Spend $50, earn 500 points" is stored as a multiplier of 500; no real multiplier is this high. */
const FLAT_POINTS_FROM = 100;

function groupOf(offer: Offer): GroupId {
  return isTransfer(offer) ? 'transfer' : BY_BONUS_TYPE[offer.bonus_type];
}

// numeric columns can arrive as strings
const amount = (v: number | null) => Number(v ?? 0);
const isFlatPoints = (o: SpendingBonus) => o.bonus_type === 'points_multiplier' && amount(o.bonus_multiplier) >= FLAT_POINTS_FROM;

function money(n: number): string {
  return `$${n.toLocaleString('en-US', Number.isInteger(n) ? {} : { minimumFractionDigits: 2 })}`;
}

function valueOf(o: Offer): string {
  if (isTransfer(o)) {
    if (o.bonus_pct != null) return `+${amount(o.bonus_pct)}%`;
    return o.min_transfer_points ? `${amount(o.min_transfer_points).toLocaleString('en-US')}+ pts` : 'Status match';
  }
  const n = amount(o.bonus_multiplier);
  if (o.bonus_type === 'cash_back_pct') return `${n}%`;
  if (o.bonus_type === 'dollar_amount') return money(n);
  return isFlatPoints(o) ? `${n.toLocaleString('en-US')} pts` : `${n}x`;
}

/** Sort key. Flat points can't be compared with a multiplier, so they follow the multipliers. */
function rank(o: Offer): number {
  if (isTransfer(o)) return amount(o.bonus_pct);
  const n = amount(o.bonus_multiplier);
  return isFlatPoints(o) ? -1 / n : n;
}

function subOf(o: Offer): string {
  const minimum = isTransfer(o)
    ? (o.bonus_pct != null && o.min_transfer_points ? `${amount(o.min_transfer_points).toLocaleString('en-US')} points minimum` : null)
    : o.minimum_nights
      ? `${o.minimum_nights} night${o.minimum_nights > 1 ? 's' : ''} minimum`
      : o.spending_minimum ? `${money(amount(o.spending_minimum))} minimum` : null;
  const ends = o.end_date ? `ends ${formatDateShort(o.end_date)}` : 'no end date';
  const text = [minimum, ends].filter(Boolean).join(', ');
  return text[0].toUpperCase() + text.slice(1);
}

function chipsFor(rows: readonly OfferRow[]): OfferGroup['chips'] {
  const count = (c: OfferCategory | null) => rows.filter((r) => r.category === c).length;
  const chips: OfferGroup['chips'] = OFFER_CATEGORIES.map((c) => ({ id: c, label: OFFER_CATEGORY_LABELS[c], count: count(c) }));
  chips.push({ id: 'other', label: 'Other', count: count(null) });
  const used = chips.filter((c) => c.count > 0);
  return used.length < 2 ? [] : [{ id: 'all', label: 'All', count: rows.length }, ...used];
}

/** Groups with at least one offer, in display order. */
export function groupOffers(offers: readonly Offer[]): OfferGroup[] {
  return (Object.keys(TITLES) as GroupId[]).flatMap((id) => {
    const inGroup = offers.filter((o) => groupOf(o) === id).sort((a, b) => rank(b) - rank(a));
    if (inGroup.length === 0) return [];
    const rows = inGroup.map((o): OfferRow => ({
      id: o.id,
      name: isTransfer(o) ? o.transfer_partner : o.merchant_name,
      sub: subOf(o),
      value: valueOf(o),
      category: isTransfer(o) ? null : o.category ?? null,
    }));
    const best = rows[0].value;
    return [{ id, title: TITLES[id], best: rows.length > 1 ? `up to ${best}` : best, rows, chips: id === 'transfer' ? [] : chipsFor(rows) }];
  });
}

export function rowsForChip(group: OfferGroup, chip: ChipId): OfferRow[] {
  if (chip === 'all') return group.rows;
  return group.rows.filter((r) => (r.category ?? 'other') === chip);
}
