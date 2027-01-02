# Covelo — Design System & Codebase Guide

## General
Talk like a caveman - no emotion, greetings, formalities,
Be straight forward and quick to the point

## Design System

### Typography
- **Font family**: Geist Sans (`var(--font-geist-sans)`) — loaded via `next/font/google` in `app/layout.tsx`
- **Mono font**: Geist Mono — used for tabular numbers (points, prices)
- **Scale**: standard Tailwind `text-*` scale; display headings use `text-xl`–`text-2xl font-bold`
- **Labels**: `text-[10px] font-semibold uppercase tracking-widest` — used for field labels throughout
- **Trailing period**: reserved for the `covelo.` wordmark only (`NavBar`, `Footer`, home hero) — `covelo<span className="text-gph-accent-green">.</span>`. Never add a decorative trailing period to page headings or other text ("Discover", "All offers", "The board", "Bring your audience to covelo")

### Color Tokens (`app/globals.css`)

#### Brand Navy — dark surfaces, badges, bottom bars
| Token | Hex | Usage |
|---|---|---|
| `cv-navy-900` | `#0D1B2A` | Hotel card bottom bar, BEST VALUE badge, active card bg |
| `cv-navy-800` | `#1B2D42` | Secondary dark surfaces |
| `cv-navy-50` | `#EEF6FB` | Very light navy tint |

#### Lime — value indicators, primary CTAs
| Token | Hex | Usage |
|---|---|---|
| `cv-lime-500` | `#84CC16` | Points text in bottom bar, Compare portals button, ABOVE FACE label |
| `cv-lime-400` | `#A3E635` | Hover state for lime CTA |
| `cv-lime-700` | `#4D7C0F` | Dark lime for text on light bg |

#### Green — ratings, savings confirmation
| Token | Hex | Usage |
|---|---|---|
| `cv-green-500` | `#22C55E` | Review score label ("Excellent", "Very Good") |
| `cv-green-700` | `#3F8F4E` | RedemptionTable "Great" tier badge |
| `cv-green-800` | `#2D7A3A` | RedemptionTable "Excellent" tier badge |

#### Blue (legacy dark mode palette)
| Token | Hex | Usage |
|---|---|---|
| `cv-blue-950` | `#0D1B2A` | Dark mode page background |
| `cv-blue-900` | `#1B3A5C` | Dark mode surface (cards, sidebar) |
| `cv-blue-600` | `#1F6FBF` | Dark mode CTA button, active nav |
| `cv-blue-400` | `#4A9ED6` | Dark mode muted text, icons |
| `cv-blue-300` | `#85BFE8` | Dark mode primary text |

#### Amber — transfer hacks
| Token | Hex | Usage |
|---|---|---|
| `cv-amber-400` | `#F5A623` | Transfer dot indicator, amber text |
| `cv-amber-900` | `#6B3500` | Dark amber bg for transfer section |

### Buttons (`components/ui/button.ts`)

One module owns every button. `btn(variant, size, extra)` returns a class string — works on `<button>`, `<a>`, `<Link>`. Colors are the theme-reactive `gph-*` tokens, so **never `isDark`-branch a button and never hand-roll button colors**. Layout-only classes (`w-full`, `ml-auto`, `shrink-0`) go in `extra`.

| Variant | Use |
|---|---|
| `primary` | Default neutral CTA (board, Discover, admin save, auth) |
| `accent` | Green CTA — Sign in, avatar, best-choice "View deal", onboarding. One per view |
| `value` | Points-value CTA — Compare, View details, Add to trip (ink in light, lime in dark) |
| `secondary` | Bordered alternative action (Back, Google sign-in, Edit) |
| `danger` | Destructive / sign out |
| `quiet` | Icon + label action under a post or comment |
| `link` | Inline text button |

Sizes: `md` (`min-h-11`), `lg` (`min-h-12`, full-width on mobile), `icon` (44×44). There is no size under 44px. Disabled styles cover both `disabled` and `aria-disabled`. Chips, tabs, segmented toggles and pagination page numbers are **not** buttons in this system and keep their own selected-state styles. `FIELD`/`LABEL` live in `components/ui/field.ts`.

### Shell theme (NavBar / Footer / AppShell)

The shared chrome around every page (nav bar, footer, search-form header, sidebar) uses the
Discover/Offers graphite (`gph-*`) tokens, with a **green accent** in place of Discover's own
black/white "action" color. These tokens are CSS-reactive (see Conventions below) — one class
name resolves to the right color in both themes, no `isDark` ternary needed. Import the
constant `gphTheme` object from `lib/discover/theme.ts` rather than hardcoding these classes.

| Token | Light value | Dark value | Usage |
|---|---|---|---|
| `bg-gph-bg` | `#F5F5F4` | `#0A0A0B` | Page background (`AppShell`) |
| `bg-gph-card` | `#FFFFFF` | `#161618` | Nav/footer/sidebar surface |
| `border-gph-line` | `#E3E3E1` | `#262629` | Nav/footer/sidebar border |
| `text-gph-ink` | `#0C0C0D` | `#F3F3F1` | Primary text (logo, headings) |
| `text-gph-muted` | `#5F6066` | `#8A8A90` | Secondary text, inactive nav links |
| `text-gph-accent-green` | `#2D7A3A` (cv-green-800) | `#7DC48A` (cv-green-400) | Green text accent (logo dot), ≥4.5:1 verified against `gph-bg` each side |

Green accent, filled elements (self-contained, same value regardless of theme):
- **Active nav link / avatar**: `bg-cv-green-800 text-white` (5.3:1 contrast)
- **Sign in / primary CTA**: `btn('accent')` from `components/ui/button.ts`

