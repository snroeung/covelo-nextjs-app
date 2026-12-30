'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  createTrip, deleteTrip, loadTrips, updateTrip as localUpdate,
  loadTripsFromDb, upsertTripToDb, deleteTripFromDb, migrateLocalTripsToDb, tripsHaveSavedColumns,
  scheduleFromPool, type Trip, type Activity, type TripPin,
} from '@/lib/trips';

type DbClient = Awaited<ReturnType<typeof import('@/lib/supabase/client').createClient>>;

export function useTrips() {
  const { user }  = useAuth();
  const [trips, setTrips]       = useState<Trip[]>([]);
  const [syncing, setSyncing]   = useState(false);
  // Whether saved flights and stays can live on the trip. Signed out they always can (the
  // trip is in browser storage); signed in, only once the database has migration 039.
  const [savedOnTrip, setSavedOnTrip] = useState(false);
  const dbRef = useRef<DbClient | null>(null);

  // ── Bootstrap: load trips from the right source when auth state settles ─────
  useEffect(() => {
    let cancelled = false;

    async function boot() {
      if (user) {
        // Signed in — use Supabase
        const { createClient } = await import('@/lib/supabase/client');
        const db = createClient();
        dbRef.current = db;

        setSyncing(true);

        const hasSavedColumns = await tripsHaveSavedColumns(db);
        if (cancelled) return;
        setSavedOnTrip(hasSavedColumns);

        // Migrate any pre-auth localStorage trips first, then load from DB
        await migrateLocalTripsToDb(db, user.id);
        if (cancelled) return;

        const remote = await loadTripsFromDb(db, user.id);
        if (!cancelled) setTrips(remote);
        setSyncing(false);
      } else {
        // Not signed in — fall back to localStorage
        dbRef.current = null;
        setSavedOnTrip(true);
        setTrips(
          loadTrips().map((t) => ({
            ...t,
            activities:     t.activities     ?? [],
            pins:           t.pins           ?? [],
            itinerary_days: t.itinerary_days ?? {},
            saved_flights:  t.saved_flights  ?? [],
            saved_stays:    t.saved_stays    ?? [],
          }))
        );
      }
    }

    boot();
    return () => { cancelled = true; };
  }, [user]);

  // ── Helpers: write to Supabase or localStorage depending on auth ────────────

  async function persist(trip: Trip) {
    if (dbRef.current) {
      await upsertTripToDb(dbRef.current, trip);
    } else {
      localUpdate(trip.id, trip);
    }
  }

  // ── Public API ───────────────────────────────────────────────────────────────

  const addTrip = useCallback(async (input: Omit<Trip, 'id' | 'user_id' | 'created_at' | 'activities' | 'pins'>) => {
    if (dbRef.current && user) {
      const trip: Trip = {
        ...input,
        activities:     [],
        pins:           [],
        itinerary_days: {},
        saved_flights:  [],
        saved_stays:    [],
        id:             crypto.randomUUID(),
        user_id:        user.id,
        created_at:     new Date().toISOString(),
      };
      await upsertTripToDb(dbRef.current, trip);
      setTrips((prev) => [trip, ...prev]);
      return trip;
    }
    // Unauthenticated — localStorage path
    const trip = createTrip(input);
    setTrips((prev) => [...prev, trip]);
    return trip;
  }, [user]);

  const removeTrip = useCallback(async (id: string) => {
    if (dbRef.current) {
      await deleteTripFromDb(dbRef.current, id);
    } else {
      deleteTrip(id);
    }
    setTrips((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateTrip = useCallback(async (id: string, updates: Partial<Omit<Trip, 'id' | 'user_id' | 'created_at'>>) => {
    setTrips((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, ...updates } : t));
      const updated = next.find((t) => t.id === id);
      if (updated) persist(updated);
      return next;
    });
  }, []);

  /** Changes a trip from its current state, so back-to-back changes don't overwrite each other. */
  const patchTrip = useCallback((id: string, change: (trip: Trip) => Partial<Omit<Trip, 'id' | 'user_id' | 'created_at'>>) => {
    setTrips((prev) => {
      const current = prev.find((t) => t.id === id);
      if (!current) return prev;
      const updated = { ...current, ...change(current) };
      persist(updated);
      return prev.map((t) => (t.id === id ? updated : t));
    });
  }, []);

  const addActivity = useCallback((
    tripId: string,
    name: string,
    address: string,
    coords?: { lat?: number; lng?: number; pin_id?: string },
  ): string => {
    const newActivity: Activity = {
      id:       crypto.randomUUID(),
      name,
      address,
      added_at: new Date().toISOString(),
      ...(coords?.lat != null && coords?.lng != null
        ? { lat: coords.lat, lng: coords.lng }
        : {}),
      ...(coords?.pin_id ? { pin_id: coords.pin_id } : {}),
    };
    setTrips((prev) => {
      const next = prev.map((t) =>
        t.id === tripId ? { ...t, activities: [...(t.activities ?? []), newActivity] } : t
      );
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
    return newActivity.id;
  }, []);

  const addPin = useCallback((tripId: string, pin: TripPin) => {
    setTrips((prev) => {
      const next = prev.map((t) => {
        if (t.id !== tripId) return t;
        const pins = t.pins ?? [];
        if (pins.some((p) => p.id === pin.id)) return t;
        return { ...t, pins: [...pins, pin] };
      });
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
  }, []);

  const updatePin = useCallback((tripId: string, pinId: string, patch: Partial<Omit<TripPin, 'id'>>) => {
    setTrips((prev) => {
      const next = prev.map((t) =>
        t.id === tripId
          ? { ...t, pins: (t.pins ?? []).map((p) => p.id === pinId ? { ...p, ...patch } : p) }
          : t
      );
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
  }, []);

  const patchActivity = useCallback((tripId: string, activityId: string, patch: Partial<Omit<Activity, 'id' | 'added_at'>>) => {
    setTrips((prev) => {
      const next = prev.map((t) =>
        t.id === tripId
          ? { ...t, activities: (t.activities ?? []).map((a) => a.id === activityId ? { ...a, ...patch } : a) }
          : t
      );
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
  }, []);

  const removeActivity = useCallback((tripId: string, activityId: string) => {
    setTrips((prev) => {
      const next = prev.map((t) =>
        t.id === tripId ? { ...t, activities: (t.activities ?? []).filter((a) => a.id !== activityId) } : t
      );
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
  }, []);

  const assignActivityToDay = useCallback((tripId: string, date: string, activity: Activity) => {
    setTrips((prev) => {
      const next = prev.map((t) => {
        if (t.id !== tripId) return t;
        const days = t.itinerary_days ?? {};
        const existing = days[date] ?? [];
        if (existing.some((a) => a.id === activity.id)) return t;
        return { ...t, itinerary_days: { ...days, [date]: [...existing, activity] } };
      });
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
  }, []);

  // Pool → day as one state update and one save (no add-then-remove race).
  const scheduleActivityFromPool = useCallback((tripId: string, date: string, activityId: string) => {
    setTrips((prev) => {
      const current = prev.find((t) => t.id === tripId);
      if (!current) return prev;
      const updated = scheduleFromPool(current, date, activityId);
      if (updated === current) return prev;
      persist(updated);
      return prev.map((t) => (t.id === tripId ? updated : t));
    });
  }, []);

  const removeActivityFromDay = useCallback((tripId: string, date: string, activityId: string) => {
    setTrips((prev) => {
      const next = prev.map((t) => {
        if (t.id !== tripId) return t;
        const days = t.itinerary_days ?? {};
        return { ...t, itinerary_days: { ...days, [date]: (days[date] ?? []).filter((a) => a.id !== activityId) } };
      });
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
  }, []);

  const patchItineraryActivity = useCallback((tripId: string, date: string, activityId: string, patch: Partial<Omit<Activity, 'id' | 'added_at'>>) => {
    setTrips((prev) => {
      const next = prev.map((t) => {
        if (t.id !== tripId) return t;
        const days = t.itinerary_days ?? {};
        return {
          ...t,
          itinerary_days: {
            ...days,
            [date]: (days[date] ?? []).map((a) => a.id === activityId ? { ...a, ...patch } : a),
          },
        };
      });
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
  }, []);

  const reorderActivityInDay = useCallback((tripId: string, date: string, fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setTrips((prev) => {
      const next = prev.map((t) => {
        if (t.id !== tripId) return t;
        const days = t.itinerary_days ?? {};
        const items = [...(days[date] ?? [])];
        const [moved] = items.splice(fromIndex, 1);
        const insertAt = toIndex > fromIndex ? toIndex - 1 : toIndex;
        items.splice(insertAt, 0, moved);
        return { ...t, itinerary_days: { ...days, [date]: items } };
      });
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
  }, []);

  const moveActivityToDay = useCallback((tripId: string, sourceDate: string, targetDate: string, activityId: string, targetIndex: number) => {
    setTrips((prev) => {
      const next = prev.map((t) => {
        if (t.id !== tripId) return t;
        const days = t.itinerary_days ?? {};
        const sourceItems = [...(days[sourceDate] ?? [])];
        const actIdx = sourceItems.findIndex((a) => a.id === activityId);
        if (actIdx === -1) return t;
        const [activity] = sourceItems.splice(actIdx, 1);
        const targetItems = [...(days[targetDate] ?? [])];
        targetItems.splice(targetIndex, 0, activity);
        return { ...t, itinerary_days: { ...days, [sourceDate]: sourceItems, [targetDate]: targetItems } };
      });
      const trip = next.find((t) => t.id === tripId);
      if (trip) persist(trip);
      return next;
    });
  }, []);

  return {
    trips, syncing, savedOnTrip,
    addTrip, removeTrip, updateTrip, patchTrip,
    addPin, updatePin,
    addActivity, patchActivity, removeActivity,
    assignActivityToDay, scheduleActivityFromPool, removeActivityFromDay, patchItineraryActivity,
    reorderActivityInDay, moveActivityToDay,
  };
}
