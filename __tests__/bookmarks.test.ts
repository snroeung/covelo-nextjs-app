import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  addBookmark, updateBookmark, getBookmarksForTrip, stayPhaseForDay,
  type HotelBooking,
} from '@/lib/bookmarks';

describe('stayPhaseForDay', () => {
  const stay: HotelBooking = { check_in: '2026-12-01', check_out: '2026-12-04' };

  it('marks the check-in day', () => {
    expect(stayPhaseForDay('2026-12-01', stay)).toBe('check-in');
  });

  it('marks days in between as staying', () => {
    expect(stayPhaseForDay('2026-12-02', stay)).toBe('staying');
    expect(stayPhaseForDay('2026-12-03', stay)).toBe('staying');
  });

  it('marks the check-out day', () => {
    expect(stayPhaseForDay('2026-12-04', stay)).toBe('check-out');
  });

  it('returns null outside the stay', () => {
    expect(stayPhaseForDay('2026-11-30', stay)).toBeNull();
    expect(stayPhaseForDay('2026-12-05', stay)).toBeNull();
  });

  it('treats a same-day stay as a check-in only', () => {
    expect(stayPhaseForDay('2026-12-02', { check_in: '2026-12-02', check_out: '2026-12-02' })).toBe('check-in');
  });
});

describe('updateBookmark (booking dates)', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    });
    vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('persists a booking on a hotel bookmark, then clears it', () => {
    const bm = addBookmark({ trip_id: 't1', type: 'hotel', item_id: 'acc_1', title: 'Hotel A', data: {} });

    updateBookmark(bm.id, { booking: { check_in: '2026-12-01', check_out: '2026-12-03' } });
    expect(getBookmarksForTrip('t1')[0].booking).toEqual({ check_in: '2026-12-01', check_out: '2026-12-03' });

    updateBookmark(bm.id, { booking: undefined });
    expect(getBookmarksForTrip('t1')[0].booking).toBeUndefined();
  });

  it('only touches the targeted bookmark', () => {
    const a = addBookmark({ trip_id: 't1', type: 'hotel', item_id: 'acc_a', title: 'A', data: {} });
    addBookmark({ trip_id: 't1', type: 'hotel', item_id: 'acc_b', title: 'B', data: {} });

    updateBookmark(a.id, { booking: { check_in: '2026-12-01', check_out: '2026-12-02' } });
    const byTitle = Object.fromEntries(getBookmarksForTrip('t1').map((b) => [b.title, b.booking]));
    expect(byTitle.A).toBeDefined();
    expect(byTitle.B).toBeUndefined();
  });
});
