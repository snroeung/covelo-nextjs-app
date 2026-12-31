/**
 * Flights a traveller types in by hand (the trip planner's "Add flight" form), saved in the same
 * offer shape the search results used, so FlightCard and the itinerary helpers render them as before.
 * Times are the local times printed on the ticket, stored without a time zone.
 */

export type ManualCabin = 'economy' | 'premium_economy' | 'business' | 'first';

export interface ManualLeg {
  airline: string;
  /** Set when the airline was picked from the dropdown; used when the flight number has no carrier code. */
  airlineIata?: string;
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

/** Field key in the form: "outbound.airline", "inbound.departTime", "price". */
export type ManualFieldKey = `outbound.${keyof ManualLeg}` | `inbound.${keyof Omit<ManualLeg, 'from' | 'to'>}` | 'price';

/** Required fields. Flight number and price are optional. */
export const REQUIRED_LEG_FIELDS = ['airline', 'from', 'to', 'departDate', 'departTime', 'arriveDate', 'arriveTime'] as const;

/**
 * Every problem in the form, keyed by field, so the form can mark each one in place.
 * Empty object when the flight can be saved.
 */
export function manualFlightFieldErrors(input: ManualFlightInput): Partial<Record<ManualFieldKey, string>> {
  const errors: Partial<Record<ManualFieldKey, string>> = {};
  const checkLeg = (prefix: 'outbound' | 'inbound', leg: Partial<ManualLeg>, needsAirports: boolean) => {
    const set = (k: keyof ManualLeg, msg: string) => { errors[`${prefix}.${k}` as ManualFieldKey] = msg; };
    if (!leg.airline?.trim()) set('airline', 'Required');
    if (needsAirports) {
      const from = (leg.from ?? '').trim().toUpperCase();
      const to = (leg.to ?? '').trim().toUpperCase();
      if (!from) set('from', 'Required'); else if (!AIRPORT.test(from)) set('from', 'Pick an airport from the list');
      if (!to) set('to', 'Required'); else if (!AIRPORT.test(to)) set('to', 'Pick an airport from the list');
    }
    if (!DATE.test(leg.departDate ?? '')) set('departDate', 'Required');
    if (!TIME.test(leg.departTime ?? '')) set('departTime', 'Required');
    if (!DATE.test(leg.arriveDate ?? '')) set('arriveDate', 'Required');
    if (!TIME.test(leg.arriveTime ?? '')) set('arriveTime', 'Required');
    const complete = DATE.test(leg.departDate ?? '') && TIME.test(leg.departTime ?? '')
      && DATE.test(leg.arriveDate ?? '') && TIME.test(leg.arriveTime ?? '');
    if (complete && `${leg.arriveDate}T${leg.arriveTime}` < `${leg.departDate}T${leg.departTime}`) {
      set('arriveDate', 'Arrives before it departs');
    }
  };
  checkLeg('outbound', input.outbound, true);
  if (input.inbound) {
    checkLeg('inbound', input.inbound, false);
    const o = input.outbound; const b = input.inbound;
    if (!errors['outbound.arriveDate'] && !errors['outbound.arriveTime'] && !errors['inbound.departDate'] && !errors['inbound.departTime']
      && `${b.departDate}T${b.departTime}` < `${o.arriveDate}T${o.arriveTime}`) {
      errors['inbound.departDate'] = 'Leaves before the outbound lands';
    }
  }
  if (input.pricePaid !== undefined && (!Number.isFinite(input.pricePaid) || input.pricePaid < 0)) errors.price = 'Enter a number';
  return errors;
}

function slice(leg: Omit<ManualLeg, 'from' | 'to'>, from: string, to: string, cabin: ManualCabin) {
  const { iata, number } = splitFlightNumber(leg.flightNumber);
  const carrier = { name: leg.airline.trim(), iata_code: iata ?? leg.airlineIata ?? null };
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
  const iata = splitFlightNumber(input.outbound.flightNumber).iata ?? input.outbound.airlineIata ?? null;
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

/** The same offer with what the traveller paid set, or cleared when `price` is undefined. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function withPricePaid<T extends Record<string, any>>(offer: T, price: number | undefined): T {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { total_amount, total_currency, ...rest } = offer;
  return (price === undefined ? rest : { ...rest, total_amount: price.toFixed(2), total_currency: 'USD' }) as unknown as T;
}

const CABIN_LABEL: Record<string, string> = {
  economy: 'Economy', premium_economy: 'Premium economy', business: 'Business', first: 'First',
};
export function cabinLabel(cabin: string | undefined): string | null {
  return cabin ? CABIN_LABEL[cabin] ?? null : null;
}
