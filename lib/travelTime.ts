// Client-safe travel-time types + formatting (lib/routes.ts is server-only).
export type TravelMode = 'walking' | 'driving' | 'transit';

export interface TravelTime {
  duration: number; // seconds
  distance: number; // metres
}

/** "12 min", "1 h 05 min". */
export function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')} min`;
}
