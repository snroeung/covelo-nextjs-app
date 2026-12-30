// Saved flights and stays kept on the trip itself (trips.saved_flights / trips.saved_stays).
// Pure helpers: each takes the trip as it is now and returns the fields to change.

import type { Bookmark, BookmarkType, SavedItem } from '@/lib/bookmarks';
import type { Trip } from '@/lib/trips';

type SavedFields = Pick<Trip, 'saved_flights' | 'saved_stays'>;
const column = (type: BookmarkType) => (type === 'flight' ? 'saved_flights' : 'saved_stays');

/** The page works in Bookmarks; this adds back the trip and type the columns imply. */
export function savedToBookmarks(trip: Trip): { flights: Bookmark[]; hotels: Bookmark[] } {
  return {
    flights: (trip.saved_flights ?? []).map((i) => ({ ...i, trip_id: trip.id, type: 'flight' })),
    hotels: (trip.saved_stays ?? []).map((i) => ({ ...i, trip_id: trip.id, type: 'hotel' })),
  };
}

function toSaved(b: Bookmark): SavedItem {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { trip_id, type, ...item } = b;
  return item;
}

/** Saves an item, replacing any earlier copy of the same item (one slot per item, as before). */
export function addSaved(
  trip: Trip,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  input: { type: BookmarkType; title: string; data: any; item_id?: string },
  now = new Date(),
  id = crypto.randomUUID(),
): SavedFields {
  const key = column(input.type);
  const item: SavedItem = { id, item_id: input.item_id ?? '', title: input.title, data: input.data, saved_at: now.toISOString() };
  const kept = (trip[key] ?? []).filter((i) => !(item.item_id && i.item_id === item.item_id));
  return { [key]: [...kept, item] };
}

export function removeSaved(trip: Trip, id: string): SavedFields {
  return {
    saved_flights: (trip.saved_flights ?? []).filter((i) => i.id !== id),
    saved_stays: (trip.saved_stays ?? []).filter((i) => i.id !== id),
  };
}

export function updateSaved(
  trip: Trip,
  id: string,
  patch: Partial<Pick<SavedItem, 'booking' | 'spend' | 'data' | 'booked'>>,
): SavedFields {
  // Keep check_out ≥ check_in, as browser storage did.
  const b = patch.booking;
  const safe = b && b.check_out < b.check_in ? { ...patch, booking: { ...b, check_out: b.check_in } } : patch;
  const apply = (list: SavedItem[] | undefined) => (list ?? []).map((i) => (i.id === id ? { ...i, ...safe } : i));
  return { saved_flights: apply(trip.saved_flights), saved_stays: apply(trip.saved_stays) };
}

/**
 * Moves browser-stored bookmarks onto the trip. An item already on the trip (same item_id,
 * or same id) stays as it is; the browser copy is dropped.
 */
export function mergeBookmarksIntoTrip(trip: Trip, bookmarks: Bookmark[]): SavedFields {
  const merge = (list: SavedItem[] | undefined, type: BookmarkType) => {
    const out = [...(list ?? [])];
    for (const b of bookmarks) {
      if (b.trip_id !== trip.id || b.type !== type) continue;
      if (out.some((i) => i.id === b.id || (!!b.item_id && i.item_id === b.item_id))) continue;
      out.push(toSaved(b));
    }
    return out;
  };
  return { saved_flights: merge(trip.saved_flights, 'flight'), saved_stays: merge(trip.saved_stays, 'hotel') };
}
