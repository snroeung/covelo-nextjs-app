'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useBookmarks } from '@/hooks/useBookmarks';
import { clearBookmarksForTrip, type Bookmark, type BookmarkType } from '@/lib/bookmarks';
import { addSaved, mergeBookmarksIntoTrip, removeSaved, savedToBookmarks, updateSaved } from '@/lib/tripSaved';
import type { Trip } from '@/lib/trips';

type TripPatch = (id: string, change: (trip: Trip) => Partial<Omit<Trip, 'id' | 'user_id' | 'created_at'>>) => void;
type SavedPatch = Partial<Pick<Bookmark, 'booking' | 'spend' | 'data' | 'booked'>>;

/**
 * A trip's saved flights and stays. They live on the trip (Supabase trips.saved_flights /
 * saved_stays when signed in, the browser's trip copy when signed out). When the database
 * doesn't have those columns yet, they stay in browser storage as before.
 * Anything still in browser storage for this trip moves onto the trip once.
 */
export function useTripSaved(tripId: string, trip: Trip | undefined, onTrip: boolean, patchTrip: TripPatch) {
  const legacy = useBookmarks(tripId);
  const useTrip = onTrip && !!trip;

  useEffect(() => {
    if (!useTrip || legacy.bookmarks.length === 0) return;
    const moving = legacy.bookmarks;
    patchTrip(tripId, (t) => mergeBookmarksIntoTrip(t, moving));
    clearBookmarksForTrip(tripId);
  }, [useTrip, tripId, legacy.bookmarks, patchTrip]);

  const fromTrip = useMemo(() => (trip ? savedToBookmarks(trip) : { flights: [], hotels: [] }), [trip]);

  const add = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (input: { type: BookmarkType; title: string; data: any; item_id?: string }) => {
      if (useTrip) patchTrip(tripId, (t) => addSaved(t, input));
      else legacy.add(input);
    },
    [useTrip, tripId, patchTrip, legacy],
  );
  const remove = useCallback(
    (id: string) => { if (useTrip) patchTrip(tripId, (t) => removeSaved(t, id)); else legacy.remove(id); },
    [useTrip, tripId, patchTrip, legacy],
  );
  const update = useCallback(
    (id: string, patch: SavedPatch) => { if (useTrip) patchTrip(tripId, (t) => updateSaved(t, id, patch)); else legacy.update(id, patch); },
    [useTrip, tripId, patchTrip, legacy],
  );

  return {
    flights: useTrip ? fromTrip.flights : legacy.flights,
    hotels: useTrip ? fromTrip.hotels : legacy.hotels,
    add, remove, update,
  };
}
