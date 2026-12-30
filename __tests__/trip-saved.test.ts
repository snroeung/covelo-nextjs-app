import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Bookmark } from '@/lib/bookmarks';
import type { Trip } from '@/lib/trips';
import { addSaved, mergeBookmarksIntoTrip, removeSaved, savedToBookmarks, updateSaved } from '@/lib/tripSaved';
import { resetSavedColumnsState, tripsHaveSavedColumns, upsertTripToDb } from '@/lib/trips';

const trip: Trip = {
  id: 't1', title: 'SF', destination: 'San Francisco', start_date: '2027-03-04', end_date: '2027-03-07',
  travelers: { adults: 1, children: 0, pets: 0 }, activities: [], pins: [], itinerary_days: {},
  user_id: 'u1', created_at: '2026-12-30T00:00:00Z',
};
const now = new Date('2026-12-30T21:40:00Z');

describe('saved flights and stays on the trip', () => {
  it('adds to the right column and keeps one copy per item', () => {
    const one = { ...trip, ...addSaved(trip, { type: 'flight', title: 'UA', data: { id: 'f' }, item_id: 'manual:1' }, now, 'a') };
    expect(one.saved_flights).toEqual([{ id: 'a', item_id: 'manual:1', title: 'UA', data: { id: 'f' }, saved_at: now.toISOString() }]);
    expect(one.saved_stays).toBeUndefined();
    const again = { ...one, ...addSaved(one, { type: 'flight', title: 'UA again', data: {}, item_id: 'manual:1' }, now, 'b') };
    expect(again.saved_flights!.map((i) => i.id)).toEqual(['b']);
  });

  it('marks a flight booked and keeps a stay\'s dates in order', () => {
    const t = { ...trip, saved_flights: [{ id: 'f', item_id: 'x', title: 'UA', data: {}, saved_at: '' }],
      saved_stays: [{ id: 's', item_id: 'y', title: 'Inn', data: {}, saved_at: '' }] };
    expect(updateSaved(t, 'f', { booked: true }).saved_flights![0].booked).toBe(true);
    expect(updateSaved(t, 's', { booking: { check_in: '2027-03-05', check_out: '2027-03-04' } }).saved_stays![0].booking)
      .toEqual({ check_in: '2027-03-05', check_out: '2027-03-05' });
    expect(removeSaved(t, 's').saved_stays).toEqual([]);
  });

  it('gives the page Bookmarks with the trip and type filled back in', () => {
    const t = { ...trip, saved_stays: [{ id: 's', item_id: 'y', title: 'Inn', data: {}, saved_at: '' }] };
    expect(savedToBookmarks(t).hotels[0]).toMatchObject({ id: 's', trip_id: 't1', type: 'hotel' });
    expect(savedToBookmarks(t).flights).toEqual([]);
  });

  it('moves browser bookmarks onto the trip without duplicating what is there', () => {
    const t = { ...trip, saved_stays: [{ id: 's', item_id: 'place:1', title: 'Inn', data: {}, saved_at: '' }] };
    const browser: Bookmark[] = [
      { id: 'b1', trip_id: 't1', type: 'hotel', item_id: 'place:1', title: 'Inn (old)', data: {}, saved_at: '' },
      { id: 'b2', trip_id: 't1', type: 'flight', item_id: 'manual:2', title: 'UA', data: {}, saved_at: '', booked: true },
      { id: 'b3', trip_id: 'other', type: 'flight', item_id: 'manual:3', title: 'DL', data: {}, saved_at: '' },
    ];
    const merged = mergeBookmarksIntoTrip(t, browser);
    expect(merged.saved_stays!.map((i) => i.title)).toEqual(['Inn']);
    expect(merged.saved_flights).toEqual([{ id: 'b2', item_id: 'manual:2', title: 'UA', data: {}, saved_at: '', booked: true }]);
  });
});

/** A stand-in for the Supabase client: records upserts and answers with the given errors. */
function fakeDb(errors: ({ code: string; message: string } | null)[], selectError: unknown = null) {
  const upserts: Record<string, unknown>[][] = [];
  const db = {
    from: () => ({
      upsert: vi.fn(async (rows: Record<string, unknown>[]) => { upserts.push(rows); return { error: errors.shift() ?? null }; }),
      select: () => ({ limit: async () => ({ error: selectError }) }),
    }),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { db: db as any, upserts };
}

describe('saving a trip before and after migration 039', () => {
  beforeEach(() => resetSavedColumnsState());
  const withSaved = { ...trip, saved_flights: [], saved_stays: [] };

  it('sends the saved columns when the database has them', async () => {
    const { db, upserts } = fakeDb([null]);
    await upsertTripToDb(db, withSaved);
    expect(upserts).toHaveLength(1);
    expect(upserts[0][0]).toHaveProperty('saved_flights');
  });

  it('still saves the trip, without those columns, when the database lacks them', async () => {
    const { db, upserts } = fakeDb([{ code: 'PGRST204', message: "Could not find the 'saved_flights' column of 'trips' in the schema cache" }, null]);
    await upsertTripToDb(db, withSaved);
    expect(upserts).toHaveLength(2);
    expect(upserts[1][0]).not.toHaveProperty('saved_flights');
    expect(upserts[1][0]).not.toHaveProperty('saved_stays');
    expect(upserts[1][0]).toHaveProperty('title', 'SF');
    // and skips them straight away next time
    await upsertTripToDb(db, withSaved);
    expect(upserts).toHaveLength(3);
    expect(upserts[2][0]).not.toHaveProperty('saved_flights');
  });

  it('checks the columns once, up front', async () => {
    expect(await tripsHaveSavedColumns(fakeDb([]).db)).toBe(true);
    expect(await tripsHaveSavedColumns(fakeDb([], { code: '42703' }).db)).toBe(false);
  });
});
