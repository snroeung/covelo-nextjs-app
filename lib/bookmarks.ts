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
  spend?: StaySpend;      // what the traveller says a stay cost them
  booked?: boolean;       // a flight the traveller marked booked (stays use `booking`)
}

/**
 * A saved flight or stay as it's stored on the trip itself (trips.saved_flights /
 * trips.saved_stays in Supabase): a Bookmark without trip_id and type, which the
 * trip and the column already say.
 */
export type SavedItem = Omit<Bookmark, 'trip_id' | 'type'>;

/** What a traveller spent on a stay, as they entered it. */
export interface StaySpend {
  nights: number;
  paidWith: 'cash' | 'points';
  /** Whether `amount` is per night or the whole stay. */
  basis: 'per_night' | 'total';
  /** USD for cash, points for points. */
  amount: number;
  /** Loyalty program, for points. */
  program?: string;
}

function fmtAmount(n: number, paidWith: StaySpend['paidWith']): string {
  if (paidWith === 'cash') {
    return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 === 0 ? 0 : 2 });
  }
  return `${Math.round(n).toLocaleString('en-US')} points`;
}

/** "3 nights · $219 a night · $657 total", worked out from whichever figure was entered. */
export function staySpendSummary(spend: StaySpend): string {
  const nights = Math.max(1, Math.round(spend.nights));
  const perNight = spend.basis === 'per_night' ? spend.amount : spend.amount / nights;
  const total = spend.basis === 'total' ? spend.amount : spend.amount * nights;
  const parts = [
    `${nights} night${nights === 1 ? '' : 's'}`,
    `${fmtAmount(perNight, spend.paidWith)} a night`,
    `${fmtAmount(total, spend.paidWith)} total`,
  ];
  if (spend.paidWith === 'points' && spend.program?.trim()) parts.push(spend.program.trim());
  return parts.join(' · ');
}

/** The card's "You paid" figure and the line under it, e.g. "$657" and "$219 a night · 3 nights". */
export function staySpendParts(spend: StaySpend): { amount: string; detail: string } {
  const nights = Math.max(1, Math.round(spend.nights));
  const perNight = spend.basis === 'per_night' ? spend.amount : spend.amount / nights;
  const total = spend.basis === 'total' ? spend.amount : spend.amount * nights;
  const detail = [
    `${spend.paidWith === 'cash' ? fmtAmount(perNight, 'cash') : Math.round(perNight).toLocaleString('en-US')} a night`,
    `${nights} night${nights === 1 ? '' : 's'}`,
    ...(spend.paidWith === 'points' && spend.program?.trim() ? [spend.program.trim()] : []),
  ];
  return { amount: fmtAmount(total, spend.paidWith), detail: detail.join(' · ') };
}

/** First problem with a stay's spend, worded for the form, or null. */
export function staySpendError(spend: Partial<StaySpend>): string | null {
  if (!spend.nights || !Number.isInteger(spend.nights) || spend.nights < 1) return 'Enter how many nights you stayed.';
  if (spend.amount === undefined || !Number.isFinite(spend.amount) || spend.amount <= 0) return 'Enter what you spent as a number.';
  return null;
}

/** Each problem keyed by field, so the form can mark it in place. Empty when the spend can be saved. */
export function staySpendFieldErrors(spend: Partial<StaySpend>): Partial<Record<'nights' | 'amount', string>> {
  const errors: Partial<Record<'nights' | 'amount', string>> = {};
  if (!spend.nights || !Number.isInteger(spend.nights) || spend.nights < 1) errors.nights = 'Enter a whole number of nights';
  if (spend.amount === undefined || !Number.isFinite(spend.amount) || spend.amount <= 0) errors.amount = 'Enter what you spent';
  return errors;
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

export function updateBookmark(id: string, patch: Partial<Pick<Bookmark, 'booking' | 'spend' | 'data' | 'booked'>>): void {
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

/** Puts bookmarks back in browser storage (by id), e.g. when a database can't hold them yet. */
export function restoreBookmarks(items: Bookmark[]): void {
  if (!items.length) return;
  const ids = new Set(items.map((b) => b.id));
  persist([...load().filter((b) => !ids.has(b.id)), ...items]);
}

/** Drops a trip's browser-stored bookmarks, once they've moved onto the trip itself. */
export function clearBookmarksForTrip(trip_id: string): void {
  const all = load();
  if (!all.some((b) => b.trip_id === trip_id)) return;
  persist(all.filter((b) => b.trip_id !== trip_id));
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
