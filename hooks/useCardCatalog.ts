'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { trpc } from '@/lib/trpc-client';
import { groupOffers } from '@/lib/cards/offerGroups';
import { mentionsCard, offersForCard, tipQuery } from '@/lib/cards/catalog';
import { sortByValueThenRecency } from '@/lib/discover/offerCopy';
import { isEnabled } from '@/lib/feature-flags';
import { liveOffers } from '@/lib/offers/live';
import { browserTimeZone } from '@/lib/time';
import type { CatalogCard } from '@/lib/types/cards';

export const cardKeys = {
  list: ['cards.list'] as const,
  adminList: ['cards.adminList'] as const,
  tip: (cardId: string) => ['cards.tip', cardId] as const,
};

export function useCardCatalog() {
  return useQuery({ queryKey: cardKeys.list, queryFn: () => trpc.cards.list.query() });
}

/** Live offers for a card, grouped by kind. Shares its query keys with Discover and Offers, so arriving from either costs nothing. */
export function useCardOffers(card: CatalogCard) {
  const transfer = useQuery({ queryKey: ['offers.transferBonuses'], queryFn: () => trpc.offers.listTransferBonuses.query() });
  const spending = useQuery({ queryKey: ['offers.spendingBonuses'], queryFn: () => trpc.offers.listSpendingBonuses.query() });
  const groups = useMemo(() => {
    const live = liveOffers([...(transfer.data ?? []), ...(spending.data ?? [])], new Date(), browserTimeZone());
    return groupOffers(offersForCard(card, live).sort(sortByValueThenRecency));
  }, [card, transfer.data, spending.data]);
  // A failed (or offline) query with nothing cached. A failed refetch keeps showing what it had.
  const missing = [transfer, spending].some((q) => !q.data && (q.isError || q.isPaused));
  return {
    groups,
    count: groups.reduce((n, g) => n + g.rows.length, 0),
    isLoading: transfer.isLoading || spending.isLoading,
    missing,
  };
}

/** Newest public board tip that names the card, or null. */
export function useCardTip(card: CatalogCard, allNames: readonly string[]) {
  return useQuery({
    queryKey: cardKeys.tip(card.id),
    enabled: isEnabled('ui:board'),
    queryFn: async () => {
      const page = await trpc.board.posts.list.query({ type: 'tip', sort: 'new', q: tipQuery(card) });
      // `notice` marks a post only its author (or an admin) can see
      const hit = page.posts.find((p) => !p.notice && mentionsCard(`${p.title}\n${p.body}`, card, allNames));
      return hit ? { id: hit.id, title: hit.title } : null;
    },
  });
}
