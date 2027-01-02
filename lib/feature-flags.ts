export type AppEnv = "local" | "beta" | "production";

export type FlagName =
  // UI routes
  | "ui:hotels"
  | "ui:flights"
  | "ui:search"
  | "ui:trip-planner"
  | "ui:discover"
  | "ui:cards"
  | "ui:settings"
  | "ui:admin"
  | "ui:board"
  | "ui:you"
  // tRPC routers
  | "api:stays"
  | "api:flights"
  | "api:places"
  | "api:health"
  | "api:offers"
  | "api:cards"
  | "api:portal-data"
  | "api:reports"
  | "api:board"
  | "api:creators"
  // External integrations — scoped per API surface
  | "integration:google-places:places"
  | "integration:google-places:reviews"
  | "integration:mapbox"
  | "integration:google-routes"
  | "integration:redis:places"
  | "integration:redis:offers"
  | "integration:redis:cards"
  | "integration:redis:portal-data"
  | "integration:redis:board"
  | "integration:redis:creators"
  | "integration:anthropic:moderation"
  | "integration:supabase"
  | "integration:otel";

interface FlagDef {
  enabledIn: AppEnv[];
  description?: string;
}

// Edit enabledIn arrays to gate features per environment.
// "local"      → dev machines (NEXT_PUBLIC_APP_ENV unset or "local")
// "beta"       → main branch preview deployments
// "production" → covelo.app (production branch)
const FLAGS_CONFIG: Record<FlagName, FlagDef> = {
  // Price search is off everywhere: no flight/hotel price source is connected (Duffel and
  // HotelBeds were removed). Page code stays so a future source can switch these back on.
  "ui:hotels":                 { enabledIn: [], description: "/hotels page (off: no price source)" },
  "ui:flights":                { enabledIn: [], description: "/flights page (off: no price source)" },
  "ui:search":                 { enabledIn: [], description: "/search hub page (off: no price source)" },
  "ui:trip-planner":           { enabledIn: ["local", "beta", "production"], description: "/trip-planner pages" },

  "api:stays":                 { enabledIn: [], description: "stays tRPC router (off: no price source)" },
  "api:flights":               { enabledIn: [], description: "flights tRPC router (off: no price source)" },
  "api:places":                { enabledIn: ["local", "beta", "production"], description: "places tRPC router" },
  "api:health":                { enabledIn: ["local", "beta", "production"], description: "health tRPC router — location-service reachability for the unavailable banner" },

  "integration:google-places:places":  { enabledIn: ["local", "beta", "production"], description: "Google Places API (New) — places router (autocomplete, details, photos)" },
  "integration:google-places:reviews": { enabledIn: ["local", "beta", "production"], description: "Google Places API (New) — paid hotel reviews (Place Details Enterprise + Atmosphere)" },
  "integration:mapbox":                { enabledIn: ["local", "beta", "production"], description: "Mapbox forward geocoding — text→coords fallback when Google Places autocomplete fails (places.geocode)" },
  "integration:google-routes":        { enabledIn: ["local", "beta", "production"], description: "Google Routes API — travel time between itinerary stops (places.travelTime)" },
  "integration:redis:places":          { enabledIn: ["local", "beta", "production"], description: "Redis caching — places lib" },
  "integration:redis:offers":          { enabledIn: ["local", "beta", "production"], description: "Redis caching — offers router" },
  "integration:supabase":              { enabledIn: ["local", "beta", "production"], description: "Supabase (auth — keep always-on)" },
  "integration:otel":                  { enabledIn: ["local", "beta", "production"], description: "OpenTelemetry tracing export (Vercel Observability) — kill switch for instrumentation.ts" },

  "ui:discover":                       { enabledIn: ["local", "beta", "production"], description: "/discover page (home for signed-in users) and /offers" },
  "ui:cards":                          { enabledIn: ["local", "beta", "production"], description: "/cards card guide" },
  "api:cards":                         { enabledIn: ["local", "beta", "production"], description: "cards tRPC router (card_catalog)" },
  "integration:redis:cards":           { enabledIn: ["local", "beta", "production"], description: "Redis caching — cards router" },
  "ui:settings":                       { enabledIn: ["local", "beta", "production"], description: "/settings page" },
  "ui:admin":                          { enabledIn: ["local", "beta", "production"], description: "/admin page" },
  "api:offers":                        { enabledIn: ["local", "beta", "production"], description: "offers tRPC router" },
  "api:portal-data":                   { enabledIn: ["local", "beta", "production"], description: "portalData tRPC router" },
  "api:reports":                       { enabledIn: ["local", "beta", "production"], description: "booking reports tRPC router" },
  "integration:redis:portal-data":     { enabledIn: ["local", "beta", "production"], description: "Redis caching — portalData router" },
  "ui:board":                          { enabledIn: ["local", "beta", "production"], description: "/discover/board community board" },
  "ui:you":                            { enabledIn: ["local", "beta", "production"], description: "/you account page (mobile tab bar)" },
  "api:board":                         { enabledIn: ["local", "beta", "production"], description: "board tRPC router" },
  "api:creators":                      { enabledIn: ["local", "beta", "production"], description: "creators tRPC router (waitlist signups); off also hides the waitlist buttons" },
  "integration:redis:creators":        { enabledIn: ["local", "beta", "production"], description: "Redis — creator waitlist rate limit" },
  "integration:redis:board":           { enabledIn: ["local", "beta", "production"], description: "Redis caching — board topics list" },
  "integration:anthropic:moderation":  { enabledIn: ["local", "beta", "production"], description: "Claude Haiku — board post/comment moderation classifier" },
} as const;

// Called lazily inside isEnabled() — never at module load time.
// Works in Edge runtime, Node.js server, and browser (NEXT_PUBLIC_ is inlined at build time).
function getAppEnv(): AppEnv {
  const env = process.env.NEXT_PUBLIC_APP_ENV;
  if (env === "beta" || env === "production") return env;
  return "local";
}

/** Returns true if the flag is enabled in the current environment. */
export function isEnabled(flag: FlagName): boolean {
  return FLAGS_CONFIG[flag]?.enabledIn.includes(getAppEnv()) ?? false;
}

/** Returns all flag names currently enabled. Useful for debugging. */
export function getEnabledFlags(): FlagName[] {
  const env = getAppEnv();
  return (Object.keys(FLAGS_CONFIG) as FlagName[]).filter(
    (flag) => FLAGS_CONFIG[flag].enabledIn.includes(env),
  );
}
