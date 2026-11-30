import { describe, it, expect } from 'vitest';
import { isTripArchived } from '@/lib/trips';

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
