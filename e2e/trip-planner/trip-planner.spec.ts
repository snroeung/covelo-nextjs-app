import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createTestTrip, deleteTestTrip } from '../utils/admin-helpers';

// Saved-pin tabs above the map. Matched by test id — other titled buttons
// (e.g. the day-route pills) would otherwise be picked up.
function pinTabs(page: Page) {
  return page.getByTestId('pin-tab');
}

test.describe.serial('Trip planner detail page', () => {
  let tripUrl: string | null = null;

  test.afterAll(async ({ browser }) => {
    // browser.newPage() has no project storageState — open an authenticated
    // context explicitly so cleanup can navigate /trip-planner regardless of
    // whether earlier tests passed or failed.
    const context = await browser.newContext({ storageState: 'e2e/.auth/admin.json' });
    const page = await context.newPage();
    await deleteTestTrip(page);
    await context.close();
  });

  test('creates a new test trip', async ({ page }) => {
    tripUrl = await createTestTrip(page);
    expect(tripUrl).toBeTruthy();
  });

  test('loads and passes accessibility checks', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);
    await expect(page.getByRole('heading', { name: /Itinerary/ })).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('clicking the destination pin opens its card, and clicking the map background closes it', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);

    const tabs = pinTabs(page);
    await tabs.first().waitFor({ state: 'visible', timeout: 15_000 });
    await tabs.first().click();

    const pinCard = page.getByTestId('map-pin-card');
    await expect(pinCard).toBeVisible({ timeout: 10_000 });
    await expect(pinCard.getByRole('button', { name: 'Add to trip' })).toBeVisible();

    const mapCanvas = page.locator('.mapboxgl-canvas').first();
    await mapCanvas.click({ position: { x: 5, y: 5 } });
    await expect(pinCard).not.toBeVisible();
  });

  test('switching between pins shows each pin\'s own data, not the previously selected pin\'s', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);

    const tabs = pinTabs(page);
    await tabs.first().waitFor({ state: 'visible', timeout: 15_000 });
    const defaultLabel = await tabs.first().getAttribute('title');

    // Add a second, unrelated pin via map search.
    const searchInput = page.getByPlaceholder('Search a place to add…');
    await searchInput.fill('Eiffel Tower');
    const firstResult = page.getByRole('button').filter({ hasText: /Eiffel/i }).first();
    await firstResult.waitFor({ state: 'visible', timeout: 10_000 });
    await firstResult.click();

    const pinCard = page.getByTestId('map-pin-card');
    await expect(pinCard).toBeVisible({ timeout: 10_000 });
    await expect(pinCard).toContainText(/Eiffel/i);

    // A searched place is a transient preview until saved — then it becomes a tab.
    await expect(tabs).toHaveCount(1);
    await pinCard.getByRole('button', { name: /save pin to trip/i }).click();
    await expect(tabs).toHaveCount(2);

    // Switch back to the original pin — its card must show its own data, not Eiffel Tower's.
    await tabs.first().click();
    await expect(pinCard).toBeVisible({ timeout: 10_000 });
    await expect(pinCard).not.toContainText(/Eiffel/i);

    // Switch forward again — must show Eiffel Tower's data again, not the default pin's.
    await tabs.last().click();
    await expect(pinCard).toContainText(/Eiffel/i, { timeout: 10_000 });
    if (defaultLabel) await expect(pinCard).not.toContainText(defaultLabel);
  });

  test('"Add to trip" adds the pin as an unscheduled activity', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);

    const tabs = pinTabs(page);
    await tabs.first().waitFor({ state: 'visible', timeout: 15_000 });
    await tabs.first().click();

    const pinCard = page.getByTestId('map-pin-card');
    await expect(pinCard).toBeVisible({ timeout: 10_000 });
    await pinCard.getByRole('button', { name: 'Add to trip' }).click();

    await expect(page.getByText('Things to Do · not yet scheduled')).toBeVisible({ timeout: 10_000 });
  });

  test('hotel search is off by default; switching it on shows hotel price pins alongside place pins', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);

    await expect(page.getByPlaceholder(/search a place to add/i).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /^Hotel$/ })).toHaveCount(0);

    // Hotel search is off by default — no price pins until it's switched on.
    const hotelSwitch = page.getByRole('switch', { name: /hotel search/i });
    await expect(hotelSwitch).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('.mapboxgl-marker').filter({ hasText: /^\$\d/ })).toHaveCount(0);

    await hotelSwitch.click();
    await expect(hotelSwitch).toHaveAttribute('aria-checked', 'true');
    await expect(
      page.locator('.mapboxgl-marker').filter({ hasText: /^\$\d/ }).first(),
    ).toBeVisible({ timeout: 30_000 });

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('the day-route selector lists an Off control and a pill per trip day', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);

    await expect(page.getByRole('button', { name: /^Off$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Day 1$/ })).toBeVisible();
  });

  test('marking a saved hotel booked adds stay dates and shows it on each itinerary day', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);
    const tripId = tripUrl!.split('/').pop()!;

    // Seed a saved hotel bookmark (no live Duffel search needed).
    await page.evaluate((id) => {
      const bm = {
        id: 'e2e-hotel', trip_id: id, type: 'hotel', item_id: 'e2e-acc', title: 'E2E Test Hotel',
        saved_at: new Date().toISOString(),
        data: {
          id: 'e2e-sr', accommodation: { id: 'e2e-acc', name: 'E2E Test Hotel', rating: 4, photos: [], amenities: [] },
          check_in_date: '2026-12-01', check_out_date: '2026-12-02',
          cheapest_rate_total_amount: '200', cheapest_rate_currency: 'USD',
        },
      };
      const all = JSON.parse(localStorage.getItem('covelo_bookmarks') ?? '[]');
      localStorage.setItem('covelo_bookmarks', JSON.stringify([...all.filter((b: { id: string }) => b.id !== bm.id), bm]));
    }, tripId);
    await page.reload();

    const hotel = page.getByTestId('saved-hotel').filter({ hasText: 'E2E Test Hotel' });
    await hotel.getByRole('button', { name: /mark booked/i }).click();

    // Dates appear beside the toggle, defaulting to the whole trip.
    const checkIn = hotel.getByLabel(/check-in date for/i);
    const checkOut = hotel.getByLabel(/check-out date for/i);
    await expect(checkIn).toBeVisible();
    await expect(checkOut).toBeVisible();

    // createTestTrip makes a 3-night trip → 4 days: check-in, 2× staying, check-out.
    const stays = page.getByTestId('day-hotel-stay');
    await expect(stays).toHaveCount(4);
    await expect(stays.first()).toContainText(/check-in/i);
    await expect(stays.last()).toContainText(/check-out/i);

    // Expanding a stay shows its details; the room type is editable and shared across days.
    await stays.first().getByRole('button', { name: /E2E Test Hotel/ }).click();
    const details = stays.first().getByTestId('day-hotel-stay-details');
    await expect(details).toContainText(/3 nights/);
    await details.getByLabel(/room type/i).fill('Deluxe King');
    await stays.nth(1).getByRole('button', { name: /E2E Test Hotel/ }).click();
    await expect(stays.nth(1).getByLabel(/room type/i)).toHaveValue('Deluxe King');
    await expect(stays.first()).toContainText('E2E Test Hotel');

    // Shortening the stay to one night drops it from later days.
    await checkOut.fill(await checkIn.inputValue());
    await expect(stays).toHaveCount(1);

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await page.evaluate(() => {
      const all = JSON.parse(localStorage.getItem('covelo_bookmarks') ?? '[]');
      localStorage.setItem('covelo_bookmarks', JSON.stringify(all.filter((b: { id: string }) => b.id !== 'e2e-hotel')));
    });
  });

  test('scheduling a thing-to-do onto a day moves it out of the Things to Do pool', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);

    await expect(page.getByText('Things to Do · not yet scheduled')).toBeVisible({ timeout: 10_000 });

    const firstTodo = page.getByTestId('todo-activity').first();
    const activityName = (await firstTodo.getByTestId('todo-activity-name').innerText()).trim();
    expect(activityName.length).toBeGreaterThan(0);
    const countBefore = await page.getByTestId('todo-activity').count();

    // Open the row's kebab menu → "Move to Itinerary" → first available day.
    await firstTodo.locator('.activity-menu button').first().click();
    await page.getByRole('button', { name: /move to itinerary/i }).click();
    await page
      .getByRole('button', { name: /Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday/ })
      .first()
      .click();

    // Move-out: that activity no longer appears in the pool.
    await expect(
      page.getByTestId('todo-activity').filter({ hasText: activityName }),
    ).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByTestId('todo-activity')).toHaveCount(countBefore - 1);
  });
  test('the trips rail tabs switch with the arrow, Home and End keys', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto('/trip-planner');

    const tabs = page.getByRole('tablist', { name: 'Trips' });
    const active = tabs.getByRole('tab', { name: /continue planning/i });
    const archived = tabs.getByRole('tab', { name: /archived/i });
    await expect(active).toHaveAttribute('aria-selected', 'true', { timeout: 10_000 });
    await expect(archived).toHaveAttribute('tabindex', '-1');
    await expect(archived).not.toHaveAttribute('aria-controls', /.+/);

    await active.focus();
    await page.keyboard.press('ArrowRight');
    await expect(archived).toHaveAttribute('aria-selected', 'true');
    await expect(archived).toBeFocused();
    await expect(page.getByRole('tabpanel')).toHaveAttribute('id', 'rail-panel-archived');

    await page.keyboard.press('Home');
    await expect(active).toHaveAttribute('aria-selected', 'true');
    await expect(active).toBeFocused();

    await page.keyboard.press('End');
    await expect(archived).toBeFocused();

    const results = await new AxeBuilder({ page }).include('[role="tablist"]').analyze();
    expect(results.violations).toEqual([]);
  });
});
