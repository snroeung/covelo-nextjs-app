import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createTestTrip, deleteTestTrip, stubTrpcQuery } from '../utils/admin-helpers';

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

  test('a searched place opens a preview card with no save-pin button, and switching to a saved pin shows its own data', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);

    const tabs = pinTabs(page);
    await tabs.first().waitFor({ state: 'visible', timeout: 15_000 });

    const searchInput = page.getByPlaceholder('Search a place to add…');
    await searchInput.fill('Eiffel Tower');
    const firstResult = page.getByRole('button').filter({ hasText: /Eiffel/i }).first();
    await firstResult.waitFor({ state: 'visible', timeout: 10_000 });
    await firstResult.click();

    const pinCard = page.getByTestId('map-pin-card');
    await expect(pinCard).toBeVisible({ timeout: 10_000 });
    await expect(pinCard).toContainText(/Eiffel/i);

    // Searched places are previews only: add to the trip, never "save pin".
    await expect(pinCard.getByRole('button', { name: /save pin to trip/i })).toHaveCount(0);
    await expect(tabs).toHaveCount(1);

    // The saved pin's card must show its own data, not Eiffel Tower's.
    await tabs.first().click();
    await expect(pinCard).toBeVisible({ timeout: 10_000 });
    await expect(pinCard).not.toContainText(/Eiffel/i);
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

    // The card (and its photo) closes once added.
    await expect(pinCard).toHaveCount(0);
    await expect(page.getByText('Things to Do · not yet scheduled')).toBeVisible({ timeout: 10_000 });
  });

  test('hotels come from the Places panel: no hotel price search, a Hotels chip, and Lodging opens it', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    const lodging = {
      id: 'e2e-lodging', name: 'E2E Harbor Hotel', address: '1 Dock St', lat: 39.95, lng: -75.16,
      kind: 'Hotel', photoUrl: null,
    };
    const categories: string[] = [];
    await stubTrpcQuery(page, 'places.nearby', (input) => {
      categories.push(String(input.category));
      return input.category === 'hotels' ? [lodging] : [];
    });
    await page.goto(tripUrl!);

    await expect(page.getByPlaceholder(/search a place to add/i).first()).toBeVisible({ timeout: 15_000 });
    // The paid hotel price search is gone: no switch, no price pins.
    await expect(page.getByRole('switch', { name: /hotel search/i })).toHaveCount(0);
    await expect(page.locator('.mapboxgl-marker').filter({ hasText: /^\$\d/ })).toHaveCount(0);

    // Lodging section opens the expanded map on the Hotels category.
    await page.getByTestId('find-hotels-on-map').click();
    const hotelsChip = page.getByRole('tab', { name: 'Hotels' });
    await expect(hotelsChip).toHaveAttribute('aria-selected', 'true');
    // Results panel has no Places/Hotels price-search switcher any more.
    await expect(page.getByRole('tablist', { name: 'Results type' })).toHaveCount(0);

    const results = page.getByTestId('nearby-results');
    await expect(results).toContainText('E2E Harbor Hotel', { timeout: 15_000 });

    // A hotel pin's card only offers a stay, never an itinerary stop.
    await page.locator('.mapboxgl-marker[title="E2E Harbor Hotel"]').dispatchEvent('click');
    const pinCard = page.getByTestId('map-pin-card');
    await expect(pinCard.getByRole('button', { name: 'Add to stays' })).toBeVisible();
    await expect(pinCard.getByRole('button', { name: 'Add to trip' })).toHaveCount(0);
    expect(categories).toContain('hotels');

    // Adding a hotel shortlists it under Lodging, not in the itinerary.
    const hotelRow = results.getByTestId('nearby-place').filter({ hasText: 'E2E Harbor Hotel' });
    await pinCard.getByRole('button', { name: 'Add to stays' }).click();
    await expect(pinCard).toHaveCount(0);
    await expect(hotelRow.getByRole('button', { name: /added/i })).toBeDisabled();

    // The saved stay behind the map must not paint through it.
    const covered = await page.getByTestId('saved-hotel').filter({ hasText: 'E2E Harbor Hotel' })
      .evaluate((card) => [card, ...card.querySelectorAll('*')].every((el) => {
        const r = el.getBoundingClientRect();
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        if (!r.width || !r.height || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return true;
        return !!document.elementFromPoint(x, y)?.closest('[data-testid="map-overlay"]');
      }));
    expect(covered).toBe(true);
    await page.getByRole('button', { name: /collapse/i }).click();
    await expect(page.getByTestId('saved-hotel').filter({ hasText: 'E2E Harbor Hotel' })).toBeVisible();
    await expect(page.getByText('Things to Do · not yet scheduled').locator('..')).not.toContainText('E2E Harbor Hotel');

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);

    // Saved stays live on the trip now: clean up the way a traveller would.
    const savedHotel = page.getByTestId('saved-hotel').filter({ hasText: 'E2E Harbor Hotel' });
    await savedHotel.getByRole('button', { name: 'Remove' }).click();
    await expect(savedHotel).toHaveCount(0);
  });

  test('a flight typed in by hand is saved under Flights you\'ve saved', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);

    await page.getByTestId('add-flight').click();
    const form = page.getByTestId('manual-flight-form');
    await expect(form).toBeVisible();
    await form.getByRole('button', { name: 'One way' }).click();

    // Saving with missing fields highlights each one in place; the optional ones stay unmarked.
    await form.getByRole('button', { name: 'Save flight' }).click();
    await expect(form.getByRole('alert')).toContainText(/fix the 5 highlighted fields/i);
    const airline = form.getByRole('combobox', { name: /^Airline/ }); // name gains the error text once shown
    await expect(airline).toHaveAttribute('aria-invalid', 'true');
    await expect(airline).toBeFocused();
    await expect(form.getByLabel('Flight number')).not.toHaveAttribute('aria-invalid', 'true');
    await expect(form.getByTestId('field-error')).toHaveCount(5);

    // Airline is a dropdown of the transfer partners' airlines, with Other for anything else.
    await expect(airline.getByRole('option', { name: 'United Airlines' })).toHaveCount(1);
    await airline.selectOption('other');
    await form.getByLabel('Airline name').fill('E2E Air');
    await form.getByLabel('Flight number').fill('UA 1532');
    // From uses the airport lookup: type a city, pick the airport.
    await form.getByLabel('From').fill('philadelphia');
    await form.getByRole('option', { name: /PHL/ }).first().click();
    await expect(form.getByLabel('From')).toHaveValue(/^PHL · /);
    await form.getByLabel('To').fill('SFO');
    await form.getByLabel('Departs').fill('2027-03-04');
    await form.getByLabel('Outbound departure time').fill('08:05');
    await form.getByLabel('Arrives').fill('2027-03-04');
    await form.getByLabel('Outbound arrival time').fill('11:32');
    await form.getByLabel('Price you paid (optional)').fill('312');
    await expect(form.getByTestId('field-error')).toHaveCount(0);

    const axe = await new AxeBuilder({ page }).include('[data-testid="manual-flight-form"]').analyze();
    expect(axe.violations).toEqual([]);

    await form.getByRole('button', { name: 'Save flight' }).click();
    await expect(form).toBeHidden();
    const saved = page.getByTestId('saved-flight').filter({ hasText: 'E2E Air' });
    await expect(saved).toBeVisible();
    await expect(saved).toContainText('PHL');
    await expect(saved).not.toContainText(/added by you/i);
    await expect(saved.getByTestId('flight-paid')).toContainText('$312');

    // Booked saves with the flight, so it survives a reload.
    await saved.getByRole('button', { name: 'Mark booked' }).click();
    await page.reload();
    await expect(saved.getByRole('button', { name: 'Booked' })).toBeVisible();

    // The price can be changed on the card.
    await saved.getByRole('button', { name: /^Edit price for/ }).click();
    await saved.getByTestId('flight-price-form').getByLabel('Price you paid').fill('289');
    await saved.getByRole('button', { name: 'Save price' }).click();
    await expect(saved.getByTestId('flight-paid')).toContainText('$289');

    await saved.getByRole('button', { name: 'Remove' }).click();
    await expect(page.getByTestId('saved-flight').filter({ hasText: 'E2E Air' })).toHaveCount(0);
  });

  test('a saved stay records what you spent, in cash or points', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    await page.goto(tripUrl!);
    const tripId = tripUrl!.split('/').pop()!;
    await page.evaluate((id) => {
      const bm = {
        id: 'e2e-spend-hotel', trip_id: id, type: 'hotel', item_id: 'place:e2e-spend', title: 'E2E Spend Hotel',
        saved_at: new Date().toISOString(),
        data: { source: 'places', id: 'place:e2e-spend', check_in_date: '2027-03-01', check_out_date: '2027-03-04',
          accommodation: { id: 'place:e2e-spend', name: 'E2E Spend Hotel', rating: null, amenities: [], photos: [], location: { address: { line_one: '1 Dock St' } } } },
      };
      const all = JSON.parse(localStorage.getItem('covelo_bookmarks') ?? '[]');
      localStorage.setItem('covelo_bookmarks', JSON.stringify([...all.filter((b: { id: string }) => b.id !== bm.id), bm]));
    }, tripId);
    await page.reload();

    const hotel = page.getByTestId('saved-hotel').filter({ hasText: 'E2E Spend Hotel' });
    // No spending fields until the stay is booked; ticking Booked opens them.
    await expect(hotel.getByTestId('stay-spend-form')).toHaveCount(0);
    await expect(hotel.getByRole('button', { name: /what you spent/i })).toHaveCount(0);
    await hotel.getByRole('button', { name: 'Mark booked' }).click();
    const form = hotel.getByTestId('stay-spend-form');
    await expect(form).toBeVisible();
    await form.getByLabel('Nights').fill('');
    await form.getByRole('button', { name: 'Save stay' }).click();
    await expect(form.getByTestId('field-error')).toHaveCount(2);
    await form.getByLabel('Nights').fill('3');
    await form.getByLabel('Price per night').fill('219');
    await form.getByRole('button', { name: 'Save stay' }).click();
    await expect(hotel.getByTestId('hotel-paid')).toContainText('$657');
    await expect(hotel.getByTestId('hotel-paid')).toContainText('$219 a night · 3 nights');

    await hotel.getByRole('button', { name: 'Edit what you spent at E2E Spend Hotel' }).click();
    await form.getByRole('button', { name: 'Points' }).click();
    await form.getByRole('button', { name: 'Total' }).click();
    await form.getByLabel('Points total').fill('60000');
    await form.getByLabel('Program (optional)').fill('World of Hyatt');
    const axe = await new AxeBuilder({ page }).include('[data-testid="stay-spend-form"]').analyze();
    expect(axe.violations).toEqual([]);
    await form.getByRole('button', { name: 'Save stay' }).click();
    await expect(hotel.getByTestId('hotel-paid')).toContainText('60,000 points');
    await expect(hotel.getByTestId('hotel-paid')).toContainText('20,000 a night · 3 nights · World of Hyatt');

    // What was spent survives a reload: it saves with the trip.
    await page.reload();
    await expect(hotel.getByTestId('hotel-paid')).toContainText('60,000 points');

    await hotel.getByRole('button', { name: 'Remove' }).click();
    await expect(hotel).toHaveCount(0);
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
