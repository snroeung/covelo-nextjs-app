'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { BoardTip, Chevron, OfferChips, OfferGroupButton, OfferRows, OffersNote } from '@/components/cards/CardOffers';
import { useCardOffers } from '@/hooks/useCardCatalog';
import { rowsForChip, type ChipId, type OfferGroup } from '@/lib/cards/offerGroups';
import type { CatalogCard } from '@/lib/types/cards';

const ICON = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gph-ink';
const HEADING = 'text-sm font-bold text-gph-accent-green';

/** Phone: "More details", a card of its own under the flipped one. A long offer list grows it over that card. */
export function CardDetailsPanel({ card, allNames, groupId, onGroup, onClose }: {
  card: CatalogCard;
  allNames: readonly string[];
  /** The offer group being read, or null for the details themselves */
  groupId: OfferGroup['id'] | null;
  onGroup: (id: OfferGroup['id'] | null) => void;
  onClose: () => void;
}) {
  const { groups, count, isLoading, missing } = useCardOffers(card);
  const [chip, setChip] = useState<ChipId>('all');
  const panelRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /** Where the details were scrolled to, and which group was opened from them */
  const from = useRef<{ top: number; id: OfferGroup['id'] } | null>(null);
  const group = groups.find((g) => g.id === groupId);

  // Each view starts with focus on something in it; coming back lands on the group that was open
  useLayoutEffect(() => {
    if (group) { listRef.current?.scrollTo(0, 0); panelRef.current?.querySelector('button')?.focus({ preventScroll: true }); return; }
    if (!from.current) { panelRef.current?.focus({ preventScroll: true }); return; }
    listRef.current?.scrollTo(0, from.current.top);
    panelRef.current?.querySelector<HTMLElement>(`[data-group="${from.current.id}"]`)?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the view changes, not on every refetch
  }, [group?.id]);

  function open(id: OfferGroup['id']) {
    from.current = { top: listRef.current?.scrollTop ?? 0, id };
    setChip('all');
    onGroup(id);
  }

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-labelledby="card-more-title"
      // Scrolling in here must not drag the whole view down
      data-no-swipe
      className={`cv-sheet-panel flex flex-col overflow-hidden rounded-[14px] border border-gph-line bg-gph-card shadow-[0_6px_18px_rgba(0,0,0,0.08)] outline-none ${group ? 'is-tall' : ''}`}
    >
      <div className={`flex shrink-0 items-center justify-between gap-3 border-b border-gph-line py-1 pr-1.5 ${group ? 'pl-1' : 'pl-4'}`}>
        <div className="flex min-w-0 items-center gap-0.5">
          {group && (
            <button type="button" aria-label="Back to more details" onClick={() => onGroup(null)} className={`${ICON} text-gph-ink`}>
              <Chevron size={20} className="rotate-180" />
            </button>
          )}
          <h3 id="card-more-title" className="text-[17px] font-extrabold tracking-tight text-gph-ink">
            {group ? `${group.title} (${group.rows.length})` : 'More details'}
          </h3>
        </div>
        <button type="button" aria-label="Close more details" onClick={onClose} className={`${ICON} text-gph-muted`}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      {group ? (
        <>
          <OfferChips group={group} chip={chip} onPick={(c) => { setChip(c); listRef.current?.scrollTo(0, 0); }} className="shrink-0 overflow-x-auto px-4 py-2.5 [scrollbar-width:none]" />
          <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3.5">
            <OfferRows rows={rowsForChip(group, chip)} />
          </div>
        </>
      ) : (
        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4.5 pt-3.5">
          {card.earn_rates && (
            <>
              <h4 className={HEADING}>How you earn</h4>
              <p className="mb-4.5 mt-1 text-sm leading-normal text-gph-ink">{card.earn_rates}</p>
            </>
          )}
          {card.features.length > 0 && (
            <>
              <h4 className={HEADING}>Biggest features</h4>
              <ul className="mb-5 mt-0.5">
                {card.features.map((f, i) => (
                  <li key={i} className="border-b border-gph-line py-2.5">
                    <div className="text-[15px] font-bold text-gph-ink">{f.title}</div>
                    {f.description && <p className="mt-0.5 text-sm leading-normal text-gph-muted">{f.description}</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h4 className={HEADING}>Live offers{isLoading ? '' : ` (${count})`}</h4>
          {groups.map((g) => (
            <div key={g.id} className="border-b border-gph-line">
              <OfferGroupButton group={g} onClick={() => open(g.id)} />
            </div>
          ))}
          <OffersNote isLoading={isLoading} missing={missing} any={count > 0} />
          <BoardTip card={card} allNames={allNames} />
        </div>
      )}
    </section>
  );
}
