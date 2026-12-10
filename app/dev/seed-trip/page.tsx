'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { seedDemoTrip } from '@/lib/dev/seedDemoTrip';

// Dev-only helper: visit /dev/seed-trip to create the demo Paris trip.
export default function SeedTripPage() {
  const router = useRouter();
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return;
    router.replace(`/trip-planner/${seedDemoTrip()}`);
  }, [router]);
  return <p className="p-8 text-sm">Seeding demo trip…</p>;
}
