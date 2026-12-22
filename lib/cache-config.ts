// TTL constants (seconds)
export const TTL = {
  THIRTY_SECONDS:  30,
  FIVE_MINUTES:    60 * 5,
  FIFTEEN_MINUTES: 60 * 15,
  ONE_HOUR:        60 * 60,
  ONE_DAY:         60 * 60 * 24,
  SEVEN_DAYS:      60 * 60 * 24 * 7,
  THIRTY_DAYS:     60 * 60 * 24 * 30,
  ONE_YEAR:        60 * 60 * 24 * 365,
} as const;

// Typed key builders — take structured params, return the cache key string
export const cacheKeys = {
  stayDetails:      (accommodationId: string) =>
    `stay:details:${accommodationId}`,
  stayRooms:        (searchResultId: string) =>
    `stay:rooms:${searchResultId}`,
  staySearch:       (hash: string) => `stay:search:${hash}`,
  hotelBedsSearch:  (hash: string) =>
    `hb:search:${hash}`,
  flightSearch:     (hash: string) =>
    `flight:search:${hash}`,
  flightBoard:      (hash: string) =>
    `flight:board:${hash}`,
  placeLatLng:      (placeId: string) =>
    `place:latlng:${placeId}`,
  // v2 — stores a Places API (New) photo resource name, not a legacy photo_reference
  placePhoto:       (name: string, address: string) =>
    `place:photo:v2:ref:${name}:${address}`,
  countryAirports:  (iso2: string) =>
    `place:country-airports:${iso2}`,
  // Reachability of the location services (Places / Mapbox) for the unavailable banner
  locationHealth:   () =>
    `health:location`,
  // Mapbox forward-geocode result for a free-text query (fallback path); normalized lowercase
  geocode:          (query: string) =>
    `place:geocode:${query.trim().toLowerCase()}`,
  // Mapbox Directions route for a fixed ordered coordinate set + profile (day itinerary route)
  directions:       (hash: string) =>
    `place:directions:${hash}`,
  // Google Routes travel time for one stop pair + travel mode
  travelTime:       (hash: string) =>
    `place:travel-time:${hash}`,
  // Google place ID only — the one Places value Google allows storing indefinitely
  hotelGooglePlaceId: (accommodationId: string) =>
    `place:hotel-gid:${accommodationId}`,
  transferBonuses:  () =>
    `offers:transfer-bonuses`,
  spendingBonuses:  () =>
    `offers:spending-bonuses`,
  transferPartners: () =>
    `portal-data:transfer-partners`,
  travelCollections: (type: "hotel" | "flight") =>
    `portal-data:travel-collections:${type}`,
  pointsValuations: () =>
    `portal-data:points-valuations`,
  // Shared topic list for board chips + composer — never user-specific
  boardTopics:      () =>
    `board:topics`,
} as const;

// Cache entry config — one place to change a TTL
export const CACHE = {
  stayDetails:      { ttl: TTL.ONE_DAY },
  stayRooms:        { ttl: TTL.FIFTEEN_MINUTES },
  staySearch:       { ttl: TTL.FIFTEEN_MINUTES },
  hotelBedsSearch:  { ttl: TTL.FIFTEEN_MINUTES },
  flightSearch:     { ttl: TTL.FIFTEEN_MINUTES },
  flightBoard:      { ttl: TTL.ONE_DAY },
  placeLatLng:      { ttl: TTL.THIRTY_DAYS },
  placePhoto:       { ttl: TTL.SEVEN_DAYS },
  countryAirports:  { ttl: TTL.ONE_DAY },
  // Short window so a recovered service clears the banner quickly, but page loads read cache
  locationHealth:   { ttl: TTL.THIRTY_SECONDS },
  // Geocode results are stable for a given query string
  geocode:          { ttl: TTL.ONE_DAY },
  // A route is deterministic for a fixed ordered coordinate set + profile
  directions:       { ttl: TTL.ONE_DAY },
  travelTime:       { ttl: TTL.ONE_HOUR },
  // Doubles as Google's recommended 12-month place ID refresh
  hotelGooglePlaceId: { ttl: TTL.ONE_YEAR },
  transferBonuses:  { ttl: TTL.FIFTEEN_MINUTES },
  spendingBonuses:  { ttl: TTL.FIFTEEN_MINUTES },
  transferPartners: { ttl: TTL.ONE_DAY },
  travelCollections: { ttl: TTL.ONE_DAY },
  pointsValuations: { ttl: TTL.THIRTY_DAYS },
  // Busted on topic create/merge/rename/status change
  boardTopics:      { ttl: TTL.FIVE_MINUTES },
} as const;
