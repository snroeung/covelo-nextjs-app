'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CardBack, CardFront } from '@/components/cards/CardFaces';
import { CardDetails } from '@/components/cards/CardDetails';
import { DESKTOP_LAND_MS } from '@/lib/cards/stackGesture';
import { ISSUER_LABELS } from '@/lib/discover/offerCopy';
import type { CatalogCard } from '@/lib/types/cards';

/**
 * Desktop: a pile on the left. Clicking a card slides it out from under the ones above it and
 * lands it on the right as the front; then the back turns out of it and the details rise in.
 * Clicking it again, or picking another, sends it back. Opens with every card in the pile.
 */
export function DesktopCards({ cards, allNames }: { cards: CatalogCard[]; allNames: readonly string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [outId, setOutId] = useState<string | null>(null);
  const [landed, setLanded] = useState(false);
  // "My cards only" may have filtered it out of the pile
  const out = cards.find((c) => c.id === outId);

  useEffect(() => () => clearTimeout(timer.current), []);

  function pick(id: string) {
    clearTimeout(timer.current);
    if (id === out?.id) { setOutId(null); return; }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setOutId(id);
    setLanded(still);
    if (!still) timer.current = setTimeout(() => setLanded(true), DESKTOP_LAND_MS);
    // It lands at the top, which may have been scrolled away
    if (ref.current && ref.current.getBoundingClientRect().top < 0) {
      ref.current.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
    }
  }

  return (
    <div className="[container-type:inline-size]">
      <div ref={ref} className="cv-pile scroll-mt-6" style={{ '--n': cards.length } as CSSProperties}>
        <ul aria-label="Cards">
          {cards.map((c, i) => (
            <li key={c.id} className={c.id === out?.id ? 'is-out' : undefined} style={{ '--i': i } as CSSProperties}>
              <button
                type="button"
                aria-pressed={c.id === out?.id}
                aria-label={`${ISSUER_LABELS[c.issuer]} ${c.name}`}
                onClick={() => pick(c.id)}
                className="block w-full rounded-[14px] outline-offset-3 focus-visible:outline-[2.5px] focus-visible:outline-gph-accent-green"
              >
                <CardFront card={c} sizes="380px" decorative priority={i < 3} />
              </button>
            </li>
          ))}
        </ul>
        {out && landed && (
          <article key={out.id} aria-labelledby="card-name">
            <header className="cv-card-in">
              <p className="text-sm font-semibold text-gph-muted">{ISSUER_LABELS[out.issuer]}</p>
              <h2 id="card-name" className="mt-0.5 truncate text-[34px] font-extrabold leading-[1.15] tracking-[-0.03em] text-gph-ink">{out.name}</h2>
            </header>
            {/* The first cell is where the card itself lands */}
            <div className="cv-pile-faces">
              <div className="cv-pile-back">
                <div className="cv-pile-turn">
                  <div className="cv-card-face"><CardBack card={out} /></div>
                  <div aria-hidden="true" className="cv-card-face absolute inset-0 [transform:rotateY(180deg)]"><CardFront card={out} sizes="380px" decorative /></div>
                </div>
              </div>
            </div>
            <div className="cv-card-in [--in-delay:.35s]">
              <CardDetails card={out} allNames={allNames} />
            </div>
          </article>
        )}
      </div>
    </div>
  );
}
