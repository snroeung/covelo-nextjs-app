'use client';

import { useRef, type CSSProperties } from 'react';
import { CardFront } from '@/components/cards/CardFaces';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { usePullToFan } from '@/hooks/usePullToFan';
import { FAN_STEP_PX, PEEK_PX, stickyTop } from '@/lib/cards/stackGesture';
import { ISSUER_LABELS } from '@/lib/discover/offerCopy';
import type { CatalogCard } from '@/lib/types/cards';

/** Desktop stack: pick a card, details show beside it. Nothing here animates. */
export function DesktopCardStack({ cards, selectedId, onSelect }: {
  cards: CatalogCard[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ul aria-label="Cards" className="flex w-[340px] shrink-0 flex-col">
      {cards.map((c, i) => (
        <li key={c.id} className={i === 0 ? '' : '-mt-[150px]'}>
          <button
            type="button"
            aria-pressed={c.id === selectedId}
            aria-label={`${ISSUER_LABELS[c.issuer]} ${c.name}`}
            onClick={() => onSelect(c.id)}
            className={`block w-full rounded-2xl outline-offset-3 focus-visible:outline-[2.5px] focus-visible:outline-gph-accent-green ${
              c.id === selectedId ? 'outline-[2.5px] outline-gph-ink' : ''
            }`}
          >
            <CardFront card={c} sizes="340px" decorative priority={i < 3} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Phone stack: scrolling tucks the cards in at the top, pulling down at the top fans them out. */
export function MobileCardStack({ cards, onOpen }: { cards: CatalogCard[]; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLUListElement>(null);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  usePullToFan(ref, !reducedMotion);

  return (
    <ul ref={ref} aria-label="Cards" data-testid="card-stack" className="cv-card-stack">
      {cards.map((c, i) => (
        <li
          key={c.id}
          style={{ '--tuck': `${stickyTop(i)}px`, '--spread': `${i * FAN_STEP_PX}px`, '--peek': `${PEEK_PX}px` } as CSSProperties}
        >
          <button
            type="button"
            aria-label={`Open ${ISSUER_LABELS[c.issuer]} ${c.name}`}
            aria-haspopup="dialog"
            onClick={() => onOpen(c.id)}
            className="block w-full rounded-[14px] focus-visible:outline-[2.5px] focus-visible:-outline-offset-4 focus-visible:outline-white"
          >
            <CardFront card={c} sizes="100vw" decorative priority={i < 3} />
          </button>
        </li>
      ))}
    </ul>
  );
}
