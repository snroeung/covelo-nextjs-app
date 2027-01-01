import type { CSSProperties } from 'react';
import { LoadingRegion, Shimmer, StatusCycle } from '@/components/ui/loading/primitives';

const LINES = ['Shuffling the cards…', 'Checking card features…', 'Matching live offers…'];
const CARDS = [0, 1, 2, 3, 4, 5];

/** Card outlines dealt into the stack one by one, like the pile that replaces them. */
export function CardsLoading() {
  return (
    <LoadingRegion label="Loading cards">
      <StatusCycle lines={LINES} className="mb-4" />
      <div className="w-full md:w-80" aria-hidden="true">
        {CARDS.map((i) => (
          <div key={i} className="cv-deal" style={{ '--i': i } as CSSProperties}>
            <Shimmer className="aspect-[1.586/1] w-full rounded-[14px]! border border-gph-line" />
          </div>
        ))}
      </div>
    </LoadingRegion>
  );
}
