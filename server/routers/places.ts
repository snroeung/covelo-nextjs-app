import { z } from 'zod';
import { TRPCError } from '@trpc/server';
import { flaggedProcedure, router } from '@/server/trpc';
import { isEnabled } from '@/lib/feature-flags';
import { getPlaceAutocomplete, getAirportsForQuery, getPlaceLatLng, getNearestAirport, getPlacePhoto, getHotelGoogleReviews, getNearbyPlaces } from '@/lib/places';
import { geocodeText } from '@/lib/geocode';
import { getDirections } from '@/lib/directions';
import { getTravelTime } from '@/lib/routes';

export const placesRouter = router({
  /**
   * Autocomplete — free when called with a sessionToken.
   * The token groups all autocomplete calls in a session; only Place Details is billed.
   */
  autocomplete: flaggedProcedure("api:places")
    .input(z.object({
      input: z.string().min(1),
      sessionToken: z.string().uuid(),
      types: z.string().optional(),
    }))
    .query(async ({ input: { input, sessionToken, types } }) => {
      // Airport mode matches the bundled IATA list first and only reaches Google as a
      // fallback (guarded internally in getAirportsForQuery) — it works with this flag off.
      if (types === 'airport') return getAirportsForQuery(input, sessionToken);

      if (!isEnabled("integration:google-places:places")) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Places integration is not available in this environment.",
        });
      }
      return getPlaceAutocomplete(input, sessionToken, types);
    }),

  /**
   * Mapbox forward-geocode fallback — resolves free text → lat/lng when Google
   * Places autocomplete is unavailable (403, flag off, network). Place mode only;
   * flights fall back to a raw IATA code with no network call. Gated by
   * integration:mapbox; returns null when nothing matches.
   */
  geocode: flaggedProcedure("api:places")
    .input(z.object({ query: z.string().min(2) }))
    .query(async ({ input: { query } }) => {
      if (!isEnabled("integration:mapbox")) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Geocoding fallback is not available in this environment.",
        });
      }
      return geocodeText(query);
    }),

  /**
   * Returns the nearest/most relevant airport for a given city name.
   * Used to auto-populate the flight destination when coming from the trip planner.
   */
  nearestAirport: flaggedProcedure("api:places")
    .input(z.object({ cityName: z.string().min(1) }))
    .query(async ({ input: { cityName } }) => {
      if (!isEnabled("integration:google-places:places")) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Places integration is not available in this environment.",
        });
      }
      return getNearestAirport(cityName);
    }),

  /**
   * Resolves a placeId → lat/lng.
   * Checks Redis cache first (keyed by placeId, 30-day TTL).
   * On cache miss: calls Place Details API, which closes the billing session.
   */
  getLatLng: flaggedProcedure("api:places")
    .input(z.object({
      placeId: z.string().min(1),
      sessionToken: z.string().uuid(),
    }))
    .query(async ({ input: { placeId, sessionToken } }) => {
      // Bundled-airport picks (placeId "iata:XXX") resolve locally — no Google call, so
      // they work with this flag off. Everything else still needs live Google Places.
      if (!placeId.startsWith('iata:') && !isEnabled("integration:google-places:places")) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Places integration is not available in this environment.",
        });
      }
      return getPlaceLatLng(placeId, sessionToken);
    }),

  /**
   * Returns a publicly-accessible photo CDN URL for a place.
   * Cached in Redis for 7 days — returns null if no photo is found.
   */
  getPhoto: flaggedProcedure("api:places")
    .input(z.object({ name: z.string(), address: z.string() }))
    .query(async ({ input: { name, address } }) => {
      if (!isEnabled("integration:google-places:places")) return null;
      const ref = await getPlacePhoto(name, address);
      if (!ref) return null;
      return `/api/place-photo?ref=${encodeURIComponent(ref)}`;
    }),

  /**
   * Places near a point by category — feeds the trip planner's expanded-map results
   * panel. Not cached server-side (Google terms); the client holds it per session.
   * Empty list when the Places integration is off.
   */
  nearby: flaggedProcedure("api:places")
    .input(z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      radiusM: z.number().min(100).max(50000),
      category: z.enum(['attractions', 'food', 'nightlife', 'shopping', 'hotels']),
    }))
    .query(async ({ input: { lat, lng, radiusM, category } }) => {
      if (!isEnabled("integration:google-places:places")) return [];
      return getNearbyPlaces(lat, lng, radiusM, category);
    }),

  /**
   * Road-following route through an ordered set of itinerary stops (Mapbox
   * Directions). Draws a day's route on the trip map. Gated by integration:mapbox;
   * cached a day in Redis. Returns null when the stops can't be routed.
   */
  directions: flaggedProcedure("api:places")
    .input(z.object({
      coordinates: z.array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])).min(2).max(25),
      profile: z.enum(['driving', 'walking', 'cycling']).default('driving'),
    }))
    .query(async ({ input: { coordinates, profile } }) => {
      if (!isEnabled("integration:mapbox")) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Directions are not available in this environment.",
        });
      }
      return getDirections(coordinates, profile);
    }),

  /**
   * Travel time between two stops by walking, driving or public transit (Google Routes
   * API). Cached an hour in Redis. Null when Google can't route the pair.
   */
  travelTime: flaggedProcedure("api:places")
    .input(z.object({
      from: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
      to: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
      mode: z.enum(['walking', 'driving', 'transit']).default('driving'),
    }))
    .query(async ({ input: { from, to, mode } }) => {
      if (!isEnabled("integration:google-routes")) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Travel times are not available in this environment.",
        });
      }
      return getTravelTime(from, to, mode);
    }),

  /**
   * Live Google rating + reviews for a hotel (Places API (New)). Billed per call
   * and never cached server-side (Google terms) — the client fetches it only when
   * the reviews section scrolls into view. Null when the flag is off or no match.
   */
  hotelReviews: flaggedProcedure("api:places")
    .input(z.object({
      accommodationId: z.string().min(1),
      name: z.string().min(1),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    }))
    .query(({ input: { accommodationId, name, lat, lng } }) =>
      getHotelGoogleReviews(accommodationId, name, lat, lng)),
});
