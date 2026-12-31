import type { SyncSource, SyncStatus } from '@/lib/types/portalData';

export type Issuer = 'chase' | 'amex' | 'c1' | 'bilt' | 'citi';
export type BonusType = 'points_multiplier' | 'cash_back_pct' | 'dollar_amount';
/** What a spending offer is for (migration 041). Same list as the column's CHECK. */
export const OFFER_CATEGORIES = ['dining', 'travel', 'shopping', 'groceries'] as const;
export type OfferCategory = (typeof OFFER_CATEGORIES)[number];
export const OFFER_CATEGORY_LABELS: Record<OfferCategory, string> = {
  dining: 'Dining',
  travel: 'Travel',
  shopping: 'Shopping',
  groceries: 'Groceries',
};
export type AdSlot = 'hero' | 'grid_inline' | 'below_grid' | 'sidebar'
  | 'flights_inline' | 'hotels_inline' | 'trip_strip';

export interface TransferBonus {
  id: string;
  issuer: Issuer;
  transfer_partner: string;
  bonus_pct: number | null;
  min_transfer_points: number | null;
  effective_ratio: number | null;
  description: string | null;
  tags: string[];
  start_date: string | null;
  end_date: string;
  is_targeted: boolean;
  for_status_transfer: boolean;
  limited_time_offer: boolean;
  card_ids: string[];
  source: SyncSource;
  status: SyncStatus;
  source_url: string | null;
  country: string;
  submitted_by: string | null;
  upvotes: number;
  active: boolean;
  /** Board post for this offer (plan §6): posted to the board when true */
  post_to_board: boolean;
  board_topic: string | null;
  /** Filled by the portal-sync cron, then edited by an admin; used as written */
  board_post_title: string | null;
  board_post_body: string | null;
  created_at: string;
  updated_at: string;
}

export interface SpendingBonus {
  id: string;
  issuer: Issuer;
  merchant_name: string;
  /** null = none of the categories, shown under "Other" */
  category: OfferCategory | null;
  bonus_multiplier: number;
  bonus_type: BonusType;
  spending_minimum: number | null;
  minimum_nights: number | null;
  description: string | null;
  tags: string[];
  card_ids: string[];
  start_date: string | null;
  end_date: string | null;
  is_targeted: boolean;
  limited_time_offer: boolean;
  source: SyncSource;
  status: SyncStatus;
  source_url: string | null;
  country: string;
  submitted_by: string | null;
  upvotes: number;
  active: boolean;
  /** Board post for this offer (plan §6): posted to the board when true */
  post_to_board: boolean;
  board_topic: string | null;
  /** Filled by the portal-sync cron, then edited by an admin; used as written */
  board_post_title: string | null;
  board_post_body: string | null;
  created_at: string;
  updated_at: string;
}

export interface SponsoredAd {
  id: string;
  partner: string;
  product: string;
  slot: AdSlot;
  headline: string;
  subheadline: string | null;
  bullets: string[];
  cta_label: string;
  cta_url: string;
  tracking_id: string;
  disclosure: string;
  tone: string;
  image_url: string | null;
  active: boolean;
  country: string;
  start_date: string | null;
  end_date: string | null;
  impressions: number;
  clicks: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

// Served to public — no tracking_id, impressions, clicks, created_by
export interface PublicSponsoredAd {
  id: string;
  partner: string;
  product: string;
  slot: AdSlot;
  headline: string;
  subheadline: string | null;
  bullets: string[];
  cta_label: string;
  cta_url: string;
  disclosure: string;
  tone: string;
  image_url: string | null;
  country: string;
}
