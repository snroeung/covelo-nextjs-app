import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Uses the dev-only /dev/seed-trip demo trip (localStorage, signed out) and stubs the
// Google Routes-backed tRPC call so no billed request is made.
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

    await page.goto('/dev/seed-trip');
    await page.waitForURL(/trip-planner\/demo-paris/);

    const pills = page.getByTestId('travel-pill');
    // Day 1 has 4 stops → 3 pills; other days add more.
    await expect(pills.first()).toBeVisible({ timeout: 20_000 });
    await expect(pills.first().getByTestId('travel-time')).toContainText('12 min');
    expect(modes[0]).toBe('driving');

    await pills.first().getByRole('combobox', { name: 'Travel mode to next stop' }).selectOption('walking');
    await expect(pills.first().getByTestId('travel-time')).toContainText('45 min');

    const results = await new AxeBuilder({ page }).include('[data-testid="travel-pill"]').analyze();
    expect(results.violations).toEqual([]);
  });
});
