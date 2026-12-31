'use client';

import { useState } from 'react';
import { BoardTip, OfferChips, OfferGroupButton, OfferRows, OffersNote } from '@/components/cards/CardOffers';
import { btn } from '@/components/ui/button';
import { useCardOffers } from '@/hooks/useCardCatalog';
import { rowsForChip, type ChipId, type OfferGroup } from '@/lib/cards/offerGroups';
import type { CatalogCard } from '@/lib/types/cards';

/** Offers shown before "Show all" */
const FIRST_ROWS = 10;

/** Desktop: biggest features, then the card's live offers, one group open at a time. Key it by card. */
export function CardDetails({ card, allNames }: { card: CatalogCard; allNames: readonly string[] }) {
  const { groups, count, isLoading, missing } = useCardOffers(card);
  const [openId, setOpenId] = useState<OfferGroup['id'] | null>(null);

  return (
    <>
      {card.features.length > 0 && (
        <section className="mb-6">
          <h3 className="text-sm font-bold text-gph-accent-green">Biggest features</h3>
          <ul className={`mt-2.5 grid gap-2.5 ${card.features.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
            {card.features.map((f, i) => (
              <li key={i} className="rounded-[10px] border border-gph-line bg-gph-card px-4 py-3">
                <div className="text-[15px] font-bold text-gph-ink">{f.title}</div>
                {f.description && <p className="mt-0.5 text-sm leading-normal text-gph-muted">{f.description}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3 className="border-b-[1.5px] border-gph-ink pb-2 text-sm font-bold text-gph-ink">
          Live offers for this card{isLoading ? '' : ` (${count})`}
        </h3>
        {groups.map((g) => (
          <div key={g.id} className="border-b border-gph-line">
            <OfferGroupButton group={g} expanded={g.id === openId} onClick={() => setOpenId(g.id === openId ? null : g.id)} />
            {g.id === openId && <OpenGroup group={g} />}
          </div>
        ))}
        <OffersNote isLoading={isLoading} missing={missing} any={count > 0} />
        <BoardTip card={card} allNames={allNames} />
      </section>
    </>
  );
}

function OpenGroup({ group }: { group: OfferGroup }) {
  const [chip, setChip] = useState<ChipId>('all');
  const [all, setAll] = useState(false);
  const rows = rowsForChip(group, chip);
  return (
    <div className="pb-4 pt-0.5">
      <OfferChips group={group} chip={chip} onPick={(c) => { setChip(c); setAll(false); }} className="mb-1.5 flex-wrap" />
      <OfferRows rows={all ? rows : rows.slice(0, FIRST_ROWS)} className="grid gap-x-7 lg:grid-cols-2" />
      {!all && rows.length > FIRST_ROWS && (
        <button type="button" onClick={() => setAll(true)} className={btn('secondary', 'md', 'mt-3.5')}>Show all {rows.length}</button>
      )}
    </div>
  );
}
