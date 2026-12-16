'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { trpc } from '@/lib/trpc-client';
import { formatDuration, type TravelMode } from '@/lib/travelTime';

const MODES: { value: TravelMode; label: string; icon: string }[] = [
  { value: 'driving', label: 'Drive', icon: '🚗' },
  { value: 'walking', label: 'Walk', icon: '🚶' },
  { value: 'transit', label: 'Transit', icon: '🚆' },
];

/**
 * Connector between two itinerary stops: the travel time to get from one to the
 * next, with a dropdown to switch walking / driving / public transit (default driving).
 */
export function TravelPill({
  from, to, isDark,
}: {
  from: { lng: number; lat: number };
  to: { lng: number; lat: number };
  isDark: boolean;
}) {
  const [mode, setMode] = useState<TravelMode>('driving');
  const q = useQuery({
    queryKey: ['trip.travelTime', mode, from.lng, from.lat, to.lng, to.lat],
    queryFn: () => trpc.places.travelTime.query({ from: [from.lng, from.lat], to: [to.lng, to.lat], mode }),
    staleTime: 60 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: 1,
  });

  const modeLabel = MODES.find((m) => m.value === mode)!.label.toLowerCase();
  const status = q.isPending ? '…'
    : q.isError ? 'Unavailable'
    : q.data == null ? `No ${modeLabel} route`
    : formatDuration(q.data.duration);

  // Visual pill is ~24px; the transparent select is stretched over it with a 44px
  // hit area (negative inset) so the tap target stays >= 44px without the footprint.
  return (
    <div className="relative flex items-center justify-center h-8" data-testid="travel-pill">
      <span aria-hidden className={`absolute inset-y-0 left-1/2 w-px ${isDark ? 'bg-gph-dark-line' : 'bg-gray-200'}`} />
      <label className={`relative z-10 inline-flex items-center gap-1 h-6 px-2 rounded-full border text-[11px] leading-none font-mono font-semibold cursor-pointer ${
        isDark ? 'border-gph-dark-line text-gph-dark-ink bg-gph-dark-card' : 'border-gray-200 text-gray-800 bg-white'
      }`}>
        <span aria-hidden>{MODES.find((m) => m.value === mode)!.icon}</span>
        <span data-testid="travel-time" aria-live="polite">{status}</span>
        <select
          aria-label="Travel mode to next stop"
          value={mode}
          onChange={(e) => setMode(e.target.value as TravelMode)}
          className="absolute -inset-y-2.5 -inset-x-1 w-[calc(100%+0.5rem)] h-11 opacity-0 cursor-pointer"
        >
          {MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
      </label>
    </div>
  );
}
