// Saved flight/hotel bookmarks per trip.
// Stored separately from the core Trip schema so the data model stays clean
// until the backend itinerary API is wired up.

export type BookmarkType = 'flight' | 'hotel';

export interface Bookmark {
  id: string;
  trip_id: string;
  type: BookmarkType;
  item_id: string;     // unique ID from the API (offer.id / accommodation.id) — used for dedup
  title: string;       // human-readable label shown on the trip page
  saved_at: string;    // ISO timestamp
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any;           // raw offer / searchResult for future use
  booking?: HotelBooking; // set when the user marks a hotel booked
}

/** The nights a booked hotel covers — "YYYY-MM-DD", check_out ≥ check_in. */
export interface HotelBooking {
  check_in: string;
  check_out: string;
  room_type?: string; // user-entered, e.g. "Deluxe King, non-refundable"
}

export type StayPhase = 'check-in' | 'staying' | 'check-out';

/**
 * Where a day falls in a hotel stay, or null if the stay doesn't touch it.
 * The check-in day reads "Check-in", the check-out day "Check-out", and every
 * day in between "Staying". A same-day stay is just a check-in.
 */
export function stayPhaseForDay(date: string, booking: HotelBooking): StayPhase | null {
  if (date < booking.check_in || date > booking.check_out) return null;
  if (date === booking.check_in) return 'check-in';
  if (date === booking.check_out) return 'check-out';
  return 'staying';
}

const KEY = 'covelo_bookmarks';

function load(): Bookmark[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Bookmark[];
  } catch {
    return [];
  }
}

function persist(items: Bookmark[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  // Notify same-tab listeners (storage event only fires in other tabs)
  window.dispatchEvent(new Event('covelo:bookmarks'));
}

export function addBookmark(input: Omit<Bookmark, 'id' | 'saved_at'>): Bookmark {
  const bookmark: Bookmark = {
    ...input,
    id: crypto.randomUUID(),
    saved_at: new Date().toISOString(),
  };
  // Deduplicate by trip + item_id (each unique offer/accommodation gets one slot per trip)
  const existing = load().filter(
    (b) => !(b.trip_id === input.trip_id && b.item_id === input.item_id),
  );
  persist([...existing, bookmark]);
  return bookmark;
}

export function removeBookmark(id: string): void {
  persist(load().filter((b) => b.id !== id));
}

export function updateBookmark(id: string, patch: Partial<Pick<Bookmark, 'booking'>>): void {
  const booking = patch.booking;
  // Keep the check_out ≥ check_in invariant: an inverted range would hide the stay from every day.
  const safe = booking && booking.check_out < booking.check_in
    ? { ...patch, booking: { ...booking, check_out: booking.check_in } }
    : patch;
  persist(load().map((b) => (b.id === id ? { ...b, ...safe } : b)));
}

/** A hotel found on the trip map (Google Places `lodging`), with no price source behind it. */
export interface PlaceHotel {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  photoUrl: string | null;
}

/** Bookmark item id for a map hotel — prefixed so it never collides with an old search result id. */
export function placeHotelItemId(placeId: string): string {
  return `place:${placeId}`;
}

/**
 * Shortlisted-stay data for a hotel picked from the map. Shaped like the search result that
 * HotelCard renders (accommodation name, address, photo, coordinates) with no rate, and marked
 * `source: 'places'` so the trip page knows there are no rooms or points to compare.
 */
export function hotelBookmarkFromPlace(place: PlaceHotel, checkIn: string, checkOut: string) {
  return {
    source: 'places' as const,
    id: placeHotelItemId(place.id),
    check_in_date: checkIn,
    check_out_date: checkOut,
    accommodation: {
      id: placeHotelItemId(place.id),
      name: place.name,
      rating: null,
      amenities: [],
      photos: place.photoUrl ? [{ url: place.photoUrl }] : [],
      location: {
        address: { line_one: place.address },
        geographic_coordinates: { latitude: place.lat, longitude: place.lng },
      },
    },
  };
}

/** True for a stay shortlisted from the map, which has no rooms or points comparison. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isPlaceHotel(data: any): boolean {
  return data?.source === 'places';
}

export function getBookmarksForTrip(trip_id: string): Bookmark[] {
  return load().filter((b) => b.trip_id === trip_id);
}

// Returns the bookmark id if this item is already saved to the given trip, else null.
// Falls back to title matching for legacy bookmarks that pre-date the item_id field.
export function findBookmark(trip_id: string, item_id: string, titleFallback?: string): string | null {
  return load().find((b) =>
    b.trip_id === trip_id &&
    (b.item_id === item_id || (!b.item_id && !!titleFallback && b.title === titleFallback))
  )?.id ?? null;
}
