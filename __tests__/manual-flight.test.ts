import { describe, expect, it } from 'vitest';
import { buildManualOffer, cabinLabel, manualFlightError, manualFlightFieldErrors, withPricePaid, splitFlightNumber, isManualFlight, type ManualFlightInput } from '@/lib/flights/manualOffer';
import { buildRouteViews } from '@/lib/flights/itinerary';

const leg = {
  airline: 'United', flightNumber: 'UA 1532', from: 'phl', to: 'SFO',
  departDate: '2027-03-04', departTime: '08:05', arriveDate: '2027-03-04', arriveTime: '11:32',
};
const roundTrip: ManualFlightInput = {
  outbound: leg,
  inbound: { airline: 'United', flightNumber: 'UA1871', departDate: '2027-03-07', departTime: '18:10', arriveDate: '2027-03-08', arriveTime: '02:28' },
  cabin: 'economy',
  pricePaid: 312,
};

describe('flights added by hand', () => {
  it('splits a flight number into carrier and number', () => {
    expect(splitFlightNumber('ua 1532')).toEqual({ iata: 'UA', number: '1532' });
    expect(splitFlightNumber('B61')).toEqual({ iata: 'B6', number: '1' });
    expect(splitFlightNumber('1532')).toEqual({ iata: null, number: '1532' });
  });

  it('saves a round trip in the search-result offer shape', () => {
    const offer = buildManualOffer(roundTrip, 'manual:1');
    expect(isManualFlight(offer)).toBe(true);
    expect(offer.total_amount).toBe('312.00');
    expect(offer.owner).toEqual({ name: 'United', iata_code: 'UA' });
    expect(offer.slices).toHaveLength(2);
    expect(offer.slices[0].segments[0]).toMatchObject({
      origin: { iata_code: 'PHL' }, destination: { iata_code: 'SFO' },
      departing_at: '2027-03-04T08:05:00', marketing_carrier_flight_number: '1532',
    });
    expect(offer.slices[1].segments[0]).toMatchObject({ origin: { iata_code: 'SFO' }, destination: { iata_code: 'PHL' } });
  });

  it('renders through the same itinerary helpers as search results', () => {
    const views = buildRouteViews(buildManualOffer(roundTrip, 'manual:1'));
    expect(views.map((v) => v.label)).toEqual(['Outbound', 'Return']);
    expect(views[0]).toMatchObject({ depCode: 'PHL', arrCode: 'SFO', flightLabel: 'UA 1532', stopLabel: 'Nonstop' });
  });

  it('leaves out the price when none was entered, and the return for a one-way', () => {
    const offer = buildManualOffer({ outbound: leg, cabin: 'business' }, 'manual:2');
    expect('total_amount' in offer).toBe(false);
    expect(offer.slices).toHaveLength(1);
  });

  it('explains what is missing or out of order', () => {
    expect(manualFlightError(roundTrip)).toBeNull();
    expect(manualFlightError({ ...roundTrip, outbound: { ...leg, from: 'Philly' } })).toMatch(/3-letter airport code/);
    expect(manualFlightError({ ...roundTrip, outbound: { ...leg, airline: ' ' } })).toMatch(/airline/);
    expect(manualFlightError({ ...roundTrip, outbound: { ...leg, arriveTime: '07:00' } })).toMatch(/arrives before it departs/);
    expect(manualFlightError({ ...roundTrip, inbound: { ...roundTrip.inbound!, departDate: '2027-03-03' } })).toMatch(/return flight leaves before/);
    expect(manualFlightError({ ...roundTrip, pricePaid: NaN })).toMatch(/number/);
  });

  it('marks every missing required field, and leaves the optional ones alone', () => {
    const blank = { airline: '', flightNumber: '', from: '', to: '', departDate: '', departTime: '', arriveDate: '', arriveTime: '' };
    const errors = manualFlightFieldErrors({ outbound: blank, inbound: blank, cabin: 'economy' });
    expect(Object.keys(errors).sort()).toEqual([
      'inbound.airline', 'inbound.arriveDate', 'inbound.arriveTime', 'inbound.departDate', 'inbound.departTime',
      'outbound.airline', 'outbound.arriveDate', 'outbound.arriveTime', 'outbound.departDate', 'outbound.departTime',
      'outbound.from', 'outbound.to',
    ]);
    expect(errors['outbound.airline']).toBe('Required');
  });

  it('has no field errors for a complete flight, and points at the field that is wrong', () => {
    expect(manualFlightFieldErrors(roundTrip)).toEqual({});
    expect(manualFlightFieldErrors({ ...roundTrip, outbound: { ...leg, from: 'Philly' } })).toEqual({ 'outbound.from': 'Pick an airport from the list' });
    expect(manualFlightFieldErrors({ ...roundTrip, outbound: { ...leg, arriveTime: '07:00' } })).toHaveProperty(['outbound.arriveDate']);
    expect(manualFlightFieldErrors({ ...roundTrip, inbound: { ...roundTrip.inbound!, departDate: '2027-03-03' } }))
      .toHaveProperty(['inbound.departDate']);
    expect(manualFlightFieldErrors({ ...roundTrip, pricePaid: NaN })).toEqual({ price: 'Enter a number' });
  });

  it('sets or clears the price paid without touching the rest of the flight', () => {
    const offer = buildManualOffer({ outbound: leg, cabin: 'economy' }, 'manual:3');
    const priced = withPricePaid(offer, 289.5);
    expect(priced).toMatchObject({ total_amount: '289.50', total_currency: 'USD', id: 'manual:3' });
    expect(priced.slices).toEqual(offer.slices);
    expect('total_amount' in withPricePaid(priced, undefined)).toBe(false);
  });

  it('names the cabin for the card header', () => {
    expect(cabinLabel('premium_economy')).toBe('Premium economy');
    expect(cabinLabel(undefined)).toBeNull();
  });

  it('uses the picked airline code when the flight number has none', () => {
    const offer = buildManualOffer({ outbound: { ...leg, flightNumber: '1532', airlineIata: 'UA' }, cabin: 'economy' }, 'manual:4');
    expect(offer.owner).toEqual({ name: 'United', iata_code: 'UA' });
    expect(offer.slices[0].segments[0].marketing_carrier.iata_code).toBe('UA');
  });
});
