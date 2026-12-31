'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CardBack, CardFront } from '@/components/cards/CardFaces';
import { CardDetails } from '@/components/cards/CardDetails';
import { btn } from '@/components/ui/button';
import { useScrollLock } from '@/hooks/useScrollLock';
import { useSwipeDismiss } from '@/hooks/useSwipeDismiss';
import { slotClip, slotTransform, type CardSlot } from '@/lib/cards/stackGesture';
import type { CatalogCard } from '@/lib/types/cards';

const FOCUSABLE = 'a[href], button:not([disabled])';
const GLIDE: KeyframeAnimationOptions = { duration: 460, easing: 'cubic-bezier(.3, .9, .25, 1)' };
// Wider than the card, so its shadow isn't cut off
const UNCLIPPED = 'inset(-40px -40px -40px -40px round 14px)';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Phone view of one card. The card glides here from its slot in the stack while the others drop
 * into a pile at the bottom; Done, the pile, Escape or a swipe down sends it back.
 * Tap the card to turn it over. Mount it to open it.
 */
export function CardSheet({ card, slot, pile, allNames, onClosing, onClose }: {
  card: CatalogCard;
  slot: CardSlot;
  /** Cards to show in the pile */
  pile: readonly CatalogCard[];
  allNames: readonly string[];
  /** The card has started back to the stack */
  onClosing: () => void;
  /** It has arrived */
  onClose: () => void;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const flight = useRef<Animation | null>(null);
  const openedWidth = useRef(0);
  const [flipped, setFlipped] = useState(false);
  const [closing, setClosing] = useState(false);
  // Released as the card leaves, so the stack is back in its scrolled place when it lands
  useScrollLock(!closing);

  useLayoutEffect(() => {
    openedWidth.current = window.innerWidth;
    const el = cardRef.current;
    const scroller = scrollerRef.current;
    if (!el || !scroller || still()) return;
    // A scroll box clips; let the card fly over its edges
    scroller.style.overflow = 'visible';
    const target = el.getBoundingClientRect();
    flight.current = el.animate([
      { transform: slotTransform(slot, target), clipPath: slotClip(slot, target.width) },
      { transform: 'none', clipPath: UNCLIPPED },
    ], GLIDE);
    flight.current.onfinish = () => { scroller.style.overflow = ''; };
    return () => flight.current?.cancel();
  }, [slot]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    // The sheet, not the card: focusing the card could draw an outline around it
    sheetRef.current?.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, []);

  const close = useCallback(() => {
    if (closing) return;
    const el = cardRef.current;
    const scroller = scrollerRef.current;
    // After a rotation the slot is somewhere else: just close
    if (!el || !scroller || still() || window.innerWidth !== openedWidth.current) { onClose(); return; }
    // Closing mid-flight starts from wherever the card has got to
    const from = getComputedStyle(el).transform;
    const now = el.getBoundingClientRect();
    flight.current?.cancel();
    // Same unclipping as on the way in, holding the scrolled position by hand
    const scrolled = scroller.scrollTop;
    scroller.style.overflow = 'visible';
    scroller.style.transform = `translateY(${-scrolled}px)`;
    const rest = el.getBoundingClientRect();
    setClosing(true);
    setFlipped(false);
    onClosing();
    const back = el.animate([
      { transform: now.top === rest.top ? 'none' : from, clipPath: UNCLIPPED },
      { transform: slotTransform(slot, rest), clipPath: slotClip(slot, rest.width) },
    ], { ...GLIDE, duration: 380, fill: 'forwards' });
    back.onfinish = onClose;
    flight.current = back;
  }, [closing, onClose, onClosing, slot]);

  useSwipeDismiss(sheetRef, scrollerRef, close);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    const items = sheetRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!items?.length) return;
    const edge = e.shiftKey ? items[0] : items[items.length - 1];
    const onSheet = e.shiftKey && document.activeElement === sheetRef.current;
    if (document.activeElement !== edge && !onSheet) return;
    e.preventDefault();
    (e.shiftKey ? items[items.length - 1] : items[0]).focus();
  }

  return createPortal(
    <div className={`cv-card-sheet fixed inset-0 z-[60] ${closing ? 'is-closing' : ''}`} onKeyDown={onKeyDown}>
      <div aria-hidden="true" onClick={close} className="cv-card-fade absolute inset-0 touch-none bg-black/30 backdrop-blur-sm" />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        // Tapping plain text keeps focus in here, so Escape and Tab still work
        tabIndex={-1}
        aria-labelledby="card-sheet-title"
        className={`absolute inset-x-0 bottom-0 top-[70px] transition-transform duration-300 ease-out outline-none motion-reduce:transition-none ${closing ? 'pointer-events-none' : ''}`}
      >
        {/* Its own layer: it fades while the card, which never does, flies over it */}
        <div aria-hidden="true" className="cv-card-fade absolute inset-0 rounded-t-[20px] bg-gph-card" />
        <div
          ref={scrollerRef}
          className={`absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain rounded-t-[20px] px-4 pt-3.5 ${pile.length > 0 ? 'pb-28' : 'pb-8'}`}
        >
          <div className="cv-card-fade flex items-center justify-between gap-3">
            <h2 id="card-sheet-title" className="min-w-0 text-xl font-extrabold tracking-tight text-gph-ink">{card.name}</h2>
            <button type="button" onClick={close} className={btn('secondary', 'md', 'shrink-0')}>
              Done
            </button>
          </div>

          <div ref={cardRef} className="relative z-10 mx-auto mt-3.5 max-w-[420px] origin-top-left [perspective:1200px]">
            <button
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

          <div className="cv-card-rise">
            <p className="mt-2.5 text-center text-[12.5px] text-gph-muted">Tap the card to flip it, swipe down to put it back</p>
            <CardDetails card={card} allNames={allNames} />
          </div>
        </div>

        {pile.length > 0 && (
          <button
            type="button"
            aria-label="Back to all cards"
            onClick={close}
            className="cv-card-pile absolute inset-x-0 bottom-0 block h-[calc(4rem+env(safe-area-inset-bottom))] overflow-hidden px-4 pt-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gph-ink"
          >
            {pile.map((c, i) => (
              <span key={c.id} className="absolute inset-x-4 mx-auto block max-w-[420px]" style={{ top: 8 + i * 14 }}>
                <CardFront card={c} sizes="100vw" decorative />
              </span>
            ))}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
