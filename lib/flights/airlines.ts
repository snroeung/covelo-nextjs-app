/**
 * Airlines for the "Add a flight" form's Airline dropdown: every airline that the
 * transfer partners (SEED_TRANSFER_PARTNERS) reach, by IATA code, so a flight typed
 * in by hand lines up with the points programs the app already knows.
 */
import { SEED_TRANSFER_PARTNERS } from '@/lib/points/transferPartners';

/** Display names for the partner airlines' IATA codes. */
export const AIRLINE_NAMES: Record<string, string> = {
  AA: 'American Airlines',
  AC: 'Air Canada',
  AF: 'Air France',
  AS: 'Alaska Airlines',
  AV: 'Avianca',
  B6: 'JetBlue',
  BA: 'British Airways',
  BR: 'EVA Air',
  CX: 'Cathay Pacific',
  DL: 'Delta Air Lines',
  EI: 'Aer Lingus',
  EK: 'Emirates',
  EY: 'Etihad Airways',
  HA: 'Hawaiian Airlines',
  IB: 'Iberia',
  KL: 'KLM',
  NH: 'ANA',
  QF: 'Qantas',
  SQ: 'Singapore Airlines',
  TK: 'Turkish Airlines',
  TP: 'TAP Air Portugal',
  UA: 'United Airlines',
  VS: 'Virgin Atlantic',
  WN: 'Southwest Airlines',
};

export interface AirlineOption {
  iata: string;
  name: string;
}

/** IATA codes of every airline transfer partner, across all issuers. */
export function partnerAirlineCodes(): string[] {
  const codes = new Set<string>();
  for (const list of Object.values(SEED_TRANSFER_PARTNERS)) {
    for (const p of list) {
      if (p.type === 'airline') for (const c of p.iataCodes ?? []) codes.add(c);
    }
  }
  return [...codes];
}

/** The dropdown's airlines, A to Z. A code with no display name is left out. */
export function partnerAirlines(): AirlineOption[] {
  return partnerAirlineCodes()
    .filter((iata) => AIRLINE_NAMES[iata])
    .map((iata) => ({ iata, name: AIRLINE_NAMES[iata] }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
