import type { CSSProperties } from 'react';
import { LoadingRegion, Shimmer, StatusCycle } from '@/components/ui/loading/primitives';

const LINES = ['Shuffling the cards…', 'Checking card features…', 'Matching live offers…'];
const CARDS = [0, 1, 2, 3, 4, 5];
const TILES = ['58%', '72%', '64%', '80%'];

/** Card outlines dealt into the stack one by one, shaped like the page that replaces them. */
export function CardsLoading() {
  return (
    <LoadingRegion label="Loading cards">
      <StatusCycle lines={LINES} className="mb-4" />
      <div className="flex items-start gap-10">
        <div className="w-full md:w-[340px] md:shrink-0" aria-hidden="true">
          {CARDS.map((i) => (
            <div key={i} className="cv-deal" style={{ '--i': i } as CSSProperties}>
              <Shimmer className="aspect-[1.586/1] w-full rounded-[14px]! border border-gph-line" />
            </div>
          ))}
        </div>
        <div className="hidden min-w-0 flex-1 md:block" aria-hidden="true">
          <Shimmer className="h-3 w-24" />
          <Shimmer className="mt-3 h-8 w-64" />
          <div className="mt-6 flex flex-wrap gap-5">
            <Shimmer className="aspect-[1.586/1] w-[340px] max-w-full rounded-[14px]!" />
            <Shimmer className="aspect-[1.586/1] w-[340px] max-w-full rounded-[14px]!" />
          </div>
          <div className="mt-7 grid grid-cols-2 gap-2.5">
            {TILES.map((w) => (
              <div key={w} className="rounded-[10px] border border-gph-line px-4 py-3.5">
                <Shimmer className="h-3.5" style={{ width: w }} />
                <Shimmer className="mt-2.5 h-2.5 w-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </LoadingRegion>
  );
}