Individual page bodies (search forms, hotel/flight cards, admin tables) are **not** part of
this reskin and keep their existing per-page colors (`gray-*`, `cv-blue-*`, `cv-navy-*`, etc.)
unless a task explicitly says to migrate them too.

---

## Layout

### Desktop
```
┌─────────────────────────────────────────────────────────────────┐
│ covelo.  [Flights] [Hotels]                      [☀/☾] [NR]    │  ← nav
├──────────────────────────┬──────────────────────────────────────┤
│  Your Cards              │  [Location] [In] [Out] [Rooms] [→]  │  ← search strip
│  ─────────               ├──────────────────────────────────────┤
│  CHASE                   │  42 hotels in Philadelphia  Filter Sort│
│  [Sapphire Reserve    ]  │                                      │
│  [Sapphire Preferred ✓]  │  ┌────────────────────────────────┐  │
│  [Freedom Unlimited   ]  │  │ [img] Hotel Name      FROM·CASH│  │
│                          │  │       ★★★★ Excellent   $1,302 │  │
│  AMERICAN EXPRESS        │  │       Wi-Fi 24h Desk  $434/nt │  │
│  ...                     │  │ BEST PORTAL│REDEEM│ [Compare→]│  │
│                          │  └────────────────────────────────┘  │
│  BALANCE                 │                                      │
│  487,320                 │                                      │
│  ■ Chase UR  120,800     │                                      │
└──────────────────────────┴──────────────────────────────────────┘
```

### Mobile
- Nav: logo + links + theme toggle + avatar
- Collapsible "Your Cards" dropdown
- Collapsible search form (auto-collapses when results load)
- Hotel cards: full-width image on top, compact bottom bar

---

## Components

### `AppShell` (`components/layout/AppShell.tsx`)
Main layout shell used by all pages. Props:
- `header` — search form content (rendered as desktop strip / mobile accordion)
- `children` — results content
- `hasResults` — auto-collapses mobile search header when true

### `CardSelector` (`components/wallet/CardSelector.tsx`)
Sidebar card selector with:
- Cards grouped by issuer (Chase, Amex, Capital One, Bilt, Citi)
- Full-width row buttons with ✓ for selected cards
- "Edit →" opens inline balance editor per currency pool
- Balance summary (total points + ~dollar value at 1.25¢/pt estimate)

### `HotelCard` (`components/hotels/HotelCard.tsx`)
- Desktop: image left (w-44) + info + price | Mobile: image top
- "★ Best Value" badge overlay when cpp > 1.0
- Favorite (heart) button — UI only, no persistence
- Cash price only — **no redemption comparison.** Hotel pricing is per room type,
  so the comparison belongs to the room cards in `HotelDetailModal`, not the result card
- **No review score** — reviews appear only in `HotelDetailModal` (see Hotel reviews below)
- Clicking the photo or the name opens `HotelDetailModal`

### Discover sections (`components/layout/DiscoverMenu.tsx`)
`/` is the marketing homepage for signed-out visitors; signed-in users are sent on to `signedInHome()`, which is
`/discover`. Discover, Offers (`/offers`), The board (`/discover/board`) and Cards
(`/cards`) are one list, `DISCOVER_SECTIONS` in `lib/discover/sections.ts`; the desktop dropdown, its badge, the
phone top-bar menu and the bottom tab bar all read it. "Home" and "Offers" are menu names only; those pages keep the headings "Discover" and "All offers".

### Cards page (`/cards`, `components/cards/`)
Card guide backed by the `card_catalog` table (migration 040), edited in Admin → Cards (`AdminCardsTab`).
- Router `cards`: public `list` (cached 15 min, busted on save, never returns `updated_by`), admin `adminList` / `upsert`.
- `id` is a `CardId` when the points engine knows the card. Admins can add others; they show on the page but not in wallets or onboarding.
- `image_key` is a `CARD_IMAGES` key, null = placeholder. **Nothing on a card may suggest a stored card number.**
- Desktop (`DesktopCards`): opens with every card in the pile. A clicked card slides out from under the others and lands on the
  right as the front, its back turns out beside it, then features and offers rise in. Click it again to put it back.
- Phone, like Apple Wallet: a tapped card glides from its slot into `CardSheet`, between the nav and the tab bar, while the rest
  drop into a pile; Done, the pile or a swipe down (`hooks/useSwipeDismiss.ts`) sends it back. Tap flips it, then "More details"
  fades in and opens `CardDetailsPanel`, which fills the screen below the nav bar. Scroll tucks the stack (CSS sticky), pull-down fans it
  (`hooks/usePullToFan.ts`). All motion is off under reduced motion.
- Live offers are grouped by offer type (`lib/cards/offerGroups.ts`): transfer bonuses, then spending offers by `bonus_type`. Highest value first.
- Onboarding's picker (`onboardingCards()`) takes names and fees from the same table and still works without it.

### Creator waitlist (`components/creators/`)
`CreatorWaitlistButton` (home "What's next" card, Discover banner) opens `CreatorWaitlistDialog`: centered on desktop, bottom sheet on phones
(`Dialog` with `sheetOnPhone`). Choices, limits and checks live in `lib/creators/waitlist.ts`, shared with the router.
- `creators.joinWaitlist` is public, limited per network address, and writes `creator_waitlist` (migration 041) with the service role.
  Clients can't read the table; view signups in the Supabase dashboard. A repeat email gets the same answer and changes nothing.
- No email is sent yet. `api:creators` off hides both buttons.
- **Creator pay is not decided. Never say or imply how creators are paid.**

