import { describe, expect, it } from 'vitest';
import { splitAirportDescription } from '@/components/trips/AirportField';

describe('airport lookup rows on the Add a flight form', () => {
  it('splits a bundled-list description into code, name and place', () => {
    expect(splitAirportDescription('Philadelphia International Airport (PHL), Philadelphia, United States')).toEqual({
      code: 'PHL', name: 'Philadelphia International Airport', place: 'Philadelphia, United States',
    });
  });

  it('has no code for a row without one', () => {
    expect(splitAirportDescription('Some Airstrip, Nowhere').code).toBeNull();
  });
});
