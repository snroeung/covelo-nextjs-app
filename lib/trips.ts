import { restoreBookmarks, type SavedItem } from '@/lib/bookmarks';

// ─── Data model ────────────────────────────────────────────────────────────────
// Matches the canonical schema:
//   Trip       { id, title, destination, start_date, end_date, user_id }
//   Day        { trip_id, date, order }
//   ItineraryItem { day_id, type, order, time_start, time_end, title, notes,
//                   booking_ref?, source_data? }

export type ItineraryItemType =
  | 'flight'
  | 'hotel'
  | 'activity'
  | 'restaurant'
  | 'transport'
  | 'note';

export interface ItineraryItem {
  id: string;
  day_id: string;
  type: ItineraryItemType;
  order: number;
  time_start?: string; // "HH:MM"
  time_end?: string;   // "HH:MM"
  title: string;
  notes?: string;
  booking_ref?: string;
  source_data?: Record<string, unknown>;
}

export interface Day {
  id: string;
  trip_id: string;
  date: string; // "YYYY-MM-DD"
  order: number;
}

export interface TripTravelers {
  adults: number;
  children: number;
  pets: number;
}

export interface TripPin {
  id: string;
  label: string;
  lng: number;
  lat: number;
  radius?: number; // search-area radius in metres; see DEFAULT_PIN_RADIUS in lib/geo.ts
}

export interface Activity {
  id: string;
  name: string;
  address: string;
  added_at: string; // ISO timestamp
  lat?: number;                         // origin coordinates (from the pin it was added from)
  lng?: number;                         // — required for plotting the activity on the day route
  pin_id?: string;                      // the saved pin this activity came from, if any
  photo_url?: string;
  time?: string;                        // "HH:MM" — scheduled time in itinerary
  duration?: string;                    // e.g. "1h", "30m", "2h 30m"
  price?: number;                       // cost in USD (default 0)
  price_type?: 'per_person' | 'total'; // how the price is applied
  notes?: string;
}

export interface Trip {
  id: string;
  title: string;
  destination: string;          // human-readable place name
  destination_place_id?: string; // Google Places ID for future use
  destination_lat?: number;
  destination_lng?: number;
  start_date: string;  // "YYYY-MM-DD"
  end_date: string;    // "YYYY-MM-DD"
  travelers: TripTravelers;
  activities: Activity[];
  pins: TripPin[];
  itinerary_days?: Record<string, Activity[]>; // "YYYY-MM-DD" → activities assigned to that day
  /** Flights saved to the trip (trips.saved_flights). */
  saved_flights?: SavedItem[];
  /** Stays saved to the trip (trips.saved_stays). */
  saved_stays?: SavedItem[];
  user_id: string;
  created_at: string;  // ISO timestamp
}

// ─── Archive status ───────────────────────────────────────────────────────────

/**
 * A trip is archived once its end date has passed. The trip stays active
 * through the whole of its end date (boundary is inclusive): only when today
 * (at local midnight) is strictly after end_date is it archived.
 */
export function isTripArchived(trip: Pick<Trip, 'end_date'>, now: Date = new Date()): boolean {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const end = new Date(trip.end_date + 'T00:00:00');
  return end < today;
}

// ─── Scheduling ───────────────────────────────────────────────────────────────

/** True when `date` already holds an activity with this name (case-insensitive). */
export function isOnDay(trip: Pick<Trip, 'itinerary_days'>, date: string, name: string): boolean {
  const key = name.toLowerCase();
  return ((trip.itinerary_days ?? {})[date] ?? []).some((a) => a.name.toLowerCase() === key);
}

/**
 * Move an activity from the unscheduled pool onto a day as one change, so the
 * add and the pool removal are saved together. Returns the trip unchanged when
 * the activity isn't in the pool or the day already has one with that name
 * (the pool copy is kept, nothing is duplicated).
 */
export function scheduleFromPool(trip: Trip, date: string, activityId: string): Trip {
  const activity = (trip.activities ?? []).find((a) => a.id === activityId);
  if (!activity || isOnDay(trip, date, activity.name)) return trip;
  const days = trip.itinerary_days ?? {};
  return {
    ...trip,
    activities: (trip.activities ?? []).filter((a) => a.id !== activityId),
    itinerary_days: { ...days, [date]: [...(days[date] ?? []), activity] },
  };
}

// ─── localStorage helpers (used when the user is not signed in) ───────────────

const STORAGE_KEY    = 'covelo_trips';
const LOCAL_USER_KEY = 'covelo_user_id';

export function getLocalUserId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem(LOCAL_USER_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(LOCAL_USER_KEY, id);
  }
  return id;
}

export function loadTrips(): Trip[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Trip[]) : [];
  } catch {
    return [];
  }
}

