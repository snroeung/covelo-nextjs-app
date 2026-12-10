'use client';

import { useTheme } from '@/contexts/ThemeContext';
import { usePointsCalc } from '@/hooks/usePointsCalc';
import { useLiveTransferBonus } from '@/lib/points/transferBonus';

// Compact hotel card for the narrow results panel beside the expanded map.
// HotelCard renders its desktop (md:) layout here — the breakpoint keys off the
// viewport, not this ~360px column — so its text, image and banners are too big.
// This card is sized for the panel: small thumbnail, readable 2-line name,
// per-night price, tiny amenity chips, and one-line collection/bonus badges.

function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / 86_400_000);
}

export function MapHotelCard({
  searchResult, active = false, saved = false,
  onOpen, onAdd, onHoverStart, onHoverEnd,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  searchResult: any;
  active?: boolean;
  saved?: boolean;
  onOpen: () => void;
  onAdd: () => void;
  onHoverStart?: () => void;
  onHoverEnd?: () => void;
}) {
  const { isDark } = useTheme();

  const acc         = searchResult.accommodation ?? {};
  const checkIn     = searchResult.check_in_date as string;
  const checkOut    = searchResult.check_out_date as string;
  const nights      = Math.max(1, nightsBetween(checkIn, checkOut));
  const totalAmount = parseFloat(searchResult.cheapest_rate_total_amount ?? '0');
  const currency    = searchResult.cheapest_rate_currency ?? 'USD';
  const perNight    = totalAmount / nights;

  const name       = (acc.name ?? 'Hotel') as string;
  const stars      = acc.rating as number | null | undefined;
  const city       = acc.location?.address?.city_name ?? '';
  const country    = acc.location?.address?.country_code ?? '';
  const location   = [city, country].filter(Boolean).join(', ');
  const firstPhoto = (acc.photos?.[0]?.url ?? null) as string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const amenities  = ((acc.amenities ?? []) as any[]).slice(0, 4);

  const collection = searchResult.collection as { collection_name: string } | undefined;
  const ptsResult  = usePointsCalc(totalAmount, 'hotel', undefined, undefined, name);
  const bonus      = useLiveTransferBonus(ptsResult, [checkIn, checkOut]);

  const ink    = isDark ? 'text-gph-dark-ink'   : 'text-gray-900';
  const muted  = isDark ? 'text-gph-dark-muted' : 'text-gray-500';
  const line   = isDark ? 'border-gph-dark-line' : 'border-gray-200';
  const chipBg = isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-gray-100 text-gray-600';

  const fmt = (n: number) =>
    n.toLocaleString('en-US', { style: 'currency', currency, maximumFractionDigits: 0 });

  return (
    <div
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      className={`shrink-0 rounded-xl border overflow-hidden transition-colors ${
        active ? 'border-lime-500 ring-1 ring-lime-500' : line
      }`}
    >
      {/* Compact collection / transfer-bonus badges — one line, truncated */}
      {(collection || bonus) && (
        <div className={`flex items-center gap-1 px-2.5 pt-2`}>
          {collection && (
            <span className="inline-flex items-center gap-1 max-w-full truncate text-[10px] font-bold px-1.5 py-0.5 rounded bg-cv-navy-900 text-white">
              <span aria-hidden>★</span>
              <span className="truncate">{collection.collection_name}</span>
            </span>
          )}
          {bonus && (
            <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-cv-amber-400 text-cv-amber-900">
              ↗ {bonus.bonus_pct != null ? `${bonus.bonus_pct}% bonus` : 'Transfer deal'}
            </span>
          )}
        </div>
      )}

      <div className="flex gap-2.5 p-2.5">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`View details for ${name}`}
          className="shrink-0 w-20 h-20 rounded-lg overflow-hidden"
        >
          {firstPhoto ? (
            // draggable={false}: without it the browser shows a full-size drag ghost
            // of the photo when the card/thumbnail is dragged.
            // eslint-disable-next-line @next/next/no-img-element -- remote/dynamic photo URL
            <img src={firstPhoto} alt={name} loading="lazy" decoding="async" draggable={false} className="w-full h-full object-cover" />
          ) : (
            <span className={`w-full h-full flex items-center justify-center text-2xl ${chipBg}`}>🏨</span>
          )}
        </button>

        <div className="flex-1 min-w-0">
          {stars != null && (
            <div className="flex gap-0.5 mb-0.5" role="img" aria-label={`${stars} star hotel`}>
              {Array.from({ length: 5 }).map((_, i) => (
                <span key={i} aria-hidden className={`text-[10px] ${i < stars ? 'text-cv-amber-400' : isDark ? 'text-gph-dark-line' : 'text-gray-200'}`}>★</span>
              ))}
            </div>
          )}
          <button type="button" onClick={onOpen} className="block text-left w-full">
            <h3 className={`text-[13px] font-semibold leading-snug line-clamp-2 hover:underline underline-offset-2 ${ink}`}>
              {name}
            </h3>
          </button>
          {location && <p className={`text-[11px] truncate mt-0.5 ${muted}`}>{location}</p>}
          <p className={`mt-1 ${ink}`}>
            <span className="text-[15px] font-extrabold tracking-tight">{fmt(perNight)}</span>
            <span className={`text-[11px] ${muted}`}> /night</span>
          </p>
        </div>
      </div>

      {amenities.length > 0 && (
        <div className="flex flex-wrap gap-1 px-2.5 pb-2">
          {amenities.map((a, i) => (
            <span key={i} className={`text-[9px] font-medium px-1.5 py-0.5 rounded ${chipBg}`}>
              {a.description ?? a.type}
            </span>
          ))}
        </div>
      )}

      <div className={`flex items-center justify-between px-2.5 py-2 border-t ${line}`}>
        <button
          type="button"
          onClick={onOpen}
          className={`text-xs font-semibold transition-colors ${isDark ? 'text-cv-lime-400 hover:text-cv-lime-500' : 'text-cv-lime-700 hover:underline'}`}
        >
          Compare points →
        </button>
        <button
          type="button"
          disabled={saved}
          onClick={onAdd}
          className={`text-xs font-bold px-3 min-h-11 rounded-lg transition-colors ${
            saved
              ? 'bg-transparent text-gph-dark-muted cursor-default'
              : isDark ? 'bg-cv-lime-500 text-cv-navy-900 hover:bg-cv-lime-400' : 'bg-cv-navy-900 text-white hover:bg-cv-navy-800'
          }`}
        >
          {saved ? 'Added ✓' : 'Add to trip'}
        </button>
      </div>
    </div>
  );
}
