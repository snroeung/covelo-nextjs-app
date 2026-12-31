'use client';

import type { ReactNode } from 'react';

import { useTheme } from '@/contexts/ThemeContext';
import { CollectionBanner } from '@/components/offers/CollectionBanner';
import { TransferBonusBanner } from '@/components/offers/TransferBonusBanner';
import { usePointsCalc } from '@/hooks/usePointsCalc';
import { useLiveTransferBonus } from '@/lib/points/transferBonus';

function nightsBetween(checkIn: string, checkOut: string): number {
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((new Date(checkOut).getTime() - new Date(checkIn).getTime()) / msPerDay);
}

export interface HotelPaid {
  /** "$657" or "60,000 points"; null when nothing was entered yet. */
  amount: string | null;
  /** "$219 a night · 3 nights" */
  detail?: string;
  /** Edit or Add price, beside the figure. */
  action?: ReactNode;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function HotelCard({ searchResult, onOpenDetail, paid }: { searchResult: any; defaultCollapsed?: boolean; onOpenDetail?: (sr: any) => void; paid?: HotelPaid }) {
  const { isDark } = useTheme();

  const acc         = searchResult.accommodation;
  const checkIn     = searchResult.check_in_date as string;
  const checkOut    = searchResult.check_out_date as string;
  const nights      = nightsBetween(checkIn, checkOut);
  const totalAmount = parseFloat(searchResult.cheapest_rate_total_amount ?? '0');
  const currency    = searchResult.cheapest_rate_currency ?? 'USD';
  const perNight    = nights > 0 ? totalAmount / nights : totalAmount;

  const name        = acc.name ?? 'Hotel';
  const stars       = acc.rating as number | null;
  const lineOne     = acc.location?.address?.line_one ?? '';
  const city        = acc.location?.address?.city_name ?? '';
  const country     = acc.location?.address?.country_code ?? '';
  const streetPart  = lineOne && !acc.name?.toLowerCase().includes(lineOne.toLowerCase()) ? lineOne : '';
  const location    = [streetPart, city, country].filter(Boolean).join(', ');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const amenities   = (acc.amenities ?? []).slice(0, 6) as any[];
  const firstPhoto  = (acc.photos?.[0]?.url ?? null) as string | null;

  const nightLabel = `${nights} night${nights !== 1 ? 's' : ''}`;

  const cardBg      = isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200';
  const textPrimary = isDark ? 'text-gph-dark-ink'   : 'text-gray-900';
  const textMuted   = isDark ? 'text-gph-dark-muted' : 'text-gray-500';
  const pillBg      = isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-gray-100 text-gray-600';
  const dividerCls  = isDark ? 'border-gph-dark-line' : 'border-gray-200';

  const collection = searchResult.collection as { collection_name: string; issuer: string; perk_summary: string; source_url: string | null; limited_time_offer?: boolean } | undefined;

  const ptsResult = usePointsCalc(totalAmount, 'hotel', undefined, undefined, name);
  const tripDates = [checkIn, checkOut];
  const bonus = useLiveTransferBonus(ptsResult, tripDates);
  const hasTopBanner = !!collection || !!bonus;
  const scopeNote = `applies to all ${nightLabel}`;

  const fmtMoney = (n: number) =>
    n.toLocaleString('en-US', { style: 'currency', currency, maximumFractionDigits: 0 });

  return (
    <article data-testid="hotel-card" className={`rounded-xl border ${cardBg}`}>
      {collection && (
        <CollectionBanner
          collectionName={collection.collection_name}
          issuer={collection.issuer}
          perkSummary={collection.perk_summary}
          sourceUrl={collection.source_url}
          limitedTimeOffer={collection.limited_time_offer}
        />
      )}
      {/* 1. Transfer-bonus notice */}
      <TransferBonusBanner result={ptsResult} tripDates={tripDates} rounded={!collection} scopeNote={scopeNote} />

      {/* 2. Property block — last section, so it owns the card's bottom corners.
             The redemption comparison lives in the detail modal's room cards:
             pricing is per room, so a card-level winner would be guesswork. */}
      <div className={`flex flex-row md:h-44 overflow-hidden rounded-b-xl ${hasTopBanner ? '' : 'rounded-t-xl'}`}>
        <div
          className={`relative w-[104px] min-h-32 md:min-h-0 md:w-44 md:h-full shrink-0 ${onOpenDetail ? 'cursor-pointer' : ''}`}
          onClick={() => onOpenDetail?.(searchResult)}
          role={onOpenDetail ? 'button' : undefined}
          tabIndex={onOpenDetail ? 0 : undefined}
          onKeyDown={onOpenDetail ? (e) => { if (e.key === 'Enter' || e.key === ' ') onOpenDetail(searchResult); } : undefined}
          aria-label={onOpenDetail ? `View details for ${name}` : undefined}
        >
          {firstPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote/dynamic photo URL, no remotePatterns configured yet
            <img
              src={firstPhoto}
              alt={name}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className={`w-full h-full flex items-center justify-center text-4xl ${isDark ? 'bg-gph-dark-linesoft' : 'bg-gray-100'}`}>
              🏨
            </div>
          )}
        </div>

        {/* Info — phones: a 104px thumbnail beside a compact column, price on the bottom row */}
        <div className={`flex flex-col flex-1 min-w-0 overflow-hidden border-l md:border-l-0 ${dividerCls}`}>
          <div className="flex-1 p-3 md:p-5 overflow-hidden flex flex-col md:block">
            {/* Cash price — the room-level redemption comparison prices against it. A stay
                shortlisted from the map has no price, so it shows none. */}
            {/* What the traveller paid, on a booked stay: right side on web, bottom row on phones. */}
            {paid && (
            <div data-testid="hotel-paid" className={`order-last mt-auto pt-2 border-t flex items-center gap-2 md:order-none md:mt-0 md:pt-0 md:border-t-0 md:flex-col md:items-end md:float-right md:ml-4 md:text-right ${dividerCls}`}>
              <div className="flex flex-col md:items-end">
                <p className={`text-[9px] md:text-[10px] font-bold font-mono tracking-widest uppercase md:mb-1 ${textMuted}`}>You paid</p>
                {paid.amount ? (
                  <>
                    <p className={`text-[17px] md:text-xl font-extrabold tracking-tight leading-none ${textPrimary}`}>{paid.amount}</p>
                    {paid.detail && <p className={`text-[11px] md:text-xs mt-0.5 ${textMuted}`}>{paid.detail}</p>}
                  </>
                ) : (
                  <p className={`text-sm font-semibold ${textMuted}`}>No price added</p>
                )}
              </div>
              {paid.action && <div className="ml-auto md:ml-0">{paid.action}</div>}
            </div>
            )}
            {!paid && totalAmount > 0 && (
            <div className={`order-last mt-auto pt-2 border-t flex items-baseline gap-2 md:order-none md:mt-0 md:pt-0 md:border-t-0 md:block md:float-right md:ml-4 md:text-right ${dividerCls}`}>
              <p className={`text-[9px] md:text-[10px] font-bold font-mono tracking-widest uppercase md:mb-1 ${textMuted}`}>
                From
              </p>
              <p className={`text-[17px] md:text-2xl font-extrabold tracking-tight leading-none ${textPrimary}`}>
                {fmtMoney(totalAmount)}
              </p>
              <p className={`ml-auto md:ml-0 text-[11px] md:text-xs md:mt-0.5 whitespace-nowrap ${textMuted}`}>{fmtMoney(perNight)}/night</p>
            </div>
            )}

            {/* Hotel class stars */}
            <div className="flex items-center gap-2 mb-1 md:mb-1.5 order-2 md:order-none">
              {stars !== null && stars !== undefined && (
                <div className="flex gap-0.5" role="img" aria-label={`${stars} star hotel`}>
                  {Array.from({ length: 5 }).map((_, i) => (
                    <span key={i} aria-hidden="true" className={`text-xs ${i < stars ? 'text-cv-amber-400' : isDark ? 'text-gph-dark-line' : 'text-gray-200'}`}>★</span>
                  ))}
                </div>
              )}
            </div>

            {/* Hotel name */}
            <h3
              className={`order-1 md:order-none text-sm md:text-xl font-bold md:font-extrabold leading-tight tracking-tight mb-1 line-clamp-2 md:block md:line-clamp-none md:truncate ${textPrimary} ${onOpenDetail ? 'cursor-pointer hover:underline underline-offset-2' : ''}`}
              onClick={() => onOpenDetail?.(searchResult)}
            >
              {name}
            </h3>

            {location && (
              <p className={`order-3 md:order-none text-xs md:text-sm md:mb-2.5 truncate ${textMuted}`}>
                {location}
              </p>
            )}

            {/* Amenity pills */}
            {amenities.length > 0 && (
              <div className="hidden md:flex flex-wrap gap-1.5 mt-3">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {amenities.map((a: any, i: number) => (
                  <span key={i} className={`text-[10px] font-bold font-mono tracking-wide px-2.5 py-1 rounded ${pillBg}`}>
                    {a.description ?? a.type}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

    </article>
  );
}
