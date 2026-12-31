'use client';

import Link from 'next/link';
import { postPath } from '@/components/board/shared/share';
import { Shimmer } from '@/components/ui/loading/primitives';
import { useCardTip } from '@/hooks/useCardCatalog';
import type { OfferGroup, OfferRow } from '@/lib/cards/offerGroups';
import type { CatalogCard } from '@/lib/types/cards';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-gph-ink';

/** One kind of offer: name, how many, best value. Opens in place on desktop, as its own list on a phone. */
export function OfferGroupButton({ group, expanded, onClick }: {
  group: OfferGroup;
  /** Leave out when the button leads to another view */
  expanded?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-group={group.id}
      aria-expanded={expanded}
      onClick={onClick}
      className={`flex min-h-13 w-full items-center gap-2.5 text-left text-gph-ink ${FOCUS}`}
    >
      <span className="text-[15px] font-bold">{group.title}</span>{' '}
      <span className="rounded-full bg-gph-actionsoft px-2.5 py-px text-[13px] font-bold">
        {group.rows.length}<span className="sr-only"> {group.rows.length === 1 ? 'offer' : 'offers'},</span>
      </span>{' '}
      <span className="ml-auto text-[13px] text-gph-muted">{group.best}</span>
      <Chevron className={`shrink-0 text-gph-muted transition-transform motion-reduce:transition-none ${expanded ? 'rotate-90' : ''}`} />
    </button>
  );
}

export function Chevron({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

export function OfferRows({ rows, className = '' }: { rows: readonly OfferRow[]; className?: string }) {
  return (
    <ul className={className}>
      {rows.map((o) => (
        <li key={o.id} className="border-b border-gph-line">
          <Link href="/offers" className={`flex min-h-11 items-center justify-between gap-3 py-2.5 text-gph-ink hover:text-gph-accent-green ${FOCUS}`}>
            <span className="min-w-0">
              <span className="block text-sm font-bold">{o.name}</span>
              <span className="mt-px block text-[13px] text-gph-muted">{o.sub}</span>
            </span>
            <span className="shrink-0 font-mono text-[15px] font-bold">{o.value}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** What stands in for the groups while they load, when there are none, or when some didn't load. */
export function OffersNote({ isLoading, missing, any }: { isLoading: boolean; missing: boolean; any: boolean }) {
  if (isLoading) {
    return (
      <div role="status" className="flex flex-col gap-3 py-3">
        <span className="sr-only">Loading offers</span>
        <Shimmer className="h-4 w-3/4" />
        <Shimmer className="h-4 w-1/2" />
      </div>
    );
  }
  if (any && !missing) return null;
  return (
    <p className="border-b border-gph-line py-3 text-sm text-gph-muted">
      {!missing ? 'No live offers for this card right now.' : `${any ? 'Some offers didn’t load.' : 'Offers didn’t load.'} Try again in a moment.`}
    </p>
  );
}

/** Newest board tip that names the card, when there is one. */
export function BoardTip({ card, allNames }: { card: CatalogCard; allNames: readonly string[] }) {
  const { data: tip } = useCardTip(card, allNames);
  if (!tip) return null;
  return (
    <Link href={postPath(tip.id)} className={`flex min-h-11 items-center border-b border-gph-line py-3 text-sm font-bold leading-snug text-gph-ink hover:text-gph-accent-green ${FOCUS}`}>
      From the board: {tip.title}
    </Link>
  );
}
