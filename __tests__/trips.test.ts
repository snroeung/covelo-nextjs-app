import { describe, it, expect } from 'vitest';
import { isTripArchived, isOnDay, scheduleFromPool, type Activity, type Trip } from '@/lib/trips';

// Fixed "now" so the boundary cases are deterministic regardless of run time.
const NOW = new Date('2026-06-15T14:30:00'); // mid-afternoon on the 15th

describe('isTripArchived', () => {
  it('is archived when the end date is before today', () => {
    expect(isTripArchived({ end_date: '2026-06-14' }, NOW)).toBe(true);
  });

  it('is NOT archived on the end date itself (boundary is inclusive)', () => {
    // Still travelling through the whole of the end date, even late in the day.
    expect(isTripArchived({ end_date: '2026-06-15' }, NOW)).toBe(false);
  });

  it('is NOT archived when the end date is in the future', () => {
    expect(isTripArchived({ end_date: '2026-06-16' }, NOW)).toBe(false);
  });

  it('is archived for a trip that ended long ago', () => {
    expect(isTripArchived({ end_date: '2020-01-01' }, NOW)).toBe(true);
  });

  it('ignores the time-of-day of now (uses local midnight)', () => {
    const earlyMorning = new Date('2026-06-15T00:05:00');
    const lateNight = new Date('2026-06-15T23:55:00');
    expect(isTripArchived({ end_date: '2026-06-14' }, earlyMorning)).toBe(true);
    expect(isTripArchived({ end_date: '2026-06-15' }, lateNight)).toBe(false);
  });
});

describe('scheduleFromPool', () => {
  const act = (id: string, name: string): Activity => ({ id, name, address: '', added_at: '2026-06-01T00:00:00Z' });
  const base = (): Trip => ({
    id: 't1', title: 'Lisbon', destination: 'Lisbon', start_date: '2026-06-10', end_date: '2026-06-12',
    user_id: 'u1', created_at: '2026-06-01T00:00:00Z',
    activities: [act('a1', 'Tram 28'), act('a2', 'Belem Tower')],
    pins: [], itinerary_days: {},
  } as unknown as Trip);

  it('moves the activity onto the day and out of the pool in one change', () => {
    const next = scheduleFromPool(base(), '2026-06-10', 'a1');
    expect(next.itinerary_days?.['2026-06-10']?.map((a) => a.id)).toEqual(['a1']);
    expect(next.activities?.map((a) => a.id)).toEqual(['a2']);
  });

  it('keeps the pool copy and adds no duplicate when the day already has it (same name, any case)', () => {
    const trip = { ...base(), itinerary_days: { '2026-06-10': [act('x9', 'tram 28')] } };
    const next = scheduleFromPool(trip, '2026-06-10', 'a1');
    expect(next).toBe(trip);
    expect(next.itinerary_days?.['2026-06-10']).toHaveLength(1);
    expect(next.activities?.map((a) => a.id)).toEqual(['a1', 'a2']);
  });

  it('returns the trip unchanged when the activity is not in the pool', () => {
    const trip = base();
    expect(scheduleFromPool(trip, '2026-06-10', 'missing')).toBe(trip);
  });

  it('isOnDay matches names case-insensitively per day', () => {
    const trip = { itinerary_days: { '2026-06-10': [act('x', 'Belem Tower')] } };
    expect(isOnDay(trip, '2026-06-10', 'BELEM TOWER')).toBe(true);
    expect(isOnDay(trip, '2026-06-11', 'Belem Tower')).toBe(false);
  });
});
