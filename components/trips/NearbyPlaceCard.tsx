'use client';

import { useTheme } from '@/contexts/ThemeContext';
import { btn } from '@/components/ui/button';
import type { NearbyPlace } from '@/lib/places';

/** Compact place row for the results panel beside the expanded trip map. */
export function NearbyPlaceCard({
  place, active, added, addLabel, onAdd, onSelect, onHoverStart, onHoverEnd,
}: {
  place: Pick<NearbyPlace, 'id' | 'name' | 'address' | 'kind' | 'photoUrl'>;
  active: boolean;
  added: boolean;
  /** e.g. "Add to Day 2" or "Add to trip". */
  addLabel: string;
  onAdd: () => void;
  /** Click anywhere on the card (or its name) — keeps the pin highlighted until another is picked. */
  onSelect: () => void;
  onHoverStart: () => void;
  onHoverEnd: () => void;
}) {
  const { isDark } = useTheme();
  const ink = isDark ? 'text-gph-dark-ink' : 'text-gray-900';
  const muted = isDark ? 'text-gph-dark-muted' : 'text-gray-500';
  const line = isDark ? 'border-gph-dark-line' : 'border-gray-200';
  const thumbBg = isDark ? 'bg-gph-dark-linesoft' : 'bg-gray-100';

  return (
    <div
      data-testid="nearby-place"
      onClick={onSelect}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      className={`shrink-0 rounded-xl border p-2.5 flex gap-2.5 transition-colors cursor-pointer ${active ? 'border-lime-500 ring-1 ring-lime-500' : line}`}
    >
      {place.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- proxied dynamic photo URL
        <img src={place.photoUrl} alt="" loading="lazy" decoding="async" draggable={false} className="w-16 h-16 rounded-lg object-cover shrink-0" />
      ) : (
        <div className={`w-16 h-16 rounded-lg flex items-center justify-center text-xl shrink-0 ${thumbBg}`} aria-hidden>
          <svg className={`w-5 h-5 ${muted}`} viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 00-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 00-7-7zm0 9.5A2.5 2.5 0 119.5 9 2.5 2.5 0 0112 11.5z" /></svg>
        </div>
      )}
      <div className="flex-1 min-w-0 flex flex-col">
        <button type="button" onClick={onSelect} aria-pressed={active} className={`text-left text-[13px] font-semibold leading-snug line-clamp-2 ${ink}`}>
          {place.name}
        </button>
        {place.kind && <p className={`text-[11px] truncate ${muted}`}>{place.kind}</p>}
        {place.address && <p className={`text-[11px] truncate ${muted}`}>{place.address}</p>}
        <button
          type="button"
          disabled={added}
          onClick={onAdd}
          className={btn('value', 'md', 'mt-1.5 self-start text-xs! disabled:opacity-100')}
        >
          {added ? 'Added ✓' : addLabel}
        </button>
      </div>
    </div>
  );
}