### Hotel reviews (`components/hotels/GoogleReviews.tsx`)
Reviews come **only from Google Places (New)** — Duffel's `review_score` / `review_count` /
`accommodation.reviews` are unattributed and not used anywhere. Flow: `places.hotelReviews`
→ `getHotelGoogleReviews` in `lib/places.ts`: free IDs-only Text Search (`lodging`, 300 m bias)
→ billed Place Details (Enterprise + Atmosphere, ~$25/1k). Rules:
- **Only the place ID is cached** (`cacheKeys.hotelGooglePlaceId`, 1 yr; `"none"` = no match).
  Google's terms forbid caching reviews/rating/count — never put them in Redis.
- **Fetch on scroll into view only**; the modal header reads the same query with `enabled: false`.
- A match >500 m from Duffel's coordinates is treated as a different hotel (cached `"none"`).
- Attribution is mandatory: author name/avatar/profile link, the official Google Maps logo
  (`assets/attribution/`, unmodified, 16–19px tall — not a styled "Google Maps" text), links to
  `reviewsUri`/review `googleMapsUri`, visit date, and "Summarized with Gemini" on the summary.
- Kill switch: `integration:google-places:reviews`.

### The board — jobs and rollout

Flags: `ui:board` (route gate in `proxy.ts`) and `api:board` (router). Both are on in `local`, `beta` and `production`. To pull the board from an environment, drop it from `enabledIn` in `lib/feature-flags.ts`. Moderation runs on every post and comment at creation; the Claude classifier fails open (`unscanned`) and there is deliberately no rescan job. Expired offer posts are hidden by `offer_expires_on` (migration 034) and soft-deleted by the daily purge job after a 7-day grace period.

Jobs (GitHub Actions, `.github/workflows/board-jobs.yml`, same env/secrets as `portal-data-sync.yml`):
- `npm run board:dormancy` — weekly (Mon 10:00 UTC). Active topics with no visible post for 60 days → dormant; a new post reactivates by trigger.
- `npm run board:purge-expired [-- --dry] [-- --days N]` — daily (11:00 UTC). Soft-deletes (`deleted_at`, like an author delete) offer posts whose offer ended more than N days ago (default 7); up to 500 per run. Not a hard delete: nothing cascades and rows can be restored by hand.
- `npm run board:backfill [-- --dry]` — one-off per environment. Creates covelo posts for live offers with `post_to_board = true` and no post. Run `--dry` first. Dispatch from Actions (`job: backfill-dry` / `backfill`) or locally.

Release order for a new environment: push migrations 025–037 (`npm run db:push:dev` for dev), confirm `SUPABASE_SECRET_KEY`, `ANTHROPIC_API_KEY` and the Upstash vars are set, run `backfill-dry` then `backfill`, then enable the two flags.

### Redemption comparison components
Renderings of the same `PointsResult`, chosen by how much room the surface has. All of
them rank through `hooks/useRankedViews.ts` (bonus lookup + rank + re-sort on displayed
cpp) so a card's "Best value" and the table's top row can never disagree:

| Component | Shape | Used by |
|---|---|---|
| `RedemptionTable` (`components/booking/RedemptionTable.tsx`) | Full ranked table — two featured rows, the rest behind a grouped-alternatives overlay, valuation footnote. Optional `booking` prop turns on View deal + per-row user reports | `CompareModal`, `SearchBoard` |
| `CompareModal` (`components/booking/CompareModal.tsx`) | Popup (bottom sheet on phones) wrapping `RedemptionTable` with the book & report flow | `FlightCard` "Compare →", `HotelDetailModal` room comparison popup |
| `FlightCard` best-value strip | Full-width footer: FROM cash + grey Best value box (top option, cpp, "Compare →") | `FlightCard` |
| `HotelBestRedemptionBar` (`components/hotels/HotelBestRedemptionBar.tsx`) | Compact vertical winner panel + Compare button | `HotelDetailModal` room cards |

### Book & report flow (`components/booking/`)
Inside `CompareModal`, a row's **View deal** opens `LeavingPanel` instead of navigating —
"You're leaving Covelo…", editable Cash / Points / dates (`QuoteFields`; Departure/Return for
flights, Check-in/Check-out for hotels) and an "I couldn't find this result" checkbox
(`NotFoundCheck`). **Submit result** opens the site in a new tab and files the whole form in one
go: same per-day cash and points as the quote → Matched (on any dates — total ÷ days, one-way = 1),
otherwise → Different, checkbox → Not found. The reports list shows prices per day (per night for stays). It is members-only —
signed out, the button is `aria-disabled` with a hover/focus tooltip explaining why.

Every submit returns to the table with that option's `ReportsList` open and a thank-you line.
Rows toggle their reports panel on click; only one is open at a time.

Reports live in Supabase `booking_reports` (migration 024) behind the `api:reports` router:
- `reports.list` reads the `booking_reports_feed` view — public, exposes `is_mine`, never `user_id`.
- `reports.submit` is signed-in only (`authedProcedure`), re-classifies server-side
  (`lib/reports/classify.ts`), throttles (one per option per 24 h, 5/hr), and inserts with the
  service role — clients hold no INSERT grant.
- Not cached: user-generated and must appear right after submit.
- Subject identity is wallet-independent: `flightSubjectKey` / `hotelSubjectKey` in
  `lib/reports/subject.ts`. A transfer option is matched to its reports with `sameProgram`
  (`reportsForOption`), never `OptionRowView.key` — that key carries a list index and issuer.

The grouped-alternatives overlay inside `RedemptionTable` is `absolute inset-0` over the
table's own box — it covers the table exactly rather than hanging off its trigger, so an
open popover never spills onto the next result card.

