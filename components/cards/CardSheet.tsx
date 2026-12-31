'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CardBack, CardFront } from '@/components/cards/CardFaces';
import { CardDetails } from '@/components/cards/CardDetails';
import { useScrollLock } from '@/hooks/useScrollLock';
import type { CatalogCard } from '@/lib/types/cards';

const FOCUSABLE = 'a[href], button:not([disabled])';

/** Phone view of one card: pops up over the stack, tap the card to turn it over. Mount it to open it. */
export function CardSheet({ card, allNames, onClose }: { card: CatalogCard; allNames: readonly string[]; onClose: () => void }) {
  useScrollLock();
  const panelRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLButtonElement>(null);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    flipRef.current?.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') { onClose(); return; }
    if (e.key !== 'Tab') return;
    const items = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!items?.length) return;
    const edge = e.shiftKey ? items[0] : items[items.length - 1];
    if (document.activeElement !== edge) return;
    e.preventDefault();
    (e.shiftKey ? items[items.length - 1] : items[0]).focus();
  }

  return createPortal(
    <div className="fixed inset-0 z-[60]" onKeyDown={onKeyDown}>
      <div aria-hidden="true" onClick={onClose} className="cv-card-fade absolute inset-0 bg-black/30 backdrop-blur-sm" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="card-sheet-title"
        className="cv-card-pop absolute inset-x-0 bottom-0 top-[70px] overflow-y-auto overscroll-contain rounded-t-[20px] bg-gph-card px-4 pt-3.5 pb-[max(2rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="card-sheet-title" className="min-w-0 text-xl font-extrabold tracking-tight text-gph-ink">{card.name}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 shrink-0 rounded-full bg-gph-linesoft px-4 text-[13px] font-bold text-gph-ink focus-visible:outline-2 focus-visible:outline-gph-ink"
          >
            Done
          </button>
        </div>

        <div className="mx-auto mt-3.5 max-w-[420px] [perspective:1200px]">
          <button
            ref={flipRef}
            type="button"
            aria-pressed={flipped}
            onClick={() => setFlipped((f) => !f)}
            className={`cv-card-flip relative block w-full rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-gph-ink ${flipped ? 'is-flipped' : ''}`}
          >
            <span className="sr-only">Flip card.</span>
            <span aria-hidden={flipped} className="cv-card-face block"><CardFront card={card} sizes="100vw" /></span>
            <span aria-hidden={!flipped} className="cv-card-face absolute inset-0 block [transform:rotateY(180deg)]"><CardBack card={card} /></span>
          </button>
        </div>
        <p className="mt-2.5 text-center text-[12.5px] text-gph-muted">Tap the card to flip it</p>

        <CardDetails card={card} allNames={allNames} />
      </div>
    </div>,
    document.body,
  );
}
