'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { CardBack, CardFront } from '@/components/cards/CardFaces';
import { CardDetailsPanel } from '@/components/cards/CardDetailsPanel';
import { btn } from '@/components/ui/button';
import { useScrollLock } from '@/hooks/useScrollLock';
import { useSwipeDismiss } from '@/hooks/useSwipeDismiss';
import type { OfferGroup } from '@/lib/cards/offerGroups';
import { slotClip, slotTransform, type CardSlot } from '@/lib/cards/stackGesture';
import type { CatalogCard } from '@/lib/types/cards';

const GLIDE: KeyframeAnimationOptions = { duration: 460, easing: 'cubic-bezier(.3, .9, .25, 1)' };
// Wider than the card, so its shadow isn't cut off
const UNCLIPPED = 'inset(-40px -40px -40px -40px round 14px)';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Phone view of one card, between the nav bar and the tab bar, which stay usable. The card glides
 * here from its slot in the stack while the others drop into a pile at the bottom; Done, the pile,
 * Escape or a swipe down sends it back. Tap the card to turn it over, and "More details" fades in.
 * Mount it to open it.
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
  // The hint has done its job after the first tap
  const [tapped, setTapped] = useState(false);
  const [closing, setClosing] = useState(false);
  const [more, setMore] = useState(false);
  /** More details is sliding back down */
  const [moreLeaving, setMoreLeaving] = useState(false);
  const [groupId, setGroupId] = useState<OfferGroup['id'] | null>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  // Read before the stack behind goes inert, which takes focus off it
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  // Below the nav bar, or at the screen's top once that has scrolled away
  const [top] = useState(() => Math.max(document.querySelector('main')?.getBoundingClientRect().top ?? 0, 0));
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
    // The sheet, not the card: focusing the card could draw an outline around it
    sheetRef.current?.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, [opener]);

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
    setMore(false);
    onClosing();
    const back = el.animate([
      { transform: now.top === rest.top ? 'none' : from, clipPath: UNCLIPPED },
      { transform: slotTransform(slot, rest), clipPath: slotClip(slot, rest.width) },
    ], { ...GLIDE, duration: 380, fill: 'forwards' });
    back.onfinish = onClose;
    flight.current = back;
  }, [closing, onClose, onClosing, slot]);

  useSwipeDismiss(sheetRef, scrollerRef, close);

  function closeMore() {
    if (still()) moreGone();
    else setMoreLeaving(true);
  }

  function moreGone() {
    setMore(false);
    setMoreLeaving(false);
    setGroupId(null);
    // Its button is back once this has rendered; face up there is none
    requestAnimationFrame(() => (flipped ? moreRef : sheetRef).current?.focus({ preventScroll: true }));
  }

  // Escape goes back one step at a time
  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (groupId) setGroupId(null);
    else if (more) closeMore();
    else close();
  }

  return createPortal(
    <div
      ref={sheetRef}
      role="dialog"
      // Tapping plain text keeps focus in here, so Escape still works
      tabIndex={-1}
      aria-labelledby="card-sheet-title"
      onKeyDown={onKeyDown}
      style={{ top }}
      className={`cv-card-sheet fixed inset-x-0 bottom-[calc(57px+env(safe-area-inset-bottom))] transition-transform duration-300 ease-out outline-none motion-reduce:transition-none ${more ? 'z-[45]' : 'z-30'} ${closing ? 'is-closing pointer-events-none' : ''}`}
    >
      {/* Its own layer: it fades while the card, which never does, flies over it */}
      <div aria-hidden="true" className="cv-card-fade absolute inset-0 bg-gph-bg" />
      <div ref={scrollerRef} inert={more} className="absolute inset-0 overflow-y-auto overflow-x-hidden overscroll-contain">
        <div className="cv-sheet-body">
          <div className="cv-card-fade absolute inset-x-4 top-3 flex items-center justify-between gap-3">
            <h2 id="card-sheet-title" className="min-w-0 truncate text-[22px] font-extrabold tracking-[-0.03em] text-gph-ink">{card.name}</h2>
            <button type="button" onClick={close} className={btn('secondary', 'md', 'shrink-0')}>
              Done
            </button>
          </div>

          <div ref={cardRef} className="cv-sheet-card z-10 origin-top-left [perspective:1200px]">
            <button
              type="button"
              aria-pressed={flipped}
              onClick={() => { setTapped(true); setFlipped((f) => !f); }}
              className={`cv-card-flip relative block w-full rounded-[14px] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-gph-ink ${flipped ? 'is-flipped' : ''}`}
            >
              <span className="sr-only">Flip card.</span>
              <span aria-hidden={flipped} className="cv-card-face block"><CardFront card={card} sizes="100vw" /></span>
              <span aria-hidden={!flipped} className="cv-card-face absolute inset-0 block [transform:rotateY(180deg)]"><CardBack card={card} /></span>
            </button>
          </div>

          <div className="cv-sheet-brief cv-card-rise">
            <p className={`cv-sheet-hint absolute inset-x-0 text-center text-sm text-gph-muted ${tapped ? 'is-gone' : ''}`}>Tap the card to flip it</p>
            <div className={`cv-card-more ${flipped ? 'is-shown' : ''}`}>
              <button ref={moreRef} type="button" onClick={() => setMore(true)} className={btn('primary', 'lg', 'w-full!')}>More details</button>
            </div>
          </div>

          {pile.length > 0 && (
            <div className="cv-sheet-pile cv-card-pile">
              {pile.map((c, i) => (
                <span key={c.id} aria-hidden="true" style={{ '--i': i } as CSSProperties}><CardFront card={c} sizes="100vw" decorative /></span>
              ))}
              <button type="button" aria-label="Back to all cards" onClick={close} className="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gph-ink" />
            </div>
          )}
        </div>
      </div>
      {more && (
        <CardDetailsPanel card={card} allNames={allNames} groupId={groupId} onGroup={setGroupId} onClose={closeMore} leaving={moreLeaving} onLeft={moreGone} />
      )}
    </div>,
    document.body,
  );
}