**One partner is one row, and every row names routes the user can actually take.**

A loyalty program is a partner of several issuers, so `calcTransferAlternatives` merges
them into one row. Merging is by **program identity**, not string equality — issuers spell
the same program differently ("British Airways Club" on Capital One vs "British Airways
Executive Club" on Chase), and an exact key produced two rows for one transfer, one marked
owned and one not. `sameProgram`/`clusterProgramNames` in `lib/points/programNames.ts`
compare brand tokens with loyalty scaffolding (club, executive, privilege, rewards, avios,
miles…) stripped; add to `PROGRAM_ALIASES` only when two names share no brand word at all.

`TransferResult.sourceIssuers` carries every issuer that reaches the program, owned first.
Ownership is an **issuer** property (one points pool per issuer); the ratio is a **card**
property (Chase pays 1:1 on Reserve, 4:3 on Preferred from 2026). Chips split accordingly:

| Chip | Rendered for | Style |
|---|---|---|
| One per owned **card** | Each card the user holds that reaches the partner, at its own ratio | Filled |
| One per unowned **issuer** | That issuer's best available rate; per-card breakdown in `title` | Dashed outline, no fill |

Colour is independent of ownership: green when that chip's issuer runs a live bonus, amber
below 0.99¢, neutral otherwise. The row reads "… via `<issuer>`" for one owned card,
"… via N cards" when several tie, and shows the "Not in your wallet" note only when **no**
chip is owned.

A bonus only counts when it sits on an issuer the user holds — use
`findBonusForEligibleCards`, not `findBonusForTransfer`, anywhere the bonus changes a
displayed rate.

**Ratios are free text.** The table stores strings like `"1,000:1,200 (Strata Elite/Premier/
Prestige) or 1,000:840 or 700 (other Citi ThankYou cards)"`. Always go through
`parseTransferRatio(raw, cardName)` in `lib/points/transferRatio.ts` — it picks the variant
matching that card, reads thousands separators, and returns a short `label` plus the
original `detail` for hover. Never regex a ratio inline. `TRANSFER_CPP`/`HOTEL_CPP` hold
partner-side values; `TransferResult.partnerCpp` keeps them unscaled so each chip restates
the rate at its own card's ratio.

---

## Data Flow

- **Points calc**: `hooks/usePointsCalc.ts` → `lib/points/calcPoints.ts`
- **Card selection**: `contexts/SelectedCardsContext.tsx` — also stores per-portal point balances
- **Theme**: `contexts/ThemeContext.tsx` — persisted to localStorage as `covelo_theme`, defaults to light
- **Hotel/flight price search**: off. `ui:search`/`ui:hotels`/`ui:flights` and `api:stays`/`api:flights` are disabled everywhere; Duffel and HotelBeds were removed and the routers are stubs awaiting a new price source
- **Trip planner hotels**: Places panel "Hotels" category (Google Places `lodging`); travellers add a hotel to a day and enter what they paid in the stop price field
- **Places autocomplete**: `components/inputs/LocationSearch.tsx` → tRPC `places.autocomplete` + `places.getLatLng`

---

## Conventions

- Tailwind v4 — no `tailwind.config.js`; theme tokens defined via `@theme inline` in `globals.css`
- All custom tokens use `cv-` prefix
- Dark/light theming via `isDark` boolean from `useTheme()` — no CSS `dark:` variant. Exception: the shared `gph-*` graphite tokens (`NavBar`/`Footer`/`AppShell`, Discover/Offers) are CSS-reactive — `ThemeContext` mirrors `isDark` onto `<html data-theme>`, and `app/globals.css` flips the token values via `:root[data-theme="dark"]`. Components import the constant `gphTheme` object from `lib/discover/theme.ts` (no `isDark` argument, no ternary) instead of branching manually.
- `any` types used intentionally for Duffel API responses (untyped SDK shapes)
- Max content width: `max-w-3xl` for hotel results

### Dropdown / Popover Interaction Pattern

All hover-triggered dropdowns follow this behavior:

| Trigger | Effect |
|---|---|
| Hover trigger button | Opens dropdown |
| Mouse-out (not pinned) | Closes dropdown |
| Click trigger button | Pins dropdown open — hover-out no longer closes it |
| Click trigger again | Unpins and closes |
| Click outside | Closes and unpins |
| Route change | Closes and unpins |

**Implementation rules:**

1. **Never use `mt-*` to space a dropdown from its trigger.** Margin creates a physical gap in the DOM — when the cursor crosses it, `onMouseLeave` fires on the wrapper and the dropdown closes before the user reaches it. Instead, position the panel flush (`top-full`) and use `pt-*` padding inside a transparent wrapper to create the visual gap:

```tsx
// ❌ Gap between button and panel causes premature close
<div className="absolute top-full left-0 mt-1.5 ...">

// ✅ Wrapper is flush; padding creates visual gap without breaking hover area
<div className="absolute top-full left-0 pt-1.5 z-50">
  <div className="rounded-xl border shadow-lg ...">
    {items}
  </div>
</div>
```

2. Use a single wrapper `div` with `onMouseEnter`/`onMouseLeave` covering **both** the trigger and the panel. This keeps the hover area continuous.

3. Track `pinned` state separately from `open` state. `onMouseLeave` checks `pinned` before closing:

```tsx
const [open, setOpen]     = useState(false);
const [pinned, setPinned] = useState(false);

function close() { setOpen(false); setPinned(false); }

// wrapper
onMouseEnter={() => setOpen(true)}
onMouseLeave={() => { if (!pinned) setOpen(false); }}

// trigger button
onClick={() => { if (pinned) { close(); } else { setPinned(true); setOpen(true); } }}
```

See `components/layout/NavBar.tsx` — Search dropdown — as the reference implementation.

### Modal / Popup Pattern (Non-Negotiable)

**Backdrop:** The full-page backdrop must be transparent — never a solid or heavily opaque overlay. Use `bg-black/30` or lighter with `backdrop-blur-sm` so the page content behind the modal remains visible.

```tsx
// ❌ Opaque backdrop hides the page — don't do this
<div className="fixed inset-0 bg-black/80">

// ✅ Transparent with blur — page stays readable behind it
<div className="fixed inset-0 bg-black/30 backdrop-blur-sm">
```

**Centering:** Modals must appear at the center of the **visible viewport**, not the center of the document. Always use `fixed` positioning (not `absolute`) with `inset-0 flex items-center justify-center` so the popup snaps to the middle of the window regardless of scroll position.

```tsx
// ❌ Absolute positioning scrolls with the page — popup may be off-screen
<div className="absolute inset-0 flex items-center justify-center">

// ✅ Fixed to the viewport — always centered in the window
<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
  <div className="rounded-xl p-8 shadow-xl ...">
    {children}
  </div>
</div>
```
# CLAUDE.md — Covelo Developer Instructions

You are a senior full-stack developer building **Covelo** (covelo.app), a consumer travel planning app that compares flight and hotel costs across Chase, Capital One, Amex, Bilt, and Citi travel portals in real time. The core value: one search, all five portals, points costs included.

---

## 🧠 Planning First

For any non-trivial task (new feature, refactor, bug with unclear root cause), **plan before coding**:

1. Write out your understanding of the problem
2. List the files/modules affected
3. Identify edge cases and testing requirements — if the task adds or changes any UI (component or page), list which Playwright e2e specs under `e2e/` will need to be added or updated
4. **If the task involves any API call, answer these caching questions before writing code:**
   - **Should this be cached?** — Is the response deterministic for a given input? Is it expensive (latency, cost, or rate-limited)? If yes to either, cache it.
   - **What is the right TTL?** — Pricing/availability: 15 min. Static metadata (hotel names, amenities, airline info): 24 hrs. User-specific data (balances, preferences): do not cache at the shared layer.
   - **What is the cache key?** — Must uniquely identify the query. Use a hash of the normalized input parameters (destination lat/lng, check-in, check-out, guests, source). Never include user identity in a shared cache key.
   - **What exactly gets cached?** — Cache the normalized, adapted response (post-adapter), not the raw API payload. Downstream consumers must be decoupled from source-specific response shapes.
   - **What should NOT be cached?** — Anything user-specific, real-time state (booking confirmations, live award availability), or anything containing PII.
5. Only then begin implementation

For simple, well-scoped tasks (typo fix, single-line change, adding a constant), skip straight to implementation.

---

## 🚩 Feature Flags & Cache Config

### Feature flags (non-negotiable)

Every new UI route and tRPC endpoint **must** be registered in `lib/feature-flags.ts` before it ships.

**New UI route checklist:**
1. Add a `"ui:<route>"` entry to `FLAGS_CONFIG` in `lib/feature-flags.ts` with `enabledIn` set appropriately
2. Add the route prefix to the `ROUTE_FLAGS` array in `proxy.ts`
3. Default all envs to enabled (`["local", "beta", "production"]`) unless intentionally gating the feature

**New tRPC endpoint checklist:**
1. Add an `"api:<router>"` entry to `FLAGS_CONFIG`
2. Use `flaggedProcedure("api:<router>")` instead of `publicProcedure` in the router file
3. If the endpoint calls an external API, also add an `"integration:<service>"` entry and check it inside the resolver before calling the API

**Naming conventions:**
- `"ui:<kebab-route>"` — page routes (`ui:hotels`, `ui:trip-planner`)
- `"api:<router-name>"` — tRPC routers (`api:stays`, `api:flights`)
- `"integration:<service>"` — external API calls (`integration:mapbox`, `integration:redis`)

**Environment mapping** (`NEXT_PUBLIC_APP_ENV`):
- `feature/*` branches → unset (defaults to `"local"`)
- `main` branch → `"beta"` (set as branch-scoped Preview var in Vercel)
- `production` branch → `"production"` (set in Vercel Production env)

### Cache config (non-negotiable)

Every Redis cache entry **must** have its key template and TTL defined in `lib/cache-config.ts` before writing any `redis.get`/`redis.set` call.

**Adding a new cached entry:**
1. Add a key builder to `cacheKeys` in `lib/cache-config.ts`
2. Add a TTL entry to `CACHE` using a named constant from `TTL`
3. Use `cacheKeys.<entry>(params)` and `CACHE.<entry>.ttl` at every call site — never raw strings or magic numbers

**`integration:redis` flag:**
Every Redis call must short-circuit when `isEnabled("integration:redis")` is false. Use the `cacheGet`/`cacheSet` helpers in `server/routers/stays.ts` as the reference pattern for routers, and the inline `if (isEnabled("integration:redis"))` guard pattern in `lib/places.ts` for lib functions.

---

## 🔧 Terminal & Shell

The shell is **zsh**. Source `.zshrc` before running commands when in doubt:

```bash
source ~/.zshrc
```

Avoid relying on aliases that may not be loaded. Prefer explicit paths over short commands when a command fails unexpectedly. If `ls` or other basics behave unexpectedly, prepend `source ~/.zshrc &&` to your command.

Prefer:
```bash
ls -la ./src/components
```
over bare `ls` when diagnosing path issues.

---

## 📁 Project Structure Conventions

- `src/app/` — Next.js App Router pages and layouts
- `src/components/` — Shared UI components
- `src/lib/` — Business logic (points engine, adapters, utils)
- `src/lib/points/` — `calcPoints.ts`, `transferPartners.ts`
- `src/types/` — Canonical TypeScript types (`inventory.ts`, etc.)
- `src/server/` — tRPC routers and server-only logic
- `supabaseAdmin.ts` — **Server-only. Never import from `/app` or `/components`.**

---

## 🔐 Security Rules (Non-Negotiable)

- `SUPABASE_SERVICE_ROLE_KEY` must **never** be committed or used client-side
- `supabaseAdmin.ts` is server-only — enforce at the import level
- `.env.local` must be in `.gitignore` before the first commit
- All Supabase tables must have RLS enabled
- **Never read `.env` files** (`.env`, `.env.local`, `.env.production`, `.env.*`). Do not open, cat, or inspect them under any circumstance. Reference variable names only from documentation or existing code that already uses them.

---

## ✅ Commit Guidelines

Commits are **manual** — Claude will remind you when a logical commit point is reached.

### When to commit
Claude will prompt: `💾 Good commit point —` followed by a suggested message when:
- A feature or sub-feature is working end-to-end
- A test suite passes for a new module
- A refactor is complete and types check clean
- A bug is fixed and verified
- A new component is complete and visually verified

**Every task runs exactly two gates: `npm run lint -- --fix` then `npm run build`.** Nothing else is automatic. Run the autofix first, re-check `git diff` to confirm the fixes are sane, then build. Vercel runs `npm run build` on every push, so a broken build kills the branch in production — that is why this one is unconditional. Common failure modes: missing npm dependencies (not in `package.json`), `useSearchParams()` without a `<Suspense>` wrapper, TypeScript errors, and unresolved imports. `eslint.config.mjs` ignores `coverage/**` and `playwright-report/**`, so linting unscoped across the repo is safe.

Everything else runs **only when the change reaches it**, and the narrowest form is the right one:

| Run | When |
|---|---|
| `npx tsc --noEmit` | Types changed in a way the build might not surface (shared interfaces, generics) |
| `npx vitest run <file>` | The task touched the module under test — the single file, not the suite |
| `npx vitest run` | A shared type or `lib/points/*` primitive changed, where the blast radius is real |
| `npm run test:e2e -- e2e/<route>/` | The task changed that route's UI |
| `npm run test:e2e` | Only before a release, or when the change is cross-route (layout, providers, auth) |
| `npm audit --audit-level=high` | `package.json` changed, or before a release — not for code-only work |

Don't run the full unit suite, full e2e, or an audit "to be safe" on a typo fix or a scoped component change; say which gates you ran and why the others didn't apply.

### Supabase migrations (dev database)

Any commit that adds a new `.sql` file under `supabase/` (migrations) must also be applied to the **dev** database before the commit point is called done:

1. `npm run db:push:dev -- --dry` — review the pending list; only the new file(s) should appear
2. `npm run db:push:dev` — pushes to covelo-dev only (script is hard-wired to the dev project)
3. Apply to the local DB too when testing locally: `npx supabase migration up --local`

Say in the commit-point message that the migration was pushed to dev. Never push to beta or production from here; those follow the branch/release flow.

### Commit size
Keep commits **small and focused**. One logical change per commit. Avoid bundling unrelated changes.

### Commit message format
```
type(scope): short description

Optional: one-line body if context is non-obvious
```

**Types:** `feat`, `fix`, `refactor`, `test`, `chore`, `style`, `docs`

**Examples:**
```
feat(points): add calcEffectiveTransferCost() for bonus ratios
fix(auth): handle null avatar_url from Google OAuth
test(hotels): add Vitest unit tests for Duffel adapter normalization
chore(deps): upgrade @duffel/api to latest
```

---

## 🧪 Testing Requirements

### Unit tests are mandatory after every non-trivial task

After adding or changing any function in `lib/`, `server/routers/`, or `hooks/`, add or update tests in `__tests__/` before considering the task done. Run the file you touched — `npx vitest run __tests__/<file>.test.ts` — not the whole suite; reach for `npx vitest run` only when a shared type or points primitive changed.

**New or changed UI (component or page) requires a Playwright e2e test before the task is considered done.** Add or update a spec under `e2e/<route>/`, following the patterns in `e2e/utils/admin-helpers.ts` (reuse existing helpers, extend them, or add new ones there rather than duplicating logic inline). Run `npm run test:e2e -- e2e/<route>/` and confirm it passes. Pure `lib/`/`server/routers/`/`hooks/` changes with no UI surface keep the unit-test-only rule above — e2e is not required for those.

### Unit / Integration (Jest + ts-jest)
- All `lib/` modules require Jest unit tests in `__tests__/`
- Points engine (`calcPoints.ts`, `transferPartners.ts`) requires 10+ test cases covering edge cases (Amex hotel/flight split, deduplication, transfer partner math)
- tRPC routers (offers, reports) are tested by mocking `@/lib/supabase/server`, `@/lib/redis`, and `@/lib/feature-flags` — no live API calls
- Run the touched spec while working; the full suite is a release gate, not a per-task one

### E2E (Playwright)
- Critical user flows and admin operations require Playwright tests
- **Desktop only** — Mobile Chrome is excluded for now; do not add mobile projects to `playwright.config.ts`
- axe-core accessibility assertions must pass in every E2E test (`results.violations` must be empty)
- Auth: `PLAYWRIGHT_ADMIN_EMAIL` and `PLAYWRIGHT_ADMIN_PASSWORD` must be set in `.env` or `.env.local`; run `npx playwright install` once to download browsers
- Auth is handled by `e2e/global-setup.ts` (runs before all tests, including in `--ui` mode) — do not add a `setup` project to `playwright.config.ts`

**Folder structure** — one folder per app route:
```
e2e/
  global-setup.ts       ← auth (runs before all tests)
  utils/
    admin-helpers.ts    ← shared helpers (createTransferBonus, etc.)
  home/
    home.spec.ts
  offers/
    offers-page.spec.ts ← general page tests (load, a11y, filters)
    offers-admin.spec.ts ← admin CRUD flows (create, edit, deactivate)
  flights/              ← add when flights E2E tests are written
  hotels/               ← add when hotels E2E tests are written
```

**Run commands:**
```bash
npm run test:e2e                              # all tests, headless
npm run test:e2e:ui                           # interactive UI mode
npm run test:e2e -- e2e/offers/              # one folder
npm run test:e2e -- --grep "offers"          # by name pattern
```

### CI Gates (block merge if failing)
- TypeScript: `tsc --noEmit` with `strict: true`
- Jest unit tests
- Lighthouse performance ≥ 85, accessibility ≥ 90
- axe-core: zero violations
- Bundle size: main JS < 200KB gzipped

---

## 🏗️ Architecture Principles

- **Adapter pattern** for all inventory sources — new sources plug in without touching upstream code
- **Points pricing is in-house only** — no external API provides loyalty redemption costs; maintain `calcPoints.ts`
- **Deep links are search-level only** — never hardcode session UUIDs (e.g. Capital One's Hopper-generated `expandedFlight` IDs); they are not portable
- **Cache at the query level** — Duffel bundles photos into search responses; a 15-min TTL Redis cache keyed by query hash covers both pricing and images
- **`supabaseAdmin` is server-only** — enforce at architecture level, not just convention

---

## 🌐 Environment Setup

Three environments, each with isolated Supabase + Upstash Redis instances:

| Branch | Environment | Vercel Target |
|--------|-------------|---------------|
| `feature/*` | dev | Preview |
| `main` | staging | Preview (main) |
| `production` | prod | Production |

Env vars are branch-scoped in Vercel. Never share service keys across environments.

---

## 🎨 Brand & Design Tokens

- **Fonts:** DM Sans (UI), DM Mono (points figures), DM Serif Display italic (wordmark)
- **Colors:**
  - Blue `#1F6FBF` — navigation / primary actions
  - Green `#2D7A3A` — savings / best value
  - Amber `#F5A623` / `#B35C00` — transfer hacks / bonuses
- Use Tailwind core utility classes only (no custom config classes in artifacts)

### 🌗 Light & Dark Mode Visibility (Non-Negotiable)

Every UI element must be legible in **both** light and dark mode. Always pair a `text-*` class with a `dark:text-*` counterpart, and verify background/foreground contrast in both themes before considering a component done.

**Hard rules:**
- Never use `text-white` without ensuring the background is dark in light mode (`bg-gray-800`, `bg-blue-600`, etc.)
- Never use `text-gray-900` or `text-black` on dark backgrounds without a `dark:text-white` or `dark:text-gray-100` override
- Never use low-contrast color combinations — minimum WCAG AA contrast ratio (4.5:1 for body text, 3:1 for large text)
- Icon-only buttons must have visible contrast in both modes; don't rely solely on opacity

**Common failure patterns to avoid:**
```tsx
// ❌ White text on light background
<p className="text-white">Total savings</p>

// ✅ Correct
<p className="text-gray-900 dark:text-white">Total savings</p>

// ❌ Dark text invisible in dark mode
<span className="text-gray-800">Points needed</span>

// ✅ Correct
<span className="text-gray-800 dark:text-gray-100">Points needed</span>
```

**Verify dark mode manually in the browser** for every new component before considering it done — toggle the theme switch and check contrast in both modes. Treat dark mode contrast failures as blocking bugs, not cosmetic issues.

### 📱 Mobile & Web Usability (Non-Negotiable)

Covelo is a consumer app — assume users are on their phone while at the airport or planning a trip on their laptop. Every feature must be fully usable on both. "Works on desktop" is not done.

**Planning requirement:** For any UI feature, explicitly decide before coding:
- What is the mobile interaction pattern? (bottom sheet, swipe, tap target size)
- What is the desktop interaction pattern? (hover state, sidebar panel, keyboard nav)
- Are they meaningfully different enough to warrant separate layouts, or can responsive Tailwind classes handle it?

**Hard rules:**
- All tap targets must be at least **44×44px** (Apple HIG / WCAG minimum) — use `min-h-11 min-w-11` in Tailwind
- No hover-only interactions — anything triggered by `hover:` must have an equivalent tap/focus interaction on mobile
- Filters, drawers, and detail panels use **bottom sheets on mobile**, **side panels or modals on desktop**
- Date pickers and input fields must use mobile-native inputs where appropriate (`type="date"`, `inputMode="numeric"`) to avoid forcing users through desktop-style calendar widgets on small screens
- Horizontal scroll is acceptable for card rows (portal comparison, search result tabs) — use `overflow-x-auto` with `-webkit-overflow-scrolling: touch` and visible scroll affordance
- No fixed-width layouts — all containers must be fluid with max-width caps for desktop

**Responsive layout conventions:**
```tsx
// Mobile-first, expand for desktop
<div className="flex flex-col gap-4 md:flex-row md:gap-6">

// Bottom sheet on mobile, sidebar on desktop
<aside className="fixed bottom-0 inset-x-0 md:static md:w-80">

// Full-width on mobile, constrained on desktop
<main className="w-full max-w-5xl mx-auto px-4 md:px-8">
```

**Verify at a 375px mobile viewport** (browser devtools, or a Playwright `page.setViewportSize`) alongside desktop for every new component. Lighthouse CI runs against both mobile and desktop profiles — both must meet the performance and accessibility thresholds.

---

## 📦 Key Dependencies

```
@supabase/supabase-js + @supabase/ssr
@upstash/redis
@trpc/server + @trpc/client
@tanstack/react-query
zod
```

---

## 🚫 What Claude Should Not Do

- Import `supabaseAdmin` from any client-side file
- Hardcode portal session UUIDs or booking-specific identifiers in deep links
- Rename Posthog event names after they've been defined (the event taxonomy is the schema)
- Add heavy dependencies without checking bundle size impact
- Skip tests to "come back later"
- Make large, multi-concern commits
- **Read any `.env` file** — not `.env`, `.env.local`, `.env.production`, or any variant
- **Write UI with single-mode contrast** — every text/background color pair must be verified in both light and dark mode
- **Build desktop-only UI** — every feature must be planned and tested for mobile interaction patterns before it is considered done

<!-- headroom:learn:start -->
## Headroom Learned Patterns
*Auto-generated by `headroom learn` on 2026-07-05 — do not edit manually*

### Known Paths
*~8,000 tokens/session saved*
- Auth callback handler: `app/auth/callback/route.ts` — `app/auth/callback` is a directory, not a file
- `app/onboarding` is also a directory (contains `page.tsx`) — do not `Read` the directory path directly, it raises `EISDIR`
- tRPC client: `lib/trpc-client.ts`; tRPC API route: `app/api/trpc/[trpc]/route.ts`; server routers: `server/routers/` (`_app.ts`, `stays.ts`, `flights.ts`, `places.ts`, `offers.ts`)
- Offers admin components live under `components/offers/admin/` (not `components/offers/`): `AdminOfferEditor.tsx`, `AdminAdEditor.tsx`, `AdminAdsTable.tsx`, `AdminOffersTable.tsx`, `OffersAdminShell.tsx`
- Supabase clients: `lib/supabase/client.ts`, `lib/supabase/server.ts`, `lib/supabase/admin.ts`; migrations at `supabase/migrations/`
- Card images: `assets/cards/*.{avif,png}` only — there are NO `.webp` files. Always import card images via the `CARD_IMAGES` map in `lib/cardImages.ts`, never hardcode paths like `@/assets/cards/bilt_blue.webp` — `app/onboarding/page.tsx` has repeatedly broken the production build this way (recurring "Module not found" errors across multiple sessions)

### Large Files
*~6,000 tokens/session saved*
- `app/trip-planner/[id]/page.tsx` (~78 KB) — use `grep -n` or offset reads; avoid full reads
- `components/hotels/HotelDetailModal.tsx` (~52 KB) — targeted grep preferred; full reads are very expensive
- `app/trip-planner/page.tsx` (~38 KB), `components/booking/RedemptionTable.tsx` (~28 KB), `lib/points/transferPartners.ts` (~22 KB) — grep before reading
- `e2e/offers/offers-admin.spec.ts` (~17-30 KB) and `e2e/utils/admin-helpers.ts` (~7-14 KB) are hot files edited nearly every session — read the exact section first (`grep -n "test('"` to find line numbers) since ambiguous `Edit` calls on these files frequently fail with "String to replace not found" or "Found N matches"

### Project Structure
*~5,000 tokens/session saved*
- **No `src/` directory exists.** All source lives at root-level: `app/`, `components/`, `lib/`, `server/`, `contexts/`, `hooks/`, `supabase/`, `assets/`, `__tests__/`, `e2e/`. This trips up nearly every fresh Explore/general-purpose subagent whose prompt references `src/app`, `src/components`, or `src/lib` — when writing subagent prompts for this repo, explicitly state paths are at repo root, not under `src/`.
- **Use `proxy.ts` (not `middleware.ts`)** for route guards — `middleware.ts` is deprecated in this Next.js version; the project uses `proxy.ts` at the repo root

### Commands
*~2,000 tokens/session saved*
- **Build:** `npm run build`
- **Type check:** `npx tsc --noEmit` — do NOT use `node_modules/.bin/tsc`; it does not exist in this project and throws exit 127
- **Unit tests:** `npm run test` (Vitest, not Jest — Jest was removed)
- **Dev server:** port 3000 by default; use `--port 3001` if already occupied

### Testing Infrastructure
*~2,000 tokens/session saved*
- **Unit tests:** Vitest (migrated from Jest); config at `vitest.config.ts`; setup at `__tests__/setup.ts`; MSW mocks at `__tests__/mocks/`
- **E2E:** Playwright; config at `playwright.config.ts`; specs under `e2e/`; auth state at `e2e/.auth/`

### Known Warnings (Safe to Ignore)
*~1,500 tokens/session saved*
- Turbopack emits `AVIF image not supported` for every `.avif` in `assets/cards/` — build still succeeds; do not attempt to fix unless explicitly asked
- Vitest warns about `vite-tsconfig-paths` plugin detected — tests still pass; the plugin was intentionally removed from `vitest.config.ts`

<!-- headroom:learn:end -->

## Module Dependency Map

`DEPS.md` at repo root holds the reverse import map (`target << importers`) for all source files. It is regenerated automatically at session start by a SessionStart hook running `node scripts/dep-graph.mjs` — always fresh, never run the script manually. **Before editing any shared file (`lib/`, `contexts/`, `hooks/`, or any component), grep `DEPS.md` for the file path to get its exact importer list (blast radius) — do not read the whole file and do not grep the repo for imports.**
