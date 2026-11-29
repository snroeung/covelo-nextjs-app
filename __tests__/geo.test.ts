import { describe, it, expect } from 'vitest';
import {
  circlePolygon, clampPinRadius, haversineKm,
  DEFAULT_PIN_RADIUS, MIN_PIN_RADIUS, MAX_PIN_RADIUS,
} from '@/lib/geo';

describe('circlePolygon', () => {
  it('returns a closed ring with steps + 1 coordinates', () => {
    const poly = circlePolygon([2.3488, 48.8534], 2000, 64);
    const ring = poly.geometry.coordinates[0];
    expect(poly.type).toBe('Feature');
    expect(poly.geometry.type).toBe('Polygon');
    expect(ring).toHaveLength(65);
    // first and last vertex are identical (ring closed)
    expect(ring[0]).toEqual(ring[64]);
  });

  it('centres the ring on the given point (mean ≈ centre)', () => {
    const [lng, lat] = [2.3488, 48.8534];
    const ring = circlePolygon([lng, lat], 2000, 64).geometry.coordinates[0].slice(0, 64);
    const meanLng = ring.reduce((s, c) => s + c[0], 0) / ring.length;
    const meanLat = ring.reduce((s, c) => s + c[1], 0) / ring.length;
    expect(meanLng).toBeCloseTo(lng, 4);
    expect(meanLat).toBeCloseTo(lat, 4);
  });

  it('scales radius with metres (the larger radius spans a wider lat range)', () => {
    const small = circlePolygon([0, 0], 1000, 32).geometry.coordinates[0];
    const large = circlePolygon([0, 0], 5000, 32).geometry.coordinates[0];
    const span = (ring: [number, number][]) =>
      Math.max(...ring.map((c) => c[1])) - Math.min(...ring.map((c) => c[1]));
    expect(span(large)).toBeGreaterThan(span(small) * 4);
  });

  it('honours a custom step count', () => {
    expect(circlePolygon([0, 0], 1000, 8).geometry.coordinates[0]).toHaveLength(9);
  });
});

describe('clampPinRadius', () => {
  it('clamps below the minimum', () => {
    expect(clampPinRadius(10)).toBe(MIN_PIN_RADIUS);
  });
  it('clamps above the maximum', () => {
    expect(clampPinRadius(999_999)).toBe(MAX_PIN_RADIUS);
  });
  it('rounds and passes through an in-range value', () => {
    expect(clampPinRadius(2000.6)).toBe(2001);
  });
  it('the default radius sits inside the allowed range', () => {
    expect(DEFAULT_PIN_RADIUS).toBeGreaterThanOrEqual(MIN_PIN_RADIUS);
    expect(DEFAULT_PIN_RADIUS).toBeLessThanOrEqual(MAX_PIN_RADIUS);
  });
});

describe('haversineKm', () => {
  it('is zero for identical points', () => {
    expect(haversineKm([139.7, 35.68], [139.7, 35.68])).toBeCloseTo(0, 5);
  });

  it('matches a known distance (Tokyo → Osaka ≈ 400 km)', () => {
    const km = haversineKm([139.6917, 35.6895], [135.5023, 34.6937]);
    expect(km).toBeGreaterThan(390);
    expect(km).toBeLessThan(410);
  });

  it('is symmetric', () => {
    const a: [number, number] = [139.70, 35.68];
    const b: [number, number] = [139.76, 35.71];
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 10);
  });

  it('≈ 1.11 km per 0.01° of latitude', () => {
    expect(haversineKm([0, 0], [0, 0.01])).toBeCloseTo(1.11, 1);
  });
});
