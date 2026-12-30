/**
 * Flights a traveller types in by hand (the trip planner's "Add flight" form), saved in the same
 * offer shape the search results used, so FlightCard and the itinerary helpers render them as before.
 * Times are the local times printed on the ticket, stored without a time zone.
 */

export type ManualCabin = 'economy' | 'premium_economy' | 'business' | 'first';

export interface ManualLeg {
  airline: string;
  /** "UA 1532" or "1532" */
  flightNumber: string;
  /** 3-letter airport code */
  from: string;
  to: string;
  /** YYYY-MM-DD */
  departDate: string;
  /** HH:MM, 24h */
  departTime: string;
  arriveDate: string;
  arriveTime: string;
}

export interface ManualFlightInput {
  outbound: ManualLeg;
  /** Present for a round trip. From/To are the outbound's, reversed. */
  inbound?: Omit<ManualLeg, 'from' | 'to'>;
  cabin: ManualCabin;
  /** What the traveller paid, in USD; omit when unknown. */
  pricePaid?: number;
}

const AIRPORT = /^[A-Z]{3}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/** "UA 1532" → { iata: "UA", number: "1532" }; a bare "1532" has no carrier code. */
export function splitFlightNumber(raw: string): { iata: string | null; number: string } {
  const s = raw.trim().toUpperCase().replace(/\s+/g, ' ');
  const m = s.match(/^([A-Z0-9]{2})\s?(\d{1,4})$/);
  if (m && /[A-Z]/.test(m[1])) return { iata: m[1], number: m[2] };
  return { iata: null, number: s.replace(/\s/g, '') };
}

/** First problem with a leg, worded for the form, or null when it is complete. */
export function legError(leg: Partial<ManualLeg>, label: string, needsAirports = true): string | null {
  if (!leg.airline?.trim()) return `Add the ${label} airline.`;
  if (needsAirports) {
    if (!AIRPORT.test((leg.from ?? '').toUpperCase())) return `Use a 3-letter airport code for ${label} From.`;
    if (!AIRPORT.test((leg.to ?? '').toUpperCase())) return `Use a 3-letter airport code for ${label} To.`;
  }
  if (!DATE.test(leg.departDate ?? '') || !TIME.test(leg.departTime ?? '')) return `Add the ${label} departure date and time.`;
  if (!DATE.test(leg.arriveDate ?? '') || !TIME.test(leg.arriveTime ?? '')) return `Add the ${label} arrival date and time.`;
  if (`${leg.arriveDate}T${leg.arriveTime}` < `${leg.departDate}T${leg.departTime}`) return `The ${label} flight arrives before it departs.`;
  return null;
}

export function manualFlightError(input: ManualFlightInput): string | null {
  const out = legError(input.outbound, 'outbound');
  if (out) return out;
  if (input.inbound) {
    const back = legError(input.inbound, 'return', false);
    if (back) return back;
    if (`${input.inbound.departDate}T${input.inbound.departTime}` < `${input.outbound.arriveDate}T${input.outbound.arriveTime}`) {
      return 'The return flight leaves before the outbound one lands.';
    }
  }
  if (input.pricePaid !== undefined && (!Number.isFinite(input.pricePaid) || input.pricePaid < 0)) return 'Enter the price as a number.';
  return null;
}

function slice(leg: Omit<ManualLeg, 'from' | 'to'>, from: string, to: string, cabin: ManualCabin) {
  const { iata, number } = splitFlightNumber(leg.flightNumber);
  const carrier = { name: leg.airline.trim(), iata_code: iata };
  return {
    origin: { iata_code: from },
    destination: { iata_code: to },
    // Local times on different clocks: no reliable duration, so none is shown.
    duration: '',
    segments: [{
      origin: { iata_code: from },
      destination: { iata_code: to },
      departing_at: `${leg.departDate}T${leg.departTime}:00`,
      arriving_at: `${leg.arriveDate}T${leg.arriveTime}:00`,
      marketing_carrier: carrier,
      operating_carrier: carrier,
      marketing_carrier_flight_number: number,
      passengers: [{ cabin_class: cabin }],
    }],
  };
}

/** The saved offer. `source: 'manual'` tells the trip page it has no portal pricing to compare. */
export function buildManualOffer(input: ManualFlightInput, id: string) {
  const from = input.outbound.from.trim().toUpperCase();
  const to = input.outbound.to.trim().toUpperCase();
  const { iata } = splitFlightNumber(input.outbound.flightNumber);
  return {
    source: 'manual' as const,
    id,
    cabin_class: input.cabin,
    owner: { name: input.outbound.airline.trim(), iata_code: iata },
    ...(input.pricePaid !== undefined ? { total_amount: input.pricePaid.toFixed(2), total_currency: 'USD' } : {}),
    slices: [
      slice(input.outbound, from, to, input.cabin),
      ...(input.inbound ? [slice(input.inbound, to, from, input.cabin)] : []),
    ],
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isManualFlight(offer: any): boolean {
  return offer?.source === 'manual';
}
