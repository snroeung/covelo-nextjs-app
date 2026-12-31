'use client';

import Link from 'next/link';
import { postPath } from '@/components/board/shared/share';
import { Shimmer } from '@/components/ui/loading/primitives';
import { useCardOffers, useCardTip } from '@/hooks/useCardCatalog';
import { buildStoryCopy, isTransfer } from '@/lib/discover/offerCopy';
import type { CatalogCard } from '@/lib/types/cards';

const MONO = 'font-mono text-[10px] font-extrabold tracking-[0.14em]';
const ROW = 'flex min-h-11 items-center justify-between gap-3 border-b border-gph-line py-3 text-sm font-bold leading-snug text-gph-ink hover:text-gph-accent-green focus-visible:outline-2 focus-visible:outline-gph-ink';

/** Biggest features, then what is live for the card right now. Same block on the page and in the phone sheet. */
export function CardDetails({ card, allNames }: { card: CatalogCard; allNames: readonly string[] }) {
  const { offers, isLoading, missing } = useCardOffers(card);
  const { data: tip } = useCardTip(card, allNames);

  return (
    <>
      {card.features.length > 0 && (
        <section className="mt-7">
          <h3 className={`${MONO} text-gph-accent-green`}>BIGGEST FEATURES</h3>
          <ul className="mt-2.5 grid gap-2.5 grid-cols-[repeat(auto-fit,minmax(min(230px,100%),1fr))]">
            {card.features.map((f, i) => (
              <li key={i} className="rounded-[10px] border border-gph-line bg-gph-card px-4 py-3.5">
                <div className="text-[15px] font-extrabold tracking-tight text-gph-ink">{f.title}</div>
                {f.description && <p className="mt-1 text-[13.5px] leading-normal text-gph-muted">{f.description}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-7">
        <h3 className={`${MONO} border-b-[1.5px] border-gph-ink pb-2 text-gph-muted`}>LIVE OFFERS FOR THIS CARD</h3>
        {isLoading ? (
          <div role="status" className="flex flex-col gap-3 py-3">
            <span className="sr-only">Loading offers</span>
            <Shimmer className="h-4 w-3/4" />
            <Shimmer className="h-4 w-1/2" />
          </div>
        ) : offers.length === 0 && !missing ? (
          <p className="border-b border-gph-line py-3 text-sm text-gph-muted">No live offers for this card right now.</p>
        ) : (
          offers.map((o) => (
            <Link key={o.id} href="/offers" className={ROW}>
              <span className="min-w-0">{isTransfer(o) ? `Transfer bonus to ${o.transfer_partner}` : o.merchant_name}</span>
              <span className="shrink-0 font-mono">{buildStoryCopy(o).value}</span>
            </Link>
          ))
        )}
        {!isLoading && missing && (
          <p className="border-b border-gph-line py-3 text-sm text-gph-muted">
            {offers.length > 0 ? 'Some offers didn’t load.' : 'Offers didn’t load.'} Try again in a moment.
          </p>
        )}
        {tip && (
          <Link href={postPath(tip.id)} className={ROW}>
            <span className="min-w-0">From the board: {tip.title}</span>
          </Link>
        )}
      </section>
    </>
  );
}