export function saveTrips(trips: Trip[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
}

export function createTrip(input: Omit<Trip, 'id' | 'user_id' | 'created_at' | 'activities' | 'pins'>): Trip {
  const trip: Trip = {
    ...input,
    activities: [],
    pins: [],
    id: crypto.randomUUID(),
    user_id: getLocalUserId(),
    created_at: new Date().toISOString(),
  };
  const trips = loadTrips();
  saveTrips([...trips, trip]);
  return trip;
}

export function deleteTrip(id: string): void {
  saveTrips(loadTrips().filter((t) => t.id !== id));
}

export function updateTrip(id: string, updates: Partial<Omit<Trip, 'id' | 'user_id' | 'created_at'>>): Trip | null {
  const trips = loadTrips();
  const idx = trips.findIndex((t) => t.id === id);
  if (idx === -1) return null;
  const updated = { ...trips[idx], ...updates };
  trips[idx] = updated;
  saveTrips(trips);
  return updated;
}

// ─── Supabase helpers (used when the user is signed in) ───────────────────────

type DbClient = Awaited<ReturnType<typeof import('@/lib/supabase/client').createClient>>;

export async function loadTripsFromDb(db: DbClient, userId: string): Promise<Trip[]> {
  const { data } = await db
    .from('trips')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  return (data ?? []).map(normalizeDbTrip);
}

// saved_flights / saved_stays arrive with migration 039. Until a database has them, trips
// still save: the write drops those two fields and retries, and the page keeps saved
// flights and stays in the browser instead.
const SAVED_COLUMNS = ['saved_flights', 'saved_stays'] as const;
let savedColumnsMissing = false;

/** Test hook: forget what the last write learned about the saved columns. */
export function resetSavedColumnsState(): void { savedColumnsMissing = false; }

function withoutSavedColumns<T extends Record<string, unknown>>(row: T): T {
  const copy = { ...row };
  for (const c of SAVED_COLUMNS) delete copy[c];
  return copy;
}

/** PostgREST's "column not in the schema cache" (PGRST204) or Postgres's undefined column (42703). */
function isMissingSavedColumn(error: { code?: string; message?: string } | null): boolean {
  return !!error && (error.code === 'PGRST204' || error.code === '42703') && /saved_(flights|stays)/.test(error.message ?? '');
}

async function upsertTripRows(db: DbClient, rows: Record<string, unknown>[]) {
  const send = savedColumnsMissing ? rows.map(withoutSavedColumns) : rows;
  let { error } = await db.from('trips').upsert(send, { onConflict: 'id' });
  if (error && !savedColumnsMissing && isMissingSavedColumn(error)) {
    savedColumnsMissing = true;
    ({ error } = await db.from('trips').upsert(rows.map(withoutSavedColumns), { onConflict: 'id' }));
  }
  return error;
}

/** Whether this database has trips.saved_flights and trips.saved_stays yet. */
export async function tripsHaveSavedColumns(db: DbClient): Promise<boolean> {
  const { error } = await db.from('trips').select('id, saved_flights, saved_stays').limit(1);
  savedColumnsMissing = !!error;
  return !error;
}

export async function upsertTripToDb(db: DbClient, trip: Trip): Promise<void> {
  await upsertTripRows(db, [{ ...trip, updated_at: new Date().toISOString() }]);
}

export async function deleteTripFromDb(db: DbClient, id: string): Promise<void> {
  await db.from('trips').delete().eq('id', id);
}

// Migrates any trips from localStorage to Supabase under the authenticated user_id.
// Returns the number of trips migrated. Safe to call multiple times (upsert).
export async function migrateLocalTripsToDb(db: DbClient, authUserId: string): Promise<number> {
  const local = loadTrips();
  if (!local.length) return 0;
  const toMigrate = local.map((t) => ({ ...t, user_id: authUserId, updated_at: new Date().toISOString() }));
  const error = await upsertTripRows(db, toMigrate);
  if (!error && savedColumnsMissing) {
    // The database can't hold saved flights and stays yet: keep them in the browser.
    restoreBookmarks(local.flatMap((t) => [
      ...(t.saved_flights ?? []).map((i) => ({ ...i, trip_id: t.id, type: 'flight' as const })),
      ...(t.saved_stays ?? []).map((i) => ({ ...i, trip_id: t.id, type: 'hotel' as const })),
    ]));
  }
  if (!error) {
    // Clear local storage so we don't migrate again next session
    saveTrips([]);
    if (typeof window !== 'undefined') localStorage.removeItem(LOCAL_USER_KEY);
  }
  return toMigrate.length;
}

// Supabase returns JSONB fields already parsed, but ensure arrays/objects are never null.
function normalizeDbTrip(row: Record<string, unknown>): Trip {
  return {
    ...(row as unknown as Trip),
    activities:     Array.isArray(row.activities)     ? (row.activities as Activity[])                       : [],
    pins:           Array.isArray(row.pins)           ? (row.pins as TripPin[])                              : [],
    itinerary_days: row.itinerary_days && typeof row.itinerary_days === 'object' && !Array.isArray(row.itinerary_days)
      ? (row.itinerary_days as Record<string, Activity[]>)
      : {},
    // Left undefined when the row has no such column (the database predates migration 039).
    saved_flights:  Array.isArray(row.saved_flights)  ? (row.saved_flights as SavedItem[])                   : undefined,
    saved_stays:    Array.isArray(row.saved_stays)    ? (row.saved_stays as SavedItem[])                     : undefined,
  };
}
