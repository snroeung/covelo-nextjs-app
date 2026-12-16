'use client';

import { btn } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { TRIP_ASSETS } from '@/lib/tripAssets';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTheme } from '@/contexts/ThemeContext';
import { AffiliateAdSpot } from '@/components/offers/AffiliateAdSpot';
import { NavBar } from '@/components/layout/NavBar';
import { useTrips } from '@/hooks/useTrips';
import { useBookmarks } from '@/hooks/useBookmarks';
import { stayPhaseForDay } from '@/lib/bookmarks';
import { FlightCard } from '@/components/flights/FlightCard';
import { HotelCard } from '@/components/hotels/HotelCard';
import { MapHotelCard } from '@/components/hotels/MapHotelCard';
import { GeoMap, type GeoPin, type PinCardActions, type RouteStop, type RouteGeometry, type HotelMarker } from '@/components/hotels/GeoMap';
import { HotelDetailModal } from '@/components/hotels/HotelDetailModal';
import { TravelPill } from '@/components/trips/TravelPill';
import { NearbyPlaceCard } from '@/components/trips/NearbyPlaceCard';
import type { NearbyCategory, NearbyPlace } from '@/lib/places';
import { HotelsLoading } from '@/components/ui/loading/HotelsLoading';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { LocationSearch, type SelectedPlace } from '@/components/inputs/LocationSearch';
import type { GuestsValue } from '@/components/inputs/GuestsDropdown';
import type { Trip, TripTravelers } from '@/lib/trips';
import { isTripArchived, isOnDay } from '@/lib/trips';
import { trpc } from '@/lib/trpc-client';
import { useToday } from '@/hooks/useToday';
import { laterDate } from '@/lib/dates';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatDateRange(start: string, end: string): string {
  const fmt = (s: string) =>
    new Date(s + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  return `${fmt(start)} – ${fmt(end)}`;
}

function nightsBetween(start: string, end: string): number {
  return Math.round(
    (new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) /
      (1000 * 60 * 60 * 24),
  );
}

function tripDays(start: string, end: string): string[] {
  const days: string[] = [];
  const cur = new Date(start + 'T00:00:00');
  const last = new Date(end + 'T00:00:00');
  while (cur <= last) {
    days.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

function formatDayLabel(dateStr: string): string {
  return new Date(dateStr + 'T00:00:00').toLocaleDateString([], {
    weekday: 'long', month: 'short', day: 'numeric',
  });
}

function parseDayParts(dateStr: string) {
  const d = new Date(dateStr + 'T00:00:00');
  return {
    num: String(d.getDate()),
    day: d.toLocaleDateString([], { weekday: 'short' }).toUpperCase(),
    month: d.toLocaleDateString([], { month: 'short' }).toUpperCase(),
  };
}

function getActivityTag(name: string): string {
  const n = name.toLowerCase();
  if (/café|cafe|coffee|restaurant|bistro|food|eat|dining|bakery|kitchen|brasserie/.test(n)) return 'FOOD';
  if (/bar|pub|cocktail|drink|brewery|winery|lounge|taproom/.test(n)) return 'DRINK';
  if (/airport|flight|transfer|train|bus|station|transit|taxi|ferry/.test(n)) return 'TRAVEL';
  return 'PLACE';
}

function getActivityTagCls(name: string, isDark: boolean): string {
  const tag = getActivityTag(name);
  if (tag === 'FOOD')   return isDark ? 'bg-amber-950/60 text-amber-400'  : 'bg-amber-50 text-amber-700';
  if (tag === 'DRINK')  return isDark ? 'bg-purple-950/60 text-purple-400' : 'bg-purple-50 text-purple-700';
  if (tag === 'TRAVEL') return isDark ? 'bg-sky-950/60 text-sky-400'       : 'bg-sky-50 text-sky-600';
  return isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-gray-100 text-gray-700';
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const PencilIcon = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round"
      d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 112.828 2.828L11.828 15.828a4 4 0 01-1.414.828l-3 1 1-3a4 4 0 01.828-1.414z" />
  </svg>
);

function SectionHead({
  label, title, right, isDark,
}: { label: string; title: string; right?: React.ReactNode; isDark: boolean }) {
  return (
    <div
      className={`flex items-end justify-between px-6 pt-10 pb-5 border-t ${
        isDark ? 'border-gph-dark-line bg-gph-dark-card' : 'border-gray-200 bg-white'
      }`}
    >
      <div>
        <p className={`text-[10px] font-mono font-bold uppercase tracking-[0.12em] mb-2 ${
          isDark ? 'text-gph-dark-muted' : 'text-gray-500'
        }`}>{label}</p>
        <h2 className={`text-[28px] leading-none font-black tracking-tight ${
          isDark ? 'text-gph-dark-ink' : 'text-gray-900'
        }`}>
          {title}
        </h2>
      </div>
      {right}
    </div>
  );
}

function BookedToggle({ booked, onClick, isDark }: { booked: boolean; onClick: () => void; isDark: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-[10px] font-mono font-black uppercase tracking-[0.08em] transition-colors ${
        booked
          ? 'bg-cv-green-800 text-white border border-cv-green-800'
          : isDark
            ? 'text-gph-dark-ink border border-gph-dark-line hover:bg-gph-dark-linesoft'
            : 'text-gray-900 border border-gray-300 hover:bg-gray-50'
      }`}
    >
      <span className={`w-3.5 h-3.5 rounded-sm flex items-center justify-center shrink-0 ${
        booked
          ? 'bg-white'
          : isDark ? 'border border-gph-dark-muted' : 'border border-gray-400'
      }`}>
        {booked && (
          <svg className="w-2 h-2" viewBox="0 0 8 8" fill="none">
            <path d="M1.5 4L3 5.5L6.5 2" stroke="#2D7A3A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
      </span>
      {booked ? 'Booked' : 'Mark booked'}
    </button>
  );
}

function Stepper({
  label, sub, value, min = 0, max = 20, onChange, isDark,
}: {
  label: string; sub: string; value: number; min?: number; max?: number;
  onChange: (v: number) => void; isDark: boolean;
}) {
  const btnBase = 'w-7 h-7 rounded-full border text-sm font-semibold flex items-center justify-center transition-colors';
  const btnActive = isDark
    ? 'border-gph-dark-line text-gph-dark-ink hover:bg-gph-dark-linesoft'
    : 'border-gray-400 text-gray-700 hover:bg-gray-50';
  const btnDisabled = isDark
    ? 'border-gph-dark-line text-gph-dark-muted cursor-not-allowed opacity-30'
    : 'border-gray-200 text-gray-300 cursor-not-allowed';
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div>
        <p className={`text-sm font-medium ${isDark ? 'text-gph-dark-ink' : 'text-gray-900'}`}>{label}</p>
        <p className={`text-xs ${isDark ? 'text-gph-dark-muted' : 'text-gray-500'}`}>{sub}</p>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => onChange(value - 1)} disabled={value <= min}
          className={`${btnBase} ${value <= min ? btnDisabled : btnActive}`}>−</button>
        <span className={`w-4 text-center text-sm font-semibold ${isDark ? 'text-gph-dark-ink' : 'text-gray-900'}`}>{value}</span>
        <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max}
          className={`${btnBase} ${value >= max ? btnDisabled : btnActive}`}>+</button>
      </div>
    </div>
  );
}

function PlaceholderSection({ label, description, isDark }: { label: string; description: string; isDark: boolean }) {
  return (
    <div className={`px-6 py-10 ${isDark ? 'bg-gph-dark-card' : 'bg-white'}`}>
      <div className={`rounded-xl border-2 border-dashed flex flex-col items-center justify-center py-14 gap-3 ${
        isDark ? 'border-gph-dark-line' : 'border-gray-200'
      }`}>
        <span className={`text-[10px] font-mono font-bold uppercase tracking-[0.12em] px-2.5 py-1 rounded ${
          isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-gray-100 text-gray-700'
        }`}>Coming soon</span>
        <p className={`text-sm font-semibold ${isDark ? 'text-gph-dark-ink' : 'text-gray-700'}`}>{label}</p>
        <p className={`text-xs text-center max-w-xs ${isDark ? 'text-gph-dark-muted' : 'text-gray-600'}`}>{description}</p>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type EditField = 'title' | 'destination' | 'dates' | 'travelers' | null;
type SectionId = 'overview' | 'itinerary' | 'flights' | 'hotels' | 'budget' | 'notes';

export default function TripDetailPage() {
  const { isDark } = useTheme();
  const params = useParams();
  const { trips, updateTrip, addActivity, patchActivity, removeActivity,
    scheduleActivityFromPool, removeActivityFromDay, patchItineraryActivity,
    reorderActivityInDay, moveActivityToDay } = useTrips();
  const tripId = params.id as string;
  const { flights, hotels, add: addBookmark, remove: removeBookmark, update: updateBookmark } = useBookmarks(tripId);
  const trip: Trip | undefined = trips.find((t) => t.id === tripId);

  // Map expanded overlay
  const [mapExpanded, setMapExpanded] = useState(false);

  // ── Hotels on the map — searched for the destination area, shown as pins
  //    alongside the place pins on both the inline and expanded maps. ────────
  type HotelSearchVars = {
    latitude: number; longitude: number; radius: number;
    checkInDate: string; checkOutDate: string; rooms: number;
    guests: ({ type: 'adult' } | { type: 'child'; age: number })[];
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [hotelDetail, setHotelDetail] = useState<any | null>(null);
  // The hotel hovered/selected in the results panel — emphasised on the map.
  const [highlightedHotelId, setHighlightedHotelId] = useState<string | null>(null);

  // Guests derived from the trip's travellers — shared by every hotel search.
  const hotelGuests: HotelSearchVars['guests'] = useMemo(() => [
    ...Array.from({ length: Math.max(1, trip?.travelers.adults ?? 1) }, () => ({ type: 'adult' as const })),
    ...Array.from({ length: trip?.travelers.children ?? 0 }, () => ({ type: 'child' as const, age: 8 })),
  ], [trip?.travelers.adults, trip?.travelers.children]);

  // The destination-area search runs first; once the user pans/zooms the map the
  // viewport search takes over so results follow the window they're looking at.
  const destinationSearch: HotelSearchVars | null = useMemo(() => {
    if (!trip || trip.destination_lat == null || trip.destination_lng == null) return null;
    return {
      latitude: trip.destination_lat, longitude: trip.destination_lng, radius: 5,
      checkInDate: trip.start_date, checkOutDate: trip.end_date, rooms: 1, guests: hotelGuests,
    };
    // Keyed on the specific trip fields used, not the trip object (unstable reference).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip?.destination_lat, trip?.destination_lng, trip?.start_date, trip?.end_date, hotelGuests]);

  // Hotel search on the map is opt-in — it hits the (billed) stays search, so it stays off until asked.
  const [hotelSearchOn, setHotelSearchOn] = useState(false);
  const [viewportSearch, setViewportSearch] = useState<HotelSearchVars | null>(null);
  const hotelSearch = viewportSearch ?? destinationSearch;

  function handleViewportSearch(center: { lng: number; lat: number }, radiusKm: number) {
    if (!trip) return;
    const round = (n: number) => Math.round(n * 1000) / 1000; // ~110 m, dedupes tiny pans
    setViewportSearch({
      latitude: round(center.lat),
      longitude: round(center.lng),
      radius: Math.min(50, Math.max(2, Math.round(radiusKm))),
      checkInDate: trip.start_date,
      checkOutDate: trip.end_date,
      rooms: 1,
      guests: hotelGuests,
    });
  }

  const hotelSearchQuery = useQuery({
    queryKey: ['trip.stays.search', hotelSearch],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    queryFn: () => trpc.stays.search.mutate(hotelSearch!) as Promise<any[]>,
    enabled: hotelSearchOn && !!hotelSearch,
    // Keep the last results (pins + panel) on screen while a panned viewport loads.
    placeholderData: keepPreviousData,
    staleTime: 15 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: 1,
  });
  const hotelSearching = hotelSearchOn && hotelSearchQuery.isFetching;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const hotelResults: any[] = useMemo(() => (hotelSearchOn ? hotelSearchQuery.data ?? [] : []), [hotelSearchOn, hotelSearchQuery.data]);

  const hotelMarkers: HotelMarker[] = useMemo(() => hotelResults
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .filter((sr: any) => sr.accommodation?.location?.geographic_coordinates)
    // Every hotel in the results panel gets a pin — no cap, so list and map match 1:1.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((sr: any) => {
      const acc = sr.accommodation;
      const total = parseFloat(sr.cheapest_rate_total_amount ?? '0');
      const nights = Math.max(1, Math.round(
        (new Date(sr.check_out_date).getTime() - new Date(sr.check_in_date).getTime()) / 86_400_000,
      ));
      return {
        id: (acc.id ?? sr.id) as string,
        lng: acc.location.geographic_coordinates.longitude as number,
        lat: acc.location.geographic_coordinates.latitude as number,
        label: (acc.name ?? 'Hotel') as string,
        price: total ? `$${Math.round(total / nights)}` : undefined,
      };
    }), [hotelResults]);

  // ── Places near the map — the expanded view's default results panel. "Add stop to
  //    Day N" sets `addToDay`, so the panel adds straight onto that day. ────────
  const NEARBY_CATEGORIES: { id: NearbyCategory; label: string }[] = [
    { id: 'attractions', label: 'Things to do' },
    { id: 'food', label: 'Food' },
    { id: 'nightlife', label: 'Nightlife' },
    { id: 'shopping', label: 'Shopping' },
  ];
  const [addToDay, setAddToDay] = useState<string | null>(null);
  const [nearbyCategory, setNearbyCategory] = useState<NearbyCategory>('attractions');
  // The result the user clicked — its pin stays highlighted until they pick another.
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [addedPlaceIds, setAddedPlaceIds] = useState<Set<string>>(new Set());
  const nearbyCenter = viewportSearch ?? destinationSearch;
  const nearbyQuery = useQuery({
    queryKey: ['trip.places.nearby', nearbyCenter?.latitude, nearbyCenter?.longitude, nearbyCenter?.radius, nearbyCategory],
    queryFn: () => trpc.places.nearby.query({
      lat: nearbyCenter!.latitude,
      lng: nearbyCenter!.longitude,
      radiusM: Math.min(50_000, Math.max(100, Math.round(nearbyCenter!.radius * 1000))),
      category: nearbyCategory,
    }),
    enabled: mapExpanded && !hotelSearchOn && !!nearbyCenter,
    staleTime: 15 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: 1,
  });
  const nearbyPlaces: NearbyPlace[] = useMemo(() => nearbyQuery.data ?? [], [nearbyQuery.data]);
  const placeMarkers: HotelMarker[] = useMemo(
    () => nearbyPlaces.map((p) => ({ id: p.id, lng: p.lng, lat: p.lat, label: p.name, data: { address: p.address, photoUrl: p.photoUrl } })),
    [nearbyPlaces],
  );

  function openPlacesForDay(date: string) {
    setAddToDay(date);
    setHotelSearchOn(false);
    setMapExpanded(true);
  }

  function addNearbyPlace(place: NearbyPlace) {
    if (!trip) return;
    const id = addActivity(trip.id, place.name, place.address, { lat: place.lat, lng: place.lng });
    // Same-tick updaters run in order, so the pool activity exists when it's scheduled.
    if (addToDay) scheduleActivityFromPool(trip.id, addToDay, id);
    if (place.photoUrl) {
      if (addToDay) patchItineraryActivity(trip.id, addToDay, id, { photo_url: place.photoUrl });
      else patchActivity(trip.id, id, { photo_url: place.photoUrl });
    }
    setAddedPlaceIds((prev) => new Set(prev).add(place.id));
  }

  const handleHotelMarkerClick = (id: string) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sr = hotelResults.find((r: any) => (r.accommodation?.id ?? r.id) === id);
    if (sr) setHotelDetail(sr);
  };

  // ── Per-day route on the map (one day at a time) ─────────────────────────
  const [routeDay, setRouteDay] = useState<string | null>(null);
  const routeDayActivities = routeDay ? (trip?.itinerary_days?.[routeDay] ?? []) : [];
  const routeStopsKey = JSON.stringify(routeDayActivities.map((a) => [a.id, a.lat, a.lng]));
  const routeStops: RouteStop[] = useMemo(
    () => routeDayActivities
      .filter((a) => a.lat != null && a.lng != null)
      .map((a, i) => ({ id: a.id, label: a.name, lng: a.lng!, lat: a.lat!, index: i + 1 })),
    // routeStopsKey captures the id+coord signature the stops derive from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeStopsKey],
  );
  const routeCoords: [number, number][] = useMemo(
    () => routeStops.map((s) => [s.lng, s.lat]),
    [routeStops],
  );

  const directionsQuery = useQuery({
    queryKey: ['trip.directions', routeCoords],
    queryFn: () => trpc.places.directions.query({ coordinates: routeCoords, profile: 'driving' }),
    enabled: routeCoords.length >= 2,
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
  const routeGeometry: RouteGeometry | null = directionsQuery.data?.geometry ?? null;

  // Booked flights: local state (persisting is a future enhancement).
  const [bookedFlights, setBookedFlights] = useState<Set<string>>(new Set());
  const toggleBookedFlight = (id: string) =>
    setBookedFlights((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  // Booked hotels persist on the bookmark with their stay dates, defaulting to the
  // whole trip; the stay then shows on each itinerary day it covers.
  const bookedHotelList = hotels.filter((h) => h.booking);
  function toggleBookedHotel(id: string) {
    if (!trip) return;
    const bm = hotels.find((h) => h.id === id);
    if (!bm) return;
    updateBookmark(id, {
      booking: bm.booking ? undefined : { check_in: trip.start_date, check_out: trip.end_date },
    });
  }
  function setHotelBookingDate(id: string, field: 'check_in' | 'check_out', value: string) {
    const bm = hotels.find((h) => h.id === id);
    if (!bm?.booking || !value) return;
    const next = { ...bm.booking, [field]: value };
    // Keep the range valid: dragging one end past the other pulls the other along.
    if (next.check_out < next.check_in) {
      if (field === 'check_in') next.check_out = value; else next.check_in = value;
    }
    updateBookmark(id, { booking: next });
  }
  function setHotelRoomType(id: string, value: string) {
    const bm = hotels.find((h) => h.id === id);
    if (!bm?.booking) return;
    updateBookmark(id, { booking: { ...bm.booking, room_type: value || undefined } });
  }
  // Which itinerary stay rows are expanded, keyed `${date}::${bookmarkId}`.
  const [expandedStays, setExpandedStays] = useState<Set<string>>(new Set());
  const toggleStay = (key: string) =>
    setExpandedStays((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  // Edit state
  const [editField, setEditField] = useState<EditField>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const today = useToday();
  const [editTravelers, setEditTravelers] = useState<GuestsValue>({ adults: 1, children: 0, pets: 0 });
  const titleInputRef = useRef<HTMLInputElement>(null);
  const datesRef = useRef<HTMLDivElement>(null);
  const travelersRef = useRef<HTMLDivElement>(null);
  const destinationRef = useRef<HTMLDivElement>(null);

  // Activity menu state
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [openSubmenuId, setOpenSubmenuId] = useState<string | null>(null);
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());
  function toggleNotes(key: string) {
    setExpandedNotes((prev) => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  }

  // Drag state
  // sourceDate === null ⇒ dragged from the unscheduled "Things to Do" pool.
  const [dragState, setDragState] = useState<{ sourceDate: string | null; activityId: string; sourceIndex: number } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ date: string; index: number } | null>(null);
  // "Added to trip" animation: the new activity id gets a landed-ring, and a
  // badge flies up from the Add button's on-screen position.
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [flyFrom, setFlyFrom] = useState<{ x: number; y: number; key: number } | null>(null);
  // Per-pin "Add to trip" button state while the activity + its photo save.
  const [addingPinId, setAddingPinId] = useState<string | null>(null);
  const [addedPinId, setAddedPinId] = useState<string | null>(null);
  function playAddedAnimation(activityId: string, origin: { x: number; y: number }) {
    setJustAddedId(activityId);
    setFlyFrom({ ...origin, key: Date.now() });
    window.setTimeout(() => setFlyFrom(null), 900);
    window.setTimeout(() => setJustAddedId((cur) => (cur === activityId ? null : cur)), 1600);
  }
  function handleDrop(targetDate: string, targetIndex: number) {
    if (!dragState || !trip) return;
    const { sourceDate, activityId, sourceIndex } = dragState;
    if (sourceDate === null) {
      // From the pool → move onto the day in one save. No-op when that day
      // already has it (same rule as the kebab menu's alreadyAdded).
      scheduleActivityFromPool(trip.id, targetDate, activityId);
    } else if (sourceDate === targetDate) {
      if (targetIndex !== sourceIndex && targetIndex !== sourceIndex + 1)
        reorderActivityInDay(trip.id, sourceDate, sourceIndex, targetIndex);
    } else {
      moveActivityToDay(trip.id, sourceDate, targetDate, activityId, targetIndex);
    }
    setDragState(null);
    setDropTarget(null);
  }

  // Section scroll refs
  const overviewRef = useRef<HTMLDivElement>(null);
  const itineraryRef = useRef<HTMLElement>(null);
  const flightsRef = useRef<HTMLElement>(null);
  const hotelsRef = useRef<HTMLElement>(null);
  const budgetRef = useRef<HTMLElement>(null);
  const notesRef = useRef<HTMLElement>(null);
  const [activeSection, setActiveSection] = useState<SectionId>('overview');

  useEffect(() => {
    const refs = [
      { id: 'overview'  as const, el: overviewRef.current },
      { id: 'itinerary' as const, el: itineraryRef.current },
      { id: 'flights'   as const, el: flightsRef.current },
      { id: 'hotels'    as const, el: hotelsRef.current },
      { id: 'budget'    as const, el: budgetRef.current },
      { id: 'notes'     as const, el: notesRef.current },
    ];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (!visible.length) return;
        const topmost = visible.reduce((a, b) =>
          a.boundingClientRect.top <= b.boundingClientRect.top ? a : b);
        const found = refs.find((r) => r.el === topmost.target);
        if (found) setActiveSection(found.id);
      },
      { threshold: 0.15 },
    );
    refs.forEach(({ el }) => { if (el) observer.observe(el); });
    return () => observer.disconnect();
  }, [trip?.id]);

  // Close menus on outside click
  useEffect(() => {
    if (!openMenuId) return;
    function onOutside(e: MouseEvent) {
      if (!(e.target as HTMLElement).closest('.activity-menu')) {
        setOpenMenuId(null); setOpenSubmenuId(null);
      }
    }
    document.addEventListener('click', onOutside);
    return () => document.removeEventListener('click', onOutside);
  }, [openMenuId]);

  function openTitle() {
    if (!trip) return;
    setEditTitle(trip.title); setEditField('title');
    setTimeout(() => titleInputRef.current?.select(), 0);
  }
  function saveTitle() {
    if (trip && editTitle.trim()) updateTrip(trip.id, { title: editTitle.trim() });
    setEditField(null);
  }
  function openDates() {
    if (!trip) return;
    setEditStart(trip.start_date); setEditEnd(trip.end_date); setEditField('dates');
  }
  function saveDates() {
    if (trip && editStart && editEnd) updateTrip(trip.id, { start_date: editStart, end_date: editEnd });
    setEditField(null);
  }
  function openTravelers() {
    if (!trip) return;
    setEditTravelers({ adults: trip.travelers.adults, children: trip.travelers.children, pets: trip.travelers.pets });
    setEditField('travelers');
  }
  function saveTravelers() {
    if (trip) updateTrip(trip.id, { travelers: editTravelers as TripTravelers });
    setEditField(null);
  }
  function saveDestination(place: SelectedPlace) {
    if (!trip) return;
    updateTrip(trip.id, {
      destination: place.description,
      destination_lat: place.latitude || undefined,
      destination_lng: place.longitude || undefined,
    });
    setEditField(null);
  }

  useEffect(() => {
    if (editField !== 'dates' && editField !== 'travelers' && editField !== 'destination') return;
    function onDown(e: MouseEvent) {
      if (editField === 'dates') {
        if (datesRef.current && !datesRef.current.contains(e.target as Node)) saveDates();
      } else if (editField === 'travelers') {
        if (travelersRef.current && !travelersRef.current.contains(e.target as Node)) saveTravelers();
      } else if (editField === 'destination') {
        if (destinationRef.current && !destinationRef.current.contains(e.target as Node)) setEditField(null);
      }
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editField, editStart, editEnd, editTravelers]);

  // Style tokens
  const pageBg  = isDark ? 'bg-gph-dark-bg'      : 'bg-gray-100';
  const cardBg  = isDark ? 'bg-gph-dark-card'     : 'bg-white';
  const borderCls = isDark ? 'border-gph-dark-line' : 'border-gray-200';
  const ink     = isDark ? 'text-gph-dark-ink'    : 'text-gray-900';
  const muted   = isDark ? 'text-gph-dark-muted'  : 'text-gray-500';
  const inputCls = isDark
    ? 'border-gph-dark-line bg-gph-dark-linesoft text-gph-dark-ink placeholder:text-gph-dark-muted focus:ring-gph-dark-action'
    : 'border-gray-200 bg-white text-gray-900 placeholder:text-gray-400 focus:ring-gray-400';
  const panelBg = isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200';
  const dividerCls = isDark ? 'border-gph-dark-line' : 'border-gray-200';
  const iconBoxCls = isDark ? 'bg-gph-dark-linesoft' : 'bg-gray-100';

  function renderTripPinCard(pin: GeoPin, actions: PinCardActions): { expanded: React.ReactNode; tuck: React.ReactNode } {
    const coords = `${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}`;
    const placeInfo = pin.data as { address?: string; photoUrl?: string | null } | undefined;
    const displayAddress = placeInfo?.address || '';
    const storedAddress = placeInfo?.address || coords;
    const photoUrl = placeInfo?.photoUrl;

    const tuck = (
      <>
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote/dynamic photo URL, no remotePatterns configured yet
          <img src={photoUrl} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" />
        ) : (
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0 ${iconBoxCls}`}>
            📍
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className={`text-xs font-bold truncate ${ink}`}>{pin.label || 'Pin'}</p>
          {displayAddress && <p className={`text-[11px] truncate ${muted}`}>{displayAddress}</p>}
        </div>
      </>
    );

    const expanded = (
      <>
        {photoUrl ? (
          <div className="mx-2.5 rounded-xl overflow-hidden h-24">
            {/* eslint-disable-next-line @next/next/no-img-element -- remote/dynamic photo URL, no remotePatterns configured yet */}
            <img src={photoUrl} alt="" className="w-full h-full object-cover" />
          </div>
        ) : (
          <div className={`mx-2.5 rounded-xl overflow-hidden h-24 flex items-center justify-center text-2xl ${iconBoxCls}`}>
            📍
          </div>
        )}

        <div className="p-3">
          <p className={`text-xs font-extrabold leading-snug line-clamp-2 mb-1 ${ink}`}>
            {pin.label || 'Pin'}
          </p>
          {displayAddress && (
            <p className={`text-[11px] leading-snug mb-2.5 line-clamp-2 ${muted}`}>
              {displayAddress}
            </p>
          )}

          <button
            type="button"
            disabled={addingPinId === pin.id}
            onClick={async (e) => {
              if (!trip || addingPinId === pin.id) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const name = pin.label || 'Pin';
              setAddingPinId(pin.id);
              const activityId = addActivity(trip.id, name, storedAddress, {
                lat: pin.lat, lng: pin.lng, pin_id: actions.isSaved ? pin.id : undefined,
              });
              // Opened from a day's "Add stop": land it on that day, not the pool.
              if (addToDay) scheduleActivityFromPool(trip.id, addToDay, activityId);
              const patchPhoto = (url: string) => addToDay
                ? patchItineraryActivity(trip.id, addToDay, activityId, { photo_url: url })
                : patchActivity(trip.id, activityId, { photo_url: url });
              playAddedAnimation(activityId, { x: rect.left + rect.width / 2, y: rect.top });
              try {
                if (photoUrl) {
                  patchPhoto(photoUrl);
                } else {
                  const url = await trpc.places.getPhoto.query({ name, address: coords });
                  if (url) patchPhoto(url);
                }
              } catch {
                /* photo is best-effort — the activity is already saved */
              } finally {
                setAddingPinId((cur) => (cur === pin.id ? null : cur));
                setAddedPinId(pin.id);
                window.setTimeout(() => setAddedPinId((cur) => (cur === pin.id ? null : cur)), 1400);
              }
            }}
            className={btn('value', 'md', 'w-full text-xs! disabled:opacity-100')}
          >
            {addingPinId === pin.id ? (
              <span className="inline-flex items-center gap-2">
                <span className="cv-pxspin" aria-hidden /> Adding…
              </span>
            ) : addedPinId === pin.id ? (
              <span className="inline-flex items-center gap-1.5">
                <svg className="w-3.5 h-3.5" viewBox="0 0 12 12" fill="none" aria-hidden>
                  <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Added
              </span>
            ) : (
              'Add to trip'
            )}
          </button>

          {/* Saved-pin search area — a pin kept in the trip marks a default-radius area. */}
          {actions.isSaved ? (
            <div className={`mt-2.5 pt-2.5 border-t ${borderCls} flex items-center justify-between`}>
              <span className={`text-[10px] font-mono font-semibold ${muted}`}>
                Search area · {(actions.radius / 1000).toFixed(1)} km
              </span>
              <button
                type="button"
                onClick={actions.removePin}
                className={`text-[11px] font-medium transition-colors ${isDark ? 'text-gph-dark-muted hover:text-red-400' : 'text-gray-400 hover:text-red-500'}`}
              >
                Remove pin
              </button>
            </div>
          ) : null}
        </div>
      </>
    );

    return { expanded, tuck };
  }

  // Loading states
  if (!trip && trips.length === 0) return <div className={`h-screen ${pageBg}`} />;
  if (!trip) {
    return (
      <div className={`flex flex-col h-screen font-sans ${pageBg}`}>
        <NavBar />
        <div className="flex flex-1 items-center justify-center">
          <p className={`text-sm ${muted}`}>Trip not found.</p>
        </div>
      </div>
    );
  }

  const nights = nightsBetween(trip.start_date, trip.end_date);
  const days = tripDays(trip.start_date, trip.end_date);

  // Route day / hotel-search toggle — shared by the inline and expanded maps.
  const hotelSearchToggle = (
      <button
        type="button"
        role="switch"
        aria-checked={hotelSearchOn}
        onClick={() => setHotelSearchOn((v) => !v)}
        className={`min-h-11 flex items-center gap-2 text-[11px] font-semibold ${ink}`}
      >
        Hotel search
        <span className={`relative w-9 h-5 rounded-full transition-colors ${hotelSearchOn ? 'bg-lime-500' : isDark ? 'bg-gph-dark-line' : 'bg-gray-300'}`}>
          <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${hotelSearchOn ? 'translate-x-4' : ''}`} />
        </span>
      </button>
  );

  const mapControls = trip ? (
    <div className="mb-2.5 flex flex-col gap-2" data-testid="map-controls">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className={`text-[10px] font-mono font-bold uppercase tracking-widest shrink-0 ${muted}`}>Route</span>
        <button
          type="button"
          onClick={() => setRouteDay(null)}
          className={`shrink-0 min-h-11 px-3 rounded-full text-[11px] font-semibold transition-colors ${
            routeDay === null ? 'bg-lime-500 text-black' : `border ${borderCls} ${muted}`
          }`}
        >
          Off
        </button>
        {days.map((d, i) => {
          const located = ((trip.itinerary_days ?? {})[d] ?? []).filter((a) => a.lat != null && a.lng != null).length;
          return (
            <button
              key={d}
              type="button"
              disabled={located < 2}
              onClick={() => setRouteDay(d)}
              title={located < 2 ? 'Add 2+ located stops to this day to map its route' : `Day ${i + 1} · ${located} stops`}
              className={`shrink-0 min-h-11 px-3 rounded-full text-[11px] font-semibold transition-colors disabled:opacity-35 ${
                routeDay === d ? 'bg-lime-500 text-black' : `border ${borderCls} ${ink}`
              }`}
            >
              Day {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  const allItineraryActivities = days.flatMap((d) => (trip.itinerary_days ?? {})[d] ?? []);
  const totalStops = allItineraryActivities.length;
  const bookedFlightCount = bookedFlights.size;
  const bookedHotelCount = bookedHotelList.length;

  // Chip for section rail
  const railItems: { id: SectionId; label: string; count?: number }[] = [
    { id: 'overview',  label: 'Overview' },
    { id: 'itinerary', label: 'Itinerary', count: totalStops || undefined },
    { id: 'flights',   label: 'Flights',   count: flights.length || undefined },
    { id: 'hotels',    label: 'Hotels',    count: hotels.length || undefined },
    { id: 'budget',    label: 'Budget' },
    { id: 'notes',     label: 'Notes' },
  ];
  const refMap: Record<SectionId, React.RefObject<HTMLElement | HTMLDivElement | null>> = {
    overview:  overviewRef,
    itinerary: itineraryRef,
    flights:   flightsRef,
    hotels:    hotelsRef,
    budget:    budgetRef,
    notes:     notesRef,
  };

  return (
    <div className={`min-h-screen font-sans ${pageBg}`}>
      {/* "Added to trip" badge — flies up from the Add button's position */}
      {flyFrom && (
        <div
          key={flyFrom.key}
          aria-hidden
          className="cv-flyto pointer-events-none fixed z-[70]"
          style={{ left: flyFrom.x, top: flyFrom.y }}
        >
          <Image src={TRIP_ASSETS.addedCheck} alt="" width={44} height={44} className="drop-shadow-lg" />
        </div>
      )}

      <NavBar />

      <main>
      {/* ── Hero / Overview ──────────────────────────────────────────────────── */}
      <div ref={overviewRef} className={`${cardBg}`}>
        <div className="px-6 pt-8 pb-6">

          {/* Trip status strip */}
          <div className={`flex items-center gap-3 mb-5 text-[10px] font-mono font-bold uppercase tracking-widest ${muted}`}>
            <Link href="/trip-planner" className={`flex items-center gap-1.5 transition-colors hover:${ink.replace('text-', 'text-')}`}>
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
              All trips
            </Link>
            <span className={`w-1 h-1 rounded-full ${isDark ? 'bg-gph-dark-line' : 'bg-gray-300'}`} />
            <span className={`px-2 py-0.5 rounded ${isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-gray-100 text-gray-700'}`}>
              In progress
            </span>
            <span className={`w-1 h-1 rounded-full ${isDark ? 'bg-gph-dark-line' : 'bg-gray-300'}`} />
            <span>{trip.destination.split(',')[0].toUpperCase()}</span>
          </div>

          {/* Title */}
          {editField === 'title' ? (
            <input
              ref={titleInputRef} autoFocus type="text" value={editTitle} data-keep-font
              onChange={(e) => setEditTitle(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={(e) => { if (e.key === 'Enter') saveTitle(); if (e.key === 'Escape') setEditField(null); }}
              className={`text-4xl md:text-5xl font-black tracking-tight w-full bg-transparent border-b-2 outline-none pb-1 mb-4 transition-colors leading-none ${
                isDark ? 'text-gph-dark-ink border-gph-dark-action' : 'text-gray-900 border-gray-400'
              }`}
            />
          ) : (
            <div
              role="button"
              onClick={openTitle}
              className="group flex items-start gap-2 cursor-pointer mb-4"
            >
              <h1 className={`text-4xl md:text-5xl font-black tracking-tight leading-none ${ink}`}>
                {trip.title}
              </h1>
              {isTripArchived(trip) && (
                <span className={`mt-2.5 shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-mono font-black tracking-widest uppercase border ${muted} ${isDark ? 'border-gph-dark-line' : 'border-gray-300'}`}>
                  ⌛ Archived
                </span>
              )}
              <span className={`mt-3 opacity-0 group-hover:opacity-60 transition-opacity ${muted}`}>
                <PencilIcon />
              </span>
            </div>
          )}

          {/* Date + destination row */}
          <div className={`flex flex-wrap items-center gap-3 mb-6 text-sm font-mono font-semibold ${muted}`}>
            {/* Destination pill */}
            {editField === 'destination' ? (
              <div ref={destinationRef} className="w-full max-w-sm">
                <LocationSearch initialValue={trip.destination} onSelect={saveDestination} onClear={() => {}} placeholder="Search destination…" />
              </div>
            ) : (
              <button
                onClick={() => setEditField('destination')}
                className={`flex items-center gap-1.5 transition-colors hover:${ink.replace('text-', 'text-')}`}
              >
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" />
                </svg>
                {trip.destination.split(',')[0]}
              </button>
            )}

            {editField !== 'destination' && (
              <>
                <span className={`w-px h-4 ${isDark ? 'bg-gph-dark-line' : 'bg-gray-300'}`} />

                {/* Dates */}
                <div className="relative">
                  <button onClick={openDates} className={`flex items-center gap-1.5 transition-colors hover:${ink.replace('text-', 'text-')}`}>
                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3M3 11h18M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    {formatDateRange(trip.start_date, trip.end_date)}
                  </button>
                  {editField === 'dates' && (
                    <div ref={datesRef} className={`absolute left-0 top-full mt-2 z-50 rounded-xl border shadow-lg p-4 flex flex-col gap-3 min-w-65 ${panelBg}`}>
                      <div className="grid grid-cols-2 gap-3">
                        {(['Start', 'End'] as const).map((lbl) => (
                          <div key={lbl} className="flex flex-col gap-0.5">
                            <label className={`text-[10px] font-semibold uppercase tracking-widest px-1 ${muted}`}>{lbl}</label>
                            <input
                              type="date"
                              value={lbl === 'Start' ? editStart : editEnd}
                              min={lbl === 'End' ? laterDate(editStart, today) : today}
                              onChange={(e) => {
                                if (lbl === 'Start') { setEditStart(e.target.value); if (editEnd && editEnd < e.target.value) setEditEnd(''); }
                                else setEditEnd(e.target.value);
                              }}
                              className={`rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${inputCls} ${isDark ? 'scheme-dark' : 'scheme-light'}`}
                            />
                          </div>
                        ))}
                      </div>
                      <button
                        onClick={saveDates} disabled={!editStart || !editEnd}
                        className={`w-full py-2 rounded-lg disabled:opacity-40 text-sm font-semibold transition-colors ${isDark ? 'bg-gph-dark-action text-gph-dark-bg hover:bg-gph-dark-actionhi' : 'bg-gray-900 text-white hover:bg-gray-800'}`}
                      >Save dates</button>
                    </div>
                  )}
                </div>

                <span className={`w-px h-4 ${isDark ? 'bg-gph-dark-line' : 'bg-gray-300'}`} />
                <span>{nights} night{nights !== 1 ? 's' : ''}</span>
              </>
            )}
          </div>

          {/* Stats strip */}
          <div className={`grid grid-cols-2 md:grid-cols-4 gap-px rounded-xl overflow-hidden border ${borderCls}`}
            style={{ background: isDark ? '#262629' : '#e5e7eb' }}>
            {[
              { label: 'Duration', value: `${nights}N`, sub: `${days.length} days` },
              { label: 'Flights',  value: String(flights.length), sub: bookedFlightCount > 0 ? `${bookedFlightCount} booked` : 'saved' },
              { label: 'Hotels',   value: String(hotels.length),  sub: bookedHotelCount > 0 ? `${bookedHotelCount} booked` : 'saved' },
              { label: 'Stops',    value: String(totalStops),     sub: 'in itinerary' },
            ].map(({ label, value, sub }) => (
              <div key={label} className={`px-5 py-4 ${cardBg}`}>
                <p className={`text-[9px] font-mono font-bold uppercase tracking-widest mb-1 ${muted}`}>{label}</p>
                <p className={`text-2xl font-black tracking-tight font-mono ${ink}`}>{value}</p>
                <p className={`text-[11px] mt-0.5 ${muted}`}>{sub}</p>
              </div>
            ))}
          </div>

          {/* Traveler row */}
          <div className="mt-4 flex items-center justify-between">
            <div className="relative">
              <button
                onClick={openTravelers}
                className={`group flex items-center gap-2.5 rounded-lg px-1 py-0.5 transition-all hover:bg-black/5 ${editField === 'travelers' ? 'bg-black/5' : ''}`}
              >
                <div className="flex items-center">
                  {Array.from({ length: Math.min(trip.travelers.adults, 4) }).map((_, i) => (
                    <div key={i} className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold ring-2 ${
                      isDark ? 'ring-gph-dark-bg' : 'ring-white'
                    } ${i === 0 ? isDark ? 'bg-gph-dark-action text-gph-dark-bg z-10' : 'bg-gray-900 text-white z-10'
                      : isDark ? `bg-gph-dark-linesoft text-gph-dark-muted z-[${10 - i}]` : `bg-gray-100 text-gray-500 z-[${10 - i}]`
                    } ${i > 0 ? '-ml-1.5' : ''}`}>
                      {i === 0 ? (
                        <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-5.33 0-8 2.67-8 4v1h16v-1c0-1.33-2.67-4-8-4z" />
                        </svg>
                      ) : (
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.5 20.25a8.25 8.25 0 0115 0" />
                        </svg>
                      )}
                    </div>
                  ))}
                </div>
                <span className={`text-sm ${muted}`}>
                  {trip.travelers.adults + trip.travelers.children} traveler{trip.travelers.adults + trip.travelers.children !== 1 ? 's' : ''}
                  {trip.travelers.pets > 0 ? ` · ${trip.travelers.pets} pet${trip.travelers.pets !== 1 ? 's' : ''}` : ''}
                </span>
                <span className={`opacity-0 group-hover:opacity-60 transition-opacity ${muted}`}><PencilIcon /></span>
              </button>
              {editField === 'travelers' && (
                <div ref={travelersRef} className={`absolute left-0 top-full mt-2 z-50 rounded-xl border shadow-lg px-4 pt-3 pb-4 min-w-65 ${panelBg}`}>
                  <div className={`divide-y ${isDark ? 'divide-gph-dark-line' : 'divide-gray-200'}`}>
                    <Stepper label="Adults" sub="Age 18+" value={editTravelers.adults} min={1} max={20}
                      onChange={(v) => setEditTravelers((t) => ({ ...t, adults: v }))} isDark={isDark} />
                    <Stepper label="Children" sub="Ages 0–17" value={editTravelers.children} min={0} max={20}
                      onChange={(v) => setEditTravelers((t) => ({ ...t, children: v }))} isDark={isDark} />
                    <Stepper label="Pets" sub="Dogs, cats & more" value={editTravelers.pets} min={0} max={10}
                      onChange={(v) => setEditTravelers((t) => ({ ...t, pets: v }))} isDark={isDark} />
                  </div>
                  <button
                    onClick={saveTravelers}
                    className={`mt-3 w-full py-2 rounded-lg text-sm font-semibold transition-colors ${isDark ? 'bg-gph-dark-action text-gph-dark-bg hover:bg-gph-dark-actionhi' : 'bg-gray-900 text-white hover:bg-gray-800'}`}
                  >Save</button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                isDark ? 'border-gph-dark-line text-gph-dark-ink hover:bg-gph-dark-linesoft' : 'border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                </svg>
                Share
              </button>
              <button className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                isDark ? 'border-gph-dark-line text-gph-dark-ink hover:bg-gph-dark-linesoft' : 'border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Export
              </button>
            </div>
          </div>
        </div>

        {/* ── Section Rail ────────────────────────────────────────────────── */}
        <div className={`flex items-center gap-2 px-6 py-3 border-t overflow-x-auto ${borderCls}`}>
          {railItems.map(({ id, label, count }) => {
            const isActive = activeSection === id;
            return (
              <button
                key={id}
                onClick={() => refMap[id].current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap transition-colors ${
                  isActive
                    ? isDark ? 'bg-gph-dark-ink text-gph-dark-bg' : 'bg-gray-900 text-white'
                    : isDark ? 'text-gph-dark-muted hover:text-gph-dark-ink' : 'text-gray-500 hover:text-gray-900'
                }`}
              >
                {label}
                {count !== undefined && (
                  <span className={`text-[10px] font-mono ${isActive ? 'opacity-60' : isDark ? 'text-gph-dark-muted' : 'text-gray-600'}`}>{count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Main grid: Itinerary + Sidebar ───────────────────────────────────── */}
      <div className={`grid grid-cols-1 lg:grid-cols-[3fr_2fr] border-t ${borderCls}`}>

        {/* ── Itinerary ──────────────────────────────────────────────────────── */}
        <section
          ref={itineraryRef}
          className={`px-6 py-8 lg:border-r ${borderCls} ${cardBg}`}
        >
          <div className="flex items-center justify-between mb-6">
            <h2 className={`text-xl font-black tracking-tight ${ink}`}>
              Itinerary
            </h2>
          </div>

          {/* Things to Do (unassigned activities) */}
          {(trip.activities ?? []).length > 0 && (
            <div className="mb-8">
              <p className={`text-[10px] font-mono font-bold uppercase tracking-widest mb-3 ${muted}`}>Things to Do · not yet scheduled</p>
              <div className="flex flex-col gap-2">
                {(trip.activities ?? []).map((a) => {
                  const notesKey = a.id;
                  const showNotes = expandedNotes.has(notesKey) || !!a.notes;
                  const isDraggingThis = dragState?.sourceDate === null && dragState?.activityId === a.id;
                  return (
                    <div
                      key={a.id}
                      data-testid="todo-activity"
                      draggable
                      onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDragState({ sourceDate: null, activityId: a.id, sourceIndex: 0 }); }}
                      onDragEnd={() => { setDragState(null); setDropTarget(null); }}
                      className={`rounded-xl border transition-opacity ${isDraggingThis ? 'opacity-40' : ''} ${justAddedId === a.id ? 'cv-landed' : ''} ${isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200'}`}
                    >
                      <div className="flex items-stretch cursor-grab active:cursor-grabbing">
                        {a.photo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element -- remote/dynamic photo URL, no remotePatterns configured yet
                          <img src={a.photo_url} alt={a.name} className="w-16 h-16 shrink-0 object-cover rounded-l-xl" />
                        ) : (
                          <div className={`w-16 h-16 shrink-0 flex items-center justify-center text-xl rounded-l-xl ${isDark ? 'bg-gph-dark-linesoft' : 'bg-gray-100'}`}>📍</div>
                        )}
                        <div className="flex-1 min-w-0 flex items-center justify-between gap-3 px-4 py-3">
                          <div className="min-w-0">
                            <p data-testid="todo-activity-name" className={`text-sm font-semibold truncate ${ink}`}>{a.name}</p>
                            {a.address && <p className={`text-xs mt-0.5 truncate ${muted}`}>{a.address}</p>}
                          </div>
                          <div className="relative shrink-0 activity-menu">
                            <button
                              onClick={() => { setOpenMenuId(openMenuId === a.id ? null : a.id); setOpenSubmenuId(null); }}
                              aria-label={`More actions for ${a.name}`}
                              aria-haspopup="menu"
                              aria-expanded={openMenuId === a.id}
                              className={`w-7 h-7 flex items-center justify-center rounded-full transition-colors ${
                                isDark ? 'text-gph-dark-muted hover:bg-gph-dark-linesoft hover:text-gph-dark-ink' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700'
                              }`}
                            >
                              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                                <circle cx="12" cy="5" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="12" cy="19" r="1.5" />
                              </svg>
                            </button>
                            {openMenuId === a.id && (
                              <div className={`absolute right-0 top-full mt-1 z-30 w-44 rounded-xl border shadow-lg py-1 ${isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200'}`}>
                                <div className="relative">
                                  <button
                                    onClick={() => setOpenSubmenuId(openSubmenuId === a.id ? null : a.id)}
                                    className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 text-sm text-left transition-colors ${
                                      isDark ? 'text-gph-dark-ink hover:bg-gph-dark-linesoft' : 'text-gray-900 hover:bg-gray-50'
                                    }`}
                                  >
                                    Move to Itinerary
                                    <svg className="w-3.5 h-3.5 shrink-0 opacity-50" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                                    </svg>
                                  </button>
                                  {openSubmenuId === a.id && (
                                    <div className={`absolute right-full top-0 mr-1 z-40 w-52 rounded-xl border shadow-lg py-1 ${isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200'}`}>
                                      {days.map((date) => {
                                        const alreadyAdded = isOnDay(trip, date, a.name);
                                        return (
                                          <button
                                            key={date}
                                            disabled={alreadyAdded}
                                            onClick={() => {
                                              if (!alreadyAdded) {
                                                scheduleActivityFromPool(trip.id, date, a.id);
                                                setOpenMenuId(null);
                                                setOpenSubmenuId(null);
                                              }
                                            }}
                                            className={`w-full px-4 py-2.5 text-sm transition-colors flex items-center justify-between gap-2 ${
                                              alreadyAdded
                                                ? isDark ? 'text-gph-dark-muted cursor-not-allowed' : 'text-gray-300 cursor-not-allowed'
                                                : isDark ? 'text-gph-dark-ink hover:bg-gph-dark-linesoft' : 'text-gray-900 hover:bg-gray-50'
                                            }`}
                                          >
                                            <span className="text-left">{formatDayLabel(date)}</span>
                                            {alreadyAdded && (
                                              <svg className="w-3.5 h-3.5 shrink-0 text-cv-green-500" viewBox="0 0 12 12" fill="none">
                                                <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                              </svg>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                                <div className={`my-1 border-t ${isDark ? 'border-gph-dark-line' : 'border-gray-200'}`} />
                                <button
                                  onClick={() => { removeActivity(trip.id, a.id); setOpenMenuId(null); }}
                                  className={`w-full text-left px-4 py-2.5 text-sm transition-colors ${isDark ? 'text-rose-400 hover:bg-gph-dark-linesoft' : 'text-rose-500 hover:bg-rose-50'}`}
                                >
                                  Remove from trip
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className={`flex items-center px-4 py-2.5 border-t ${dividerCls}`}>
                        <button
                          onClick={() => toggleNotes(notesKey)}
                          className={`px-2.5 py-1 rounded-full text-xs transition-all hover:scale-[1.03] ${
                            showNotes
                              ? isDark ? 'bg-gph-dark-card text-gph-dark-ink' : 'bg-gray-200 text-gray-700'
                              : isDark ? 'bg-gph-dark-linesoft text-gph-dark-ink' : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {showNotes ? 'Notes ↑' : '+ Notes'}
                        </button>
                      </div>
                      {showNotes && (
                        <div className={`border-t px-4 pt-2 pb-3 ${dividerCls}`}>
                          <textarea
                            value={a.notes ?? ''}
                            onChange={(e) => patchActivity(trip.id, a.id, { notes: e.target.value || undefined })}
                            placeholder="Add notes…" rows={2}
                            className={`w-full text-xs resize-none bg-transparent outline-none placeholder:opacity-50 ${isDark ? 'text-gph-dark-ink placeholder:text-gph-dark-muted' : 'text-gray-800 placeholder:text-gray-400'}`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Day-by-day */}
          {days.map((date, di) => {
            const dayActivities = (trip.itinerary_days ?? {})[date] ?? [];
            const { num, day, month } = parseDayParts(date);
            const isFirst = di === 0;
            const isLast = di === days.length - 1;
            const isExternalDropTarget = dragState !== null && dragState.sourceDate !== date && dropTarget?.date === date;

            return (
              <div key={date} className="mb-10">
                {/* Day header */}
                <div className={`flex items-center gap-3 pb-3 mb-4 border-b-2 ${isDark ? 'border-gph-dark-ink' : 'border-gray-900'}`}>
                  <span className={`text-5xl font-black font-mono leading-none tracking-tight ${ink}`}>{num}</span>
                  <span className={`text-[9px] font-mono font-bold tracking-widest ${muted}`}>{month}</span>
                  <span className={`text-base font-bold tracking-tight ${ink}`}>{day}</span>
                  <div className="flex-1" />
                  {isFirst && (
                    <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded tracking-widest ${
                      isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-gray-100 text-gray-700'
                    }`}>↓ ARRIVAL</span>
                  )}
                  {isLast && (
                    <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded tracking-widest ${
                      isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-gray-100 text-gray-700'
                    }`}>DEPARTURE ↑</span>
                  )}
                  <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded tracking-widest ${
                    isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-gray-100 text-gray-700'
                  }`}>{dayActivities.length} STOP{dayActivities.length !== 1 ? 'S' : ''}</span>
                </div>

                {/* Booked hotel stays covering this day */}
                {bookedHotelList.map((h) => {
                  const booking = h.booking!;
                  const phase = stayPhaseForDay(date, booking);
                  if (!phase) return null;
                  const phaseLabel = phase === 'check-in' ? 'Check-in' : phase === 'check-out' ? 'Check-out' : 'Staying';
                  const stayKey = `${date}::${h.id}`;
                  const open = expandedStays.has(stayKey);
                  const addr = h.data?.accommodation?.location?.address;
                  const address = [addr?.line_one, addr?.city_name, addr?.postal_code, addr?.country_code].filter(Boolean).join(', ');
                  const nights = Math.max(0, Math.round(
                    (new Date(booking.check_out + 'T00:00:00').getTime() - new Date(booking.check_in + 'T00:00:00').getTime()) / 86_400_000,
                  ));
                  const fmtDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' });
                  return (
                    <div
                      key={h.id}
                      data-testid="day-hotel-stay"
                      className={`mb-3 rounded-xl border overflow-hidden ${
                        isDark ? 'border-cv-blue-600/60 bg-cv-blue-950/30' : 'border-cv-blue-600/40 bg-cv-blue-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleStay(stayKey)}
                        aria-expanded={open}
                        className="w-full min-h-11 flex items-center gap-3 px-3 py-2.5 text-left"
                      >
                        <span aria-hidden className="text-base">🏨</span>
                        <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded tracking-widest uppercase shrink-0 ${
                          phase === 'staying'
                            ? isDark ? 'bg-gph-dark-linesoft text-gph-dark-muted' : 'bg-white text-gray-700'
                            : 'bg-cv-blue-600 text-white'
                        }`}>{phaseLabel}</span>
                        <span className={`flex-1 min-w-0 text-sm font-semibold truncate ${ink}`}>{h.title}</span>
                        {booking.room_type && !open && (
                          <span className={`hidden sm:inline text-xs truncate max-w-40 ${muted}`}>{booking.room_type}</span>
                        )}
                        <svg className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''} ${muted}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>

                      {open && (
                        <div data-testid="day-hotel-stay-details" className={`px-3 pb-3 pt-1 grid gap-2.5 border-t ${isDark ? 'border-cv-blue-600/40' : 'border-cv-blue-600/20'}`}>
                          {address && (
                            <div>
                              <p className={`text-[10px] font-semibold uppercase tracking-widest ${muted}`}>Address</p>
                              <p className={`text-sm ${ink}`}>{address}</p>
                            </div>
                          )}
                          <div>
                            <p className={`text-[10px] font-semibold uppercase tracking-widest ${muted}`}>Stay</p>
                            <p className={`text-sm ${ink}`}>
                              {fmtDay(booking.check_in)} → {fmtDay(booking.check_out)} · {nights} night{nights === 1 ? '' : 's'}
                            </p>
                          </div>
                          <div>
                            <label htmlFor={`room-${stayKey}`} className={`block text-[10px] font-semibold uppercase tracking-widest mb-1 ${muted}`}>
                              Room type
                            </label>
                            <input
                              id={`room-${stayKey}`}
                              type="text"
                              value={booking.room_type ?? ''}
                              onChange={(e) => setHotelRoomType(h.id, e.target.value)}
                              placeholder="e.g. Deluxe King, non-refundable"
                              className={`w-full min-h-11 px-3 rounded-lg border text-sm outline-none focus:ring-2 focus:ring-lime-500 ${
                                isDark
                                  ? 'bg-gph-dark-bg border-gph-dark-line text-gph-dark-ink placeholder:text-gph-dark-muted'
                                  : 'bg-white border-gray-300 text-gray-900 placeholder:text-gray-400'
                              }`}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setHotelDetail(h.data)}
                            className={`justify-self-start text-xs font-semibold transition-colors min-h-11 ${isDark ? 'text-cv-lime-400 hover:text-cv-lime-500' : 'text-cv-lime-700 hover:underline'}`}
                          >
                            Hotel details & points →
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Drop zone for empty day */}
                {dayActivities.length === 0 ? (
                  <div
                    className={`py-8 flex items-center justify-center rounded-xl border-2 border-dashed transition-colors ${
                      dropTarget?.date === date
                        ? isDark ? 'border-gph-dark-action bg-gph-dark-linesoft' : 'border-gray-400 bg-gray-50'
                        : isDark ? 'border-gph-dark-line' : 'border-gray-200'
                    } ${isExternalDropTarget ? isDark ? 'ring-1 ring-gph-dark-action' : 'ring-1 ring-gray-400' : ''}`}
                    onDragOver={(e) => { e.preventDefault(); setDropTarget({ date, index: 0 }); }}
                    onDrop={(e) => { e.preventDefault(); handleDrop(date, 0); }}
                  >
                    {dropTarget?.date === date ? (
                      <div className="h-0.5 w-2/3 rounded-full bg-lime-500" />
                    ) : (
                      <p className={`text-sm ${muted}`}>Nothing planned yet</p>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-0" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); handleDrop(date, dayActivities.length); }}>
                    {dayActivities.map((a, idx) => {
                      const iKey = `${date}::${a.id}`;
                      const showItinNotes = expandedNotes.has(iKey) || !!a.notes;
                      const isDraggingThis = dragState?.activityId === a.id && dragState?.sourceDate === date;
                      const nextStop = dayActivities[idx + 1];
                      // A travel pill sits flush between two located stops and replaces the card gap.
                      const hasPill = a.lat != null && a.lng != null && nextStop?.lat != null && nextStop?.lng != null;

                      return (
                        <Fragment key={a.id}>
                          {dropTarget?.date === date && dropTarget.index === idx && !isDraggingThis && (
                            <div className="h-0.5 rounded-full bg-lime-500 mx-4 mb-1" />
                          )}
                          <div
                            draggable
                            onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDragState({ sourceDate: date, activityId: a.id, sourceIndex: idx }); }}
                            onDragEnd={() => { setDragState(null); setDropTarget(null); }}
                            onDragOver={(e) => {
                              e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move';
                              const rect = e.currentTarget.getBoundingClientRect();
                              setDropTarget({ date, index: e.clientY < rect.top + rect.height / 2 ? idx : idx + 1 });
                            }}
                            onDrop={(e) => {
                              e.preventDefault(); e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              handleDrop(date, e.clientY < rect.top + rect.height / 2 ? idx : idx + 1);
                            }}
                            className={`rounded-xl border overflow-hidden transition-opacity cursor-grab active:cursor-grabbing select-none ${hasPill ? '' : 'mb-2'} ${
                              isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200'
                            } ${isDraggingThis ? 'opacity-40' : ''}`}
                          >
                            {/* HxItinerary-style main row */}
                            <div className="grid items-center gap-x-3 px-3 py-3" style={{ gridTemplateColumns: '60px 1fr auto 28px' }}>

                              {/* Time column */}
                              <div className={`flex flex-col items-center justify-center gap-0.5 border-r pr-3 ${isDark ? 'border-gph-dark-line' : 'border-gray-100'}`}>
                                <input
                                  type="time" draggable={false} value={a.time ?? ''}
                                  onChange={(e) => patchItineraryActivity(trip.id, date, a.id, { time: e.target.value || undefined })}
                                  className={`bg-transparent outline-none border-none text-xs font-mono font-bold text-center w-full leading-tight ${ink} ${isDark ? 'scheme-dark' : 'scheme-light'}`}
                                />
                                <span className={`text-[8px] font-mono uppercase tracking-widest ${muted}`}>time</span>
                                <div className={`w-full border-t mt-0.5 pt-0.5 ${isDark ? 'border-gph-dark-line' : 'border-gray-100'}`}>
                                  <input
                                    type="time" draggable={false} value={a.duration ?? ''}
                                    onChange={(e) => patchItineraryActivity(trip.id, date, a.id, { duration: e.target.value || undefined })}
                                    className={`bg-transparent outline-none border-none text-[10px] font-mono text-center w-full leading-tight ${muted} ${isDark ? 'scheme-dark' : 'scheme-light'}`}
                                  />
                                  <span className={`block text-[8px] font-mono uppercase tracking-widest text-center ${muted}`}>dur</span>
                                </div>
                              </div>

                              {/* Content column */}
                              <div className="flex items-center gap-2.5 min-w-0">
                                {a.photo_url ? (
                                  // eslint-disable-next-line @next/next/no-img-element -- remote/dynamic photo URL, no remotePatterns configured yet
                                  <img src={a.photo_url} alt={a.name} className="w-11 h-11 shrink-0 rounded-lg object-cover" draggable={false} />
                                ) : (
                                  <div className={`w-11 h-11 shrink-0 rounded-lg flex items-center justify-center text-base ${isDark ? 'bg-gph-dark-linesoft' : 'bg-gray-100'}`}>📍</div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <span className={`inline-block text-[8px] font-mono font-bold tracking-widest uppercase px-1.5 py-0.5 rounded mb-0.5 ${getActivityTagCls(a.name, isDark)}`}>
                                    {getActivityTag(a.name)}
                                  </span>
                                  <p className={`text-sm font-semibold truncate leading-tight ${ink}`}>{a.name}</p>
                                  {a.address && <p className={`text-[11px] truncate mt-0.5 ${muted}`}>{a.address}</p>}
                                </div>
                              </div>

                              {/* Cost column */}
                              <div className="flex flex-col items-end justify-center">
                                <div className={`flex items-center gap-0.5 text-sm font-mono font-bold ${ink}`}>
                                  <span>$</span>
                                  <input
                                    type="text" inputMode="decimal" draggable={false} value={a.price ?? 0}
                                    onChange={(e) => { const n = parseFloat(e.target.value); patchItineraryActivity(trip.id, date, a.id, { price: isNaN(n) ? 0 : n }); }}
                                    className={`bg-transparent outline-none border-none text-sm font-mono font-bold w-12 text-right ${ink}`}
                                  />
                                </div>
                                <button
                                  draggable={false}
                                  onClick={() => patchItineraryActivity(trip.id, date, a.id, { price_type: (a.price_type ?? 'per_person') === 'per_person' ? 'total' : 'per_person' })}
                                  className={`text-[8px] font-mono uppercase tracking-wide opacity-50 hover:opacity-100 transition-opacity ${muted}`}
                                >
                                  {(a.price_type ?? 'per_person') === 'per_person' ? '/person' : 'total'}
                                </button>
                              </div>

                              {/* Actions column */}
                              <div className="flex flex-col items-center justify-center gap-1.5">
                                <button
                                  draggable={false}
                                  onClick={() => removeActivityFromDay(trip.id, date, a.id)}
                                  className={`w-6 h-6 flex items-center justify-center rounded-full transition-colors ${
                                    isDark ? 'text-gph-dark-muted hover:bg-gph-dark-linesoft hover:text-gph-dark-ink' : 'text-gray-300 hover:bg-gray-100 hover:text-gray-600'
                                  }`}
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                  </svg>
                                </button>
                                <button
                                  draggable={false} onClick={() => toggleNotes(iKey)}
                                  className={`w-6 h-6 flex items-center justify-center rounded-full transition-colors ${
                                    showItinNotes
                                      ? isDark ? 'bg-gph-dark-linesoft text-gph-dark-ink' : 'bg-gray-200 text-gray-600'
                                      : isDark ? 'text-gph-dark-muted hover:bg-gph-dark-linesoft hover:text-gph-dark-ink' : 'text-gray-300 hover:bg-gray-100 hover:text-gray-600'
                                  }`}
                                >
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h6m-6 4h4" />
                                  </svg>
                                </button>
                              </div>
                            </div>

                            {showItinNotes && (
                              <div className={`px-3 pb-3 pt-1 border-t ${dividerCls}`}>
                                <textarea
                                  draggable={false} value={a.notes ?? ''}
                                  onChange={(e) => patchItineraryActivity(trip.id, date, a.id, { notes: e.target.value || undefined })}
                                  placeholder="Add notes…" rows={2}
                                  className={`w-full text-xs resize-none bg-transparent outline-none placeholder:opacity-50 ${isDark ? 'text-gph-dark-ink placeholder:text-gph-dark-muted' : 'text-gray-800 placeholder:text-gray-400'}`}
                                />
                              </div>
                            )}
                          </div>
                          {hasPill && (
                            <TravelPill from={{ lng: a.lng!, lat: a.lat! }} to={{ lng: nextStop.lng!, lat: nextStop.lat! }} isDark={isDark} />
                          )}
                          {idx === dayActivities.length - 1 && dropTarget?.date === date && dropTarget.index === dayActivities.length && !isDraggingThis && (
                            <div className="h-0.5 rounded-full bg-lime-500 mx-4 mt-1" />
                          )}
                        </Fragment>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => openPlacesForDay(date)}
                  className={`mt-3 w-full min-h-11 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 border-dashed text-xs font-medium transition-colors ${
                    isDark ? 'border-gph-dark-line text-gph-dark-muted hover:border-gph-dark-muted hover:text-gph-dark-ink' : 'border-gray-200 text-gray-600 hover:border-gray-500 hover:text-gray-800'
                  }`}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  Add stop to {day} {num}
                </button>
              </div>
            );
          })}

        </section>

        {/* ── Sidebar ────────────────────────────────────────────────────────── */}
        <aside className={`px-5 py-8 flex flex-col gap-6 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto ${cardBg}`}>

          {/* Points tip — placeholder */}
          <div className={`p-4 rounded-xl border ${isDark ? 'bg-gph-dark-linesoft border-gph-dark-line' : 'bg-gray-50 border-gray-200'}`}>
            <p className={`text-[9px] font-mono font-bold uppercase tracking-widest mb-2 text-cv-blue-600`}>✦ Pts tip</p>
            <p className={`text-xs leading-relaxed ${isDark ? 'text-gph-dark-muted' : 'text-gray-500'}`}>
              Points transfer bonuses and redemption tips will appear here once you connect your loyalty accounts.
            </p>
            <button className={`mt-3 text-[10px] font-mono font-bold uppercase tracking-[0.08em] px-3 py-1.5 rounded-md transition-colors ${
              isDark ? 'bg-gph-dark-action text-gph-dark-bg' : 'bg-gray-900 text-white'
            }`}>Connect cards →</button>
          </div>

          {/* Post-booking card suggestion */}
          <div>
          <AffiliateAdSpot slot="trip_strip" isDark={isDark} />
          </div>

          {/* Map */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <p className={`text-[10px] font-mono font-bold uppercase tracking-widest ${muted}`}>{trip.destination.split(',')[0].toUpperCase()} · MAP</p>
              <button
                onClick={() => setMapExpanded(true)}
                className={`flex items-center gap-1 text-[10px] font-mono font-bold tracking-[0.06em] transition-colors ${ink} hover:text-lime-500`}
              >
                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                </svg>
                Expand
              </button>
            </div>

            {mapControls}

            {/* inert while the overlay covers it: two live maps would duplicate the "Map" landmark */}
            <div inert={mapExpanded} className={`h-[480px] relative rounded-xl overflow-hidden border ${borderCls}`}>
              <GeoMap
                markerVariant="dot"
                lat={trip.destination_lat}
                lng={trip.destination_lng}
                destinationLabel={trip.destination}
                isDark={isDark}
                borderCls={borderCls}
                header={false}
                minimized={false}
                onToggleMinimize={() => {}}
                enableSearch
                enablePoiPopup
                showPinTabs
                pinTabsAction={hotelSearchToggle}
                draggableMarkers
                renderPinCard={renderTripPinCard}
                zoomControls="hover-buttons"
                hotelMarkers={hotelMarkers}
                onHotelMarkerClick={handleHotelMarkerClick}
                highlightedHotelId={highlightedHotelId}
                onViewportSearch={handleViewportSearch}
                routeStops={routeStops}
                routeGeometry={routeGeometry}
                initialPins={trip.pins ?? []}
                onPinsChange={(pins) => updateTrip(trip.id, {
                  pins: pins.map((p) => ({ id: p.id, label: p.label ?? '', lng: p.lng, lat: p.lat, radius: p.radius })),
                })}
              />
            </div>
          </div>

          {/* Expanded map overlay */}
          {mapExpanded && (
            <div className="fixed inset-0 z-50 flex flex-col" style={{ background: isDark ? '#0a0a0b' : '#111827' }}>
              {/* Overlay header */}
              <div className={`flex items-center justify-between px-5 py-3 shrink-0 border-b ${
                isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200'
              }`}>
                <div className="flex items-center gap-3">
                  <span className={`text-[10px] font-mono font-bold uppercase tracking-widest ${muted}`}>{trip.destination.split(',')[0].toUpperCase()} · MAP</span>
                  <span className={`w-px h-3 ${isDark ? 'bg-gph-dark-line' : 'bg-gray-200'}`} />
                  <span className={`text-[10px] font-mono font-semibold ${muted}`}>{(trip.pins ?? []).length} pin{(trip.pins ?? []).length !== 1 ? 's' : ''} · click the map to add stops</span>
                </div>
                <button
                  onClick={() => { setMapExpanded(false); setAddToDay(null); setSelectedPlaceId(null); }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    isDark ? 'border-gph-dark-line text-gph-dark-ink hover:bg-gph-dark-linesoft' : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" />
                  </svg>
                  Collapse
                </button>
              </div>
              <div className={`shrink-0 px-5 pt-3 border-b ${isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200'}`}>{mapControls}</div>
              {/* Results panel (left) + full map (right) */}
              <div className="flex-1 flex min-h-0">
                {hotelSearch && (
                  <aside className={`w-96 shrink-0 flex flex-col border-r overflow-hidden ${isDark ? 'bg-gph-dark-card border-gph-dark-line' : 'bg-white border-gray-200'}`}>
                    <div className={`shrink-0 px-4 py-2 border-b ${dividerCls}`} role="tablist" aria-label="Results type">
                      <div className={`flex p-0.5 rounded-lg ${isDark ? 'bg-gph-dark-linesoft' : 'bg-gray-100'}`}>
                        {([['places', 'Places', false], ['hotels', 'Hotels', true]] as const).map(([id, label, on]) => (
                          <button
                            key={id}
                            type="button"
                            role="tab"
                            aria-selected={hotelSearchOn === on}
                            onClick={() => setHotelSearchOn(on)}
                            className={`flex-1 min-h-11 rounded-md text-xs font-semibold transition-colors ${
                              hotelSearchOn === on
                                ? isDark ? 'bg-gph-dark-card text-gph-dark-ink shadow-sm' : 'bg-white text-gray-900 shadow-sm'
                                : isDark ? 'text-gph-dark-muted' : 'text-gray-700'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {hotelSearchOn ? (
                      <>
                    <div className={`shrink-0 px-4 py-3 border-b ${dividerCls}`}>
                      <p className={`text-[10px] font-mono font-bold uppercase tracking-widest ${muted}`}>
                        Hotels in this area
                      </p>
                      <p className={`text-xs mt-0.5 ${muted}`}>
                        {hotelSearching ? 'Searching…' : `${hotelResults.length} stay${hotelResults.length === 1 ? '' : 's'} · ${trip.start_date} → ${trip.end_date}`}
                      </p>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                      {hotelSearching ? (
                        <HotelsLoading />
                      ) : hotelResults.length === 0 ? (
                        <p className={`text-xs py-10 text-center ${muted}`}>No stays found for this area on your dates.</p>
                      ) : (
                        hotelResults.map((sr) => {
                          const accId: string = sr.accommodation?.id ?? sr.id;
                          const saved = hotels.some((h) => h.item_id === accId);
                          return (
                            <MapHotelCard
                              key={sr.id}
                              searchResult={sr}
                              active={highlightedHotelId === accId}
                              saved={saved}
                              onOpen={() => setHotelDetail(sr)}
                              onAdd={() => addBookmark({ type: 'hotel', title: sr.accommodation?.name ?? 'Hotel', data: sr, item_id: accId })}
                              onHoverStart={() => setHighlightedHotelId(accId)}
                              onHoverEnd={() => setHighlightedHotelId((cur) => (cur === accId ? null : cur))}
                            />
                          );
                        })
                      )}
                    </div>
                      </>
                    ) : (
                      <>
                    <div className={`shrink-0 px-4 py-3 border-b ${dividerCls}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className={`text-[10px] font-mono font-bold uppercase tracking-widest ${muted}`}>
                            {addToDay ? `Add to Day ${days.indexOf(addToDay) + 1}` : 'Places in this area'}
                          </p>
                          <p className={`text-xs mt-0.5 ${muted}`}>
                            {nearbyQuery.isFetching ? 'Searching…' : `${nearbyPlaces.length} place${nearbyPlaces.length === 1 ? '' : 's'} within ${Math.round(nearbyCenter?.radius ?? 0)} km`}
                          </p>
                        </div>
                        {addToDay && (
                          <button type="button" onClick={() => setAddToDay(null)} className={`shrink-0 min-h-11 px-2 text-[11px] font-medium ${muted} hover:underline`}>
                            Clear day
                          </button>
                        )}
                      </div>
                      <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1" role="tablist" aria-label="Place category">
                        {NEARBY_CATEGORIES.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            role="tab"
                            aria-selected={nearbyCategory === c.id}
                            onClick={() => { setNearbyCategory(c.id); }}
                            className={`shrink-0 min-h-11 px-3 rounded-full text-[11px] font-semibold transition-colors ${
                              nearbyCategory === c.id ? 'bg-lime-500 text-black' : `border ${borderCls} ${ink}`
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3" data-testid="nearby-results">
                      {nearbyQuery.isFetching ? (
                        <HotelsLoading />
                      ) : nearbyQuery.isError ? (
                        <p className={`text-xs py-10 text-center ${muted}`}>Couldn&apos;t load places. Pan the map to retry.</p>
                      ) : nearbyPlaces.length === 0 ? (
                        <p className={`text-xs py-10 text-center ${muted}`}>No places found here. Zoom out or try another category.</p>
                      ) : (
                        nearbyPlaces.map((p) => (
                          <NearbyPlaceCard
                            key={p.id}
                            place={p}
                            active={highlightedHotelId === p.id || selectedPlaceId === p.id}
                            added={addedPlaceIds.has(p.id)}
                            addLabel={addToDay ? `Add to Day ${days.indexOf(addToDay) + 1}` : 'Add to trip'}
                            onAdd={() => addNearbyPlace(p)}
                            onSelect={() => setSelectedPlaceId(p.id)}
                            onHoverStart={() => setHighlightedHotelId(p.id)}
                            onHoverEnd={() => setHighlightedHotelId((cur) => (cur === p.id ? null : cur))}
                          />
                        ))
                      )}
                    </div>
                      </>
                    )}
                  </aside>
                )}

                <div className="flex-1 relative">
                  <GeoMap
                    markerVariant="dot"
                    lat={trip.destination_lat}
                    lng={trip.destination_lng}
                    destinationLabel={trip.destination}
                    isDark={isDark}
                    borderCls={borderCls}
                    header={false}
                    minimized={false}
                    onToggleMinimize={() => {}}
                    enableSearch
                    enablePoiPopup
                    showPinTabs
                    draggableMarkers
                    renderPinCard={renderTripPinCard}
                    zoomControls="hover-buttons"
                    hotelMarkers={hotelSearchOn ? hotelMarkers : placeMarkers}
                    onHotelMarkerClick={hotelSearchOn ? handleHotelMarkerClick : (id) => { setHighlightedHotelId(id); setSelectedPlaceId(id); }}
                    highlightedHotelId={hotelSearchOn ? highlightedHotelId : (highlightedHotelId ?? selectedPlaceId)}
                    onViewportSearch={handleViewportSearch}
                    routeStops={routeStops}
                    routeGeometry={routeGeometry}
                    initialPins={trip.pins ?? []}
                    onPinsChange={(pins) => updateTrip(trip.id, {
                      pins: pins.map((p) => ({ id: p.id, label: p.label ?? '', lng: p.lng, lat: p.lat, radius: p.radius })),
                    })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Weather — placeholder */}
          <div className={`rounded-xl border p-4 ${borderCls}`}>
            <p className={`text-[10px] font-mono font-bold uppercase tracking-widest mb-3 ${muted}`}>Weather · forecast</p>
            <div className="grid grid-cols-4 gap-2">
              {days.slice(0, 4).map((d) => {
                const { day } = parseDayParts(d);
                return (
                  <div key={d} className={`flex flex-col items-center gap-1 py-2.5 rounded-lg ${isDark ? 'bg-gph-dark-linesoft' : 'bg-gray-50'}`}>
                    <p className={`text-[9px] font-mono font-bold tracking-widest ${muted}`}>{day}</p>
                    <svg className="w-4 h-4 text-cv-amber-400" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2.25a.75.75 0 01.75.75v2.25a.75.75 0 01-1.5 0V3a.75.75 0 01.75-.75zM7.5 12a4.5 4.5 0 119 0 4.5 4.5 0 01-9 0zM18.894 6.166a.75.75 0 00-1.06-1.06l-1.591 1.59a.75.75 0 101.06 1.061l1.591-1.59zM21.75 12a.75.75 0 01-.75.75h-2.25a.75.75 0 010-1.5H21a.75.75 0 01.75.75zM17.834 18.894a.75.75 0 001.06-1.06l-1.59-1.591a.75.75 0 10-1.061 1.06l1.59 1.591zM12 18a.75.75 0 01.75.75V21a.75.75 0 01-1.5 0v-2.25A.75.75 0 0112 18zM7.758 17.303a.75.75 0 00-1.061-1.06l-1.591 1.59a.75.75 0 001.06 1.061l1.592-1.59zM6 12a.75.75 0 01-.75.75H3a.75.75 0 010-1.5h2.25A.75.75 0 016 12zM6.697 7.757a.75.75 0 001.06-1.06l-1.59-1.591a.75.75 0 00-1.061 1.06l1.59 1.591z" />
                    </svg>
                    <p className={`text-[11px] font-mono font-bold ${ink}`}>—</p>
                  </div>
                );
              })}
            </div>
            <p className={`text-[9px] font-mono text-center mt-2 ${muted}`}>Weather integration coming soon</p>
          </div>
        </aside>
      </div>

      {/* ── Flights ──────────────────────────────────────────────────────────── */}
      <section ref={flightsRef}>
        <SectionHead
          isDark={isDark}
          label={`Flights · ${flights.length} saved · ${bookedFlightCount} booked`}
          title="Flights you've shortlisted"
          right={
            <Link
              href={`/?destination=${encodeURIComponent(trip.destination)}&departDate=${trip.start_date}&returnDate=${trip.end_date}&tripType=roundtrip`}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors ${
                isDark ? 'border-gph-dark-line text-gph-dark-ink hover:bg-gph-dark-linesoft' : 'border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              + Search more
            </Link>
          }
        />
        <div className={`px-6 pb-10 ${isDark ? 'bg-gph-dark-card' : 'bg-white'}`}>
          {flights.length === 0 ? (
            <div className={`rounded-xl border-2 border-dashed flex flex-col items-center justify-center py-14 gap-3 ${isDark ? 'border-gph-dark-line' : 'border-gray-200'}`}>
              <svg className="w-8 h-8 opacity-20" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
              </svg>
              <p className={`text-sm font-semibold ${isDark ? 'text-gph-dark-muted' : 'text-gray-600'}`}>No flights saved yet</p>
              <p className={`text-xs ${isDark ? 'text-gph-dark-muted' : 'text-gray-600'}`}>Heart a flight from search to save it here</p>
              <Link
                href={`/flights?destination=${encodeURIComponent(trip.destination)}&departDate=${trip.start_date}&returnDate=${trip.end_date}&tripType=roundtrip`}
                className="px-4 py-2 rounded-lg bg-lime-500 hover:bg-lime-400 text-black text-xs font-bold transition-colors"
              >
                Search flights →
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {flights.map((bm) => (
                <div key={bm.id} className={`rounded-xl border overflow-hidden transition-colors ${
                  bookedFlights.has(bm.id)
                    ? isDark ? 'border-cv-blue-600 bg-cv-blue-950/30' : 'border-cv-blue-600 bg-cv-blue-50'
                    : isDark ? 'border-gph-dark-line' : 'border-gray-200'
                }`}>
                  <div className="p-4">
                    <FlightCard offer={bm.data} />
                  </div>
                  <div className={`flex items-center justify-between px-4 py-3 border-t ${dividerCls}`}>
                    <div className="flex items-center gap-2">
                      <BookedToggle booked={bookedFlights.has(bm.id)} onClick={() => toggleBookedFlight(bm.id)} isDark={isDark} />
                      <span className={`text-[10px] font-mono font-semibold ${muted}`}>Pts compare coming soon</span>
                    </div>
                    <button
                      onClick={() => {}}
                      className={`text-xs font-medium transition-colors ${isDark ? 'text-gph-dark-muted hover:text-red-400' : 'text-gray-400 hover:text-red-500'}`}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Hotels ───────────────────────────────────────────────────────────── */}
      <section ref={hotelsRef}>
        <SectionHead
          isDark={isDark}
          label={`Lodging · ${hotels.length} saved · ${bookedHotelCount} booked`}
          title="Stays you've shortlisted"
          right={
            <Link
              href={`/hotels?destination=${encodeURIComponent(trip.destination)}&lat=${trip.destination_lat ?? ''}&lng=${trip.destination_lng ?? ''}&checkIn=${trip.start_date}&checkOut=${trip.end_date}&adults=${trip.travelers.adults}&children=${trip.travelers.children}`}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors ${
                isDark ? 'border-gph-dark-line text-gph-dark-ink hover:bg-gph-dark-linesoft' : 'border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              + Search more
            </Link>
          }
        />
        <div className={`px-6 pb-10 ${isDark ? 'bg-gph-dark-card' : 'bg-white'}`}>
          {/* Hotel-mode search results are highlighted on the map (not listed here). */}
          {hotels.length === 0 ? (
            <div className={`rounded-xl border-2 border-dashed flex flex-col items-center justify-center py-14 gap-3 ${isDark ? 'border-gph-dark-line' : 'border-gray-200'}`}>
              <svg className="w-8 h-8 opacity-20" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21" />
              </svg>
              <p className={`text-sm font-semibold ${isDark ? 'text-gph-dark-muted' : 'text-gray-600'}`}>No hotels saved yet</p>
              <p className={`text-xs ${isDark ? 'text-gph-dark-muted' : 'text-gray-600'}`}>Heart a hotel from search to save it here</p>
              <Link
                href={`/hotels?destination=${encodeURIComponent(trip.destination)}&lat=${trip.destination_lat ?? ''}&lng=${trip.destination_lng ?? ''}&checkIn=${trip.start_date}&checkOut=${trip.end_date}&adults=${trip.travelers.adults}`}
                className="px-4 py-2 rounded-lg bg-lime-500 hover:bg-lime-400 text-black text-xs font-bold transition-colors"
              >
                Search hotels →
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {hotels.map((bm) => (
                <div key={bm.id} data-testid="saved-hotel" className={`rounded-xl border overflow-hidden transition-colors ${
                  bm.booking
                    ? isDark ? 'border-cv-blue-600 bg-cv-blue-950/30' : 'border-cv-blue-600 bg-cv-blue-50'
                    : isDark ? 'border-gph-dark-line' : 'border-gray-200'
                }`}>
                  <div className="p-4">
                    <HotelCard searchResult={bm.data} defaultCollapsed onOpenDetail={setHotelDetail} />
                  </div>
                  <div className={`flex flex-wrap items-center justify-between gap-y-2 px-4 py-3 border-t ${dividerCls}`}>
                    <div className="flex flex-wrap items-center gap-3">
                      <BookedToggle booked={!!bm.booking} onClick={() => toggleBookedHotel(bm.id)} isDark={isDark} />
                      {bm.booking && (
                        <div className="flex items-center gap-1.5">
                          <label className="sr-only" htmlFor={`checkin-${bm.id}`}>Check-in date for {bm.title}</label>
                          <input
                            id={`checkin-${bm.id}`}
                            type="date"
                            value={bm.booking.check_in}
                            min={trip.start_date}
                            max={trip.end_date}
                            onChange={(e) => setHotelBookingDate(bm.id, 'check_in', e.target.value)}
                            className={`min-h-11 px-2 rounded-md border text-xs font-mono ${
                              isDark ? 'bg-gph-dark-bg border-gph-dark-line text-gph-dark-ink' : 'bg-white border-gray-300 text-gray-900'
                            }`}
                          />
                          <span className={`text-xs ${muted}`} aria-hidden>→</span>
                          <label className="sr-only" htmlFor={`checkout-${bm.id}`}>Check-out date for {bm.title}</label>
                          <input
                            id={`checkout-${bm.id}`}
                            type="date"
                            value={bm.booking.check_out}
                            min={bm.booking.check_in}
                            max={trip.end_date}
                            onChange={(e) => setHotelBookingDate(bm.id, 'check_out', e.target.value)}
                            className={`min-h-11 px-2 rounded-md border text-xs font-mono ${
                              isDark ? 'bg-gph-dark-bg border-gph-dark-line text-gph-dark-ink' : 'bg-white border-gray-300 text-gray-900'
                            }`}
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => setHotelDetail(bm.data)}
                        className={`text-xs font-semibold transition-colors ${isDark ? 'text-cv-lime-400 hover:text-cv-lime-500' : 'text-cv-lime-700 hover:underline'}`}
                      >
                        Compare points →
                      </button>
                    </div>
                    <button
                      onClick={() => removeBookmark(bm.id)}
                      className={`text-xs font-medium transition-colors ${isDark ? 'text-gph-dark-muted hover:text-red-400' : 'text-gray-600 hover:text-red-600'}`}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Budget — placeholder ─────────────────────────────────────────────── */}
      <section ref={budgetRef}>
        <SectionHead
          isDark={isDark}
          label="Budget · points + cash"
          title="The numbers behind it"
        />
        <PlaceholderSection
          isDark={isDark}
          label="Budget tracking"
          description="Automatic cost aggregation from your booked flights, hotels, and itinerary stops — with a points vs. cash breakdown — coming soon."
        />
      </section>

      {/* ── Notes — placeholder ──────────────────────────────────────────────── */}
      <section ref={notesRef}>
        <SectionHead
          isDark={isDark}
          label="Notes · derived from your plan"
          title="What you wrote down"
        />
        <PlaceholderSection
          isDark={isDark}
          label="Trip notes"
          description="Notes anchored to flights, hotels, and itinerary stops will be aggregated here automatically. Add notes inside each section above."
        />
      </section>
      </main>

      {/* ── Footer ──────────────────────────────────────────────────────────── */}
      <footer className={`flex items-center justify-between px-6 py-5 border-t font-mono text-[11px] font-bold tracking-[0.06em] ${
        isDark ? 'bg-gph-dark-navy border-gph-dark-line text-gph-dark-muted' : 'bg-gray-900 border-gray-800 text-gray-300'
      }`}>
        <span className="text-white opacity-60">COVELO · {trip.destination.split(',')[0].toUpperCase()} · Continue building this trip →</span>
        <Link href="/trip-planner" className="text-white opacity-70 hover:opacity-100 transition-opacity">
          All trips ↗
        </Link>
      </footer>

      {/* Hotel points-comparison popup (shared by search results + saved stays). */}
      {hotelDetail && (
        <HotelDetailModal searchResult={hotelDetail} onClose={() => setHotelDetail(null)} />
      )}
    </div>
  );
}
