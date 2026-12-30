import { describe, expect, it } from 'vitest';
import { AIRLINE_NAMES, partnerAirlineCodes, partnerAirlines } from '@/lib/flights/airlines';

describe('airline dropdown on the Add a flight form', () => {
  it('names every airline the transfer partners reach', () => {
    const missing = partnerAirlineCodes().filter((c) => !AIRLINE_NAMES[c]);
    expect(missing).toEqual([]);
  });

  it('lists each airline once, A to Z', () => {
    const list = partnerAirlines();
    expect(new Set(list.map((a) => a.iata)).size).toBe(list.length);
    expect(list.map((a) => a.name)).toEqual([...list.map((a) => a.name)].sort((a, b) => a.localeCompare(b)));
    expect(list).toContainEqual({ iata: 'UA', name: 'United Airlines' });
    expect(list).toContainEqual({ iata: 'KL', name: 'KLM' });
  });
});
