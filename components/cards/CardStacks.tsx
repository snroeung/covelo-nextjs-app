'use client';

import { useRef, type CSSProperties } from 'react';
import { CardFront } from '@/components/cards/CardFaces';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { usePullToFan } from '@/hooks/usePullToFan';
import { FAN_STEP_PX, PEEK_PX, stickyTop, type CardSlot } from '@/lib/cards/stackGesture';
import { ISSUER_LABELS } from '@/lib/discover/offerCopy';
import type { CatalogCard } from '@/lib/types/cards';

/** Phone stack: scrolling tucks the cards in at the top, pulling down at the top fans them out. */
export function MobileCardStack({ cards, openId, parted, onOpen }: {
  cards: CatalogCard[];
  /** The card that is out of the stack: its slot stays empty */
  openId: string | null;
  /** The rest have dropped out of the way */
  parted: boolean;
  onOpen: (id: string, slot: CardSlot) => void;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  usePullToFan(ref, !reducedMotion);

  function open(id: string, li: HTMLElement) {
    const { left, top, width, height } = li.getBoundingClientRect();
    const next = li.nextElementSibling?.getBoundingClientRect();
    onOpen(id, { left, top, width, height, strip: next ? Math.min(next.top - top, height) : height });
  }

  return (
    <ul ref={ref} aria-label="Cards" data-testid="card-stack" className={`cv-card-stack ${parted ? 'is-parted' : ''}`}>
      {cards.map((c, i) => (
        <li
          key={c.id}
          className={c.id === openId ? 'is-out' : undefined}
          style={{ '--tuck': `${stickyTop(i)}px`, '--spread': `${i * FAN_STEP_PX}px`, '--peek': `${PEEK_PX}px` } as CSSProperties}
        >
          <button
            type="button"
            aria-label={`Open ${ISSUER_LABELS[c.issuer]} ${c.name}`}
            aria-haspopup="dialog"
            onClick={(e) => open(c.id, e.currentTarget.parentElement!)}
            className="block w-full rounded-[14px] focus-visible:outline-[2.5px] focus-visible:-outline-offset-4 focus-visible:outline-white"
          >
            <CardFront card={c} sizes="100vw" decorative priority={i < 3} />
          </button>
        </li>
      ))}
    </ul>
  );
}
