import type { PortalId } from '@/lib/points/types';

export interface CardFeature {
  title: string;
  description: string;
  /** Few words for the back of the card; empty = tile only */
  short_label: string;
}

/** A card_catalog row (migration 040) as the Cards page sees it. */
export interface CatalogCard {
  /** A CardId for every card the points engine knows; admins can add cards it doesn't */
  id: string;
  issuer: PortalId;
  name: string;
  /** US dollars a year; null = not known */
  annual_fee: number | null;
  points_currency: string;
  earn_rates: string;
  issuer_url: string | null;
  /** CARD_IMAGES key; null = placeholder */
  image_key: string | null;
  features: CardFeature[];
  sort_order: number;
  visible: boolean;
  updated_at: string;
}

/** Admin view: who saved it last, null while it is still the seeded row. */
export interface AdminCatalogCard extends CatalogCard {
  updated_by_name: string | null;
}
