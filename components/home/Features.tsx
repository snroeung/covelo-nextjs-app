import type { ReactNode } from 'react';
import Link from 'next/link';
import { isEnabled, type FlagName } from '@/lib/feature-flags';
import { BoardArt, CardsArt, DealArt, TripArt } from '@/components/home/FeatureArt';

interface FeatureTile {
  title: string;
  body: string;
  cta: string;
  href: string;
  /** Every flag the proxy checks for href: the tile hides with its page, as the link would bounce back here */
  flags: FlagName[];
  art: ReactNode;
}

const TILES: FeatureTile[] = [
  {
    title: 'Discover deals',
    body: 'Browse transfer bonuses, partner deals and statement credits, picked by real people.',
    cta: 'Browse deals', href: '/discover', flags: ['ui:discover'], art: <DealArt />,
  },
  {
    title: 'The board',
    body: 'Share travel tips and live offers with other travelers, and save posts for later.',
    cta: 'Open the board', href: '/discover/board', flags: ['ui:discover', 'ui:board'], art: <BoardArt />,
  },
  {
    title: 'Cards',
    body: 'See each card’s annual fee, points and biggest features, next to the offers live on it now.',
    cta: 'See cards', href: '/cards', flags: ['ui:cards'], art: <CardsArt />,
  },
  {
    title: 'Trip planner',
    body: 'Plan a trip day by day, with your flights, stays and things to do in one place.',
    cta: 'Plan a trip', href: '/trip-planner', flags: ['ui:trip-planner'], art: <TripArt />,
  },
];

// Features section: what works today. No status badges and no subtext under the
// heading; planned work lives in Roadmap.
export function Features() {
  return (
    <section id="features" aria-labelledby="features-heading" className="mx-auto max-w-[1280px] px-4 pt-12 sm:px-6 sm:pt-20">
      <div className="border-b-2 border-gph-ink pb-4">
        <h2 id="features-heading" className="text-[40px] font-extrabold leading-none tracking-[-0.04em] text-gph-ink sm:text-[56px]">Features</h2>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {TILES.filter((t) => t.flags.every((f) => isEnabled(f))).map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className="flex flex-col overflow-hidden rounded-[14px] border border-gph-line bg-gph-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gph-ink"
          >
            <div className="flex h-[150px] flex-col justify-center border-b border-gph-line bg-gph-bg p-[18px]">{t.art}</div>
            <div className="flex flex-1 flex-col gap-2 px-[18px] pb-5 pt-[18px]">
              <h3 className="text-xl font-extrabold tracking-[-0.02em] text-gph-ink">{t.title}</h3>
              <p className="text-sm leading-[1.55] text-gph-muted">{t.body}</p>
              <span className="mt-auto pt-2.5 font-mono text-[10px] font-extrabold uppercase tracking-[0.14em] text-gph-ink">{t.cta} →</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
