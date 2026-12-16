import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Seeds a signed-out localStorage trip with timed stops and stubs the
// Google Routes-backed tRPC call so no billed request is made.
const TRIP_ID = 'e2e-travel-pill-trip';

function seedTrip() {
  const now = new Date().toISOString();
  const stop = (name: string, lat: number, lng: number, time: string) => ({
    id: crypto.randomUUID(), name, address: `${name}, Paris`, lat, lng, time, duration: '01:00',
    price: 0, price_type: 'per_person', added_at: now,
  });
  const userId = localStorage.getItem('covelo_user_id') || crypto.randomUUID();
  localStorage.setItem('covelo_user_id', userId);
  const trip = {
    id: 'e2e-travel-pill-trip', title: 'Travel pill trip', destination: 'Paris, France',
    destination_lat: 48.8566, destination_lng: 2.3522,
    start_date: '2026-12-14', end_date: '2026-12-14',
    travelers: { adults: 2, children: 0, pets: 0 },
    activities: [], pins: [],
    itinerary_days: {
      '2026-12-14': [
        stop('Louvre Museum', 48.8606, 2.3376, '10:00'),
        stop('Jardin des Tuileries', 48.8635, 2.3275, '13:30'),
        stop('Musée d’Orsay', 48.86, 2.3266, '16:45'),
      ],
    },
    user_id: userId, created_at: now,
  };
  const others = JSON.parse(localStorage.getItem('covelo_trips') || '[]')
    .filter((t: { id: string }) => t.id !== trip.id);
  localStorage.setItem('covelo_trips', JSON.stringify([...others, trip]));
}
test.describe('Travel-time pills between itinerary stops', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('shows a drive time between consecutive stops and can switch mode', async ({ page }) => {
    const modes: string[] = [];
    await page.route('**/api/trpc/places.travelTime*', async (route) => {
      const url = new URL(route.request().url());
      const input = JSON.parse(url.searchParams.get('input') ?? '{}')['0'] ?? {};
      modes.push(input.mode);
      const secs = input.mode === 'walking' ? 2700 : 720;
      await route.fulfill({ json: [{ result: { data: { duration: secs, distance: 3400 } } }] });
    });

    await page.addInitScript(seedTrip);
    await page.goto(`/trip-planner/${TRIP_ID}`);

    const pills = page.getByTestId('travel-pill');
    // 3 stops → 2 pills.
    await expect(pills.first()).toBeVisible({ timeout: 20_000 });
    await expect(pills.first().getByTestId('travel-time')).toContainText('12 min');
    expect(modes[0]).toBe('driving');

    await pills.first().getByRole('combobox', { name: 'Travel mode to next stop' }).selectOption('walking');
    await expect(pills.first().getByTestId('travel-time')).toContainText('45 min');

    const results = await new AxeBuilder({ page }).include('[data-testid="travel-pill"]').analyze();
    expect(results.violations).toEqual([]);
  });
});
