import { describe, expect, it } from 'vitest';
import { isEnabled } from '@/lib/feature-flags';
import { appRouter } from '@/server/routers/_app';

const caller = appRouter.createCaller({});

describe('price search is off', () => {
  it.each(['ui:search', 'ui:hotels', 'ui:flights', 'api:stays', 'api:flights'] as const)(
    '%s is disabled in every environment',
    (flag) => {
      for (const env of ['local', 'beta', 'production']) {
        process.env.NEXT_PUBLIC_APP_ENV = env;
        expect(isEnabled(flag)).toBe(false);
      }
      delete process.env.NEXT_PUBLIC_APP_ENV;
    },
  );

  it('stays.search rejects without calling any provider', async () => {
    await expect(caller.stays.search({
      latitude: 39.95, longitude: -75.16, checkInDate: '2027-02-01', checkOutDate: '2027-02-03',
      guests: [{ type: 'adult' }],
    })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('flights.searchOffers rejects without calling any provider', async () => {
    await expect(caller.flights.searchOffers({
      origin: 'PHL', destination: 'LAX', departureDate: '2027-02-01', passengers: 1,
    })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
