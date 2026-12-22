import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createTestTrip, deleteTestTrip } from '../utils/admin-helpers';

const PLACES = [
  { id: 'e2e-1', name: 'E2E Museum', address: '1 Test St', lat: 48.86, lng: 2.33, kind: 'Museum', photoUrl: null },
  { id: 'e2e-2', name: 'E2E Park', address: '2 Test St', lat: 48.87, lng: 2.34, kind: 'Park', photoUrl: null },
];

test.describe.serial('Add stop to day → expanded map results', () => {
  let tripUrl: string | null = null;

  test.afterAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: 'e2e/.auth/admin.json' });
    const page = await context.newPage();
    await deleteTestTrip(page);
    await context.close();
  });

  test('creates a trip', async ({ page }) => {
    tripUrl = await createTestTrip(page);
    expect(tripUrl).toBeTruthy();
  });

  test('"Add stop" opens the expanded map with nearby results and adds one to that day', async ({ page }) => {
    test.skip(!tripUrl, 'Trip was not created');
    // Mock the tRPC batch response — no live Google call.
    await page.route('**/api/trpc/places.nearby*', (route) =>
      route.fulfill({ json: [{ result: { data: PLACES } }] }));
    await page.route('**/api/trpc/stays.search*', (route) => route.fulfill({ json: [{ result: { data: [] } }] }));
    await page.goto(tripUrl!);

    await page.getByRole('button', { name: /^Add stop to/ }).first().click();

    const results = page.getByTestId('nearby-results');
    await expect(results).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('nearby-place')).toHaveCount(2);
    await expect(page.getByText('Add to Day 1').first()).toBeVisible();

    const a11y = await new AxeBuilder({ page }).analyze();
    expect(a11y.violations).toEqual([]);

    await page.getByTestId('nearby-place').first().getByRole('button', { name: 'Add to Day 1' }).click();
    await expect(page.getByTestId('nearby-place').first().getByRole('button', { name: /Added/ })).toBeVisible();

    // Clicking a result keeps it selected (ring) until another is picked, even after the mouse leaves.
    const cards = page.getByTestId('nearby-place');
    await cards.nth(1).getByRole('button', { name: 'E2E Park' }).click();
    await page.mouse.move(700, 400);
    await expect(cards.nth(1)).toHaveClass(/border-lime-500/);
    await cards.nth(0).getByRole('button', { name: 'E2E Museum' }).click();
    await page.mouse.move(700, 400);
    await expect(cards.nth(0)).toHaveClass(/border-lime-500/);
    await expect(cards.nth(1)).not.toHaveClass(/border-lime-500/);

    // Clicking a place pin opens a card (shared pin card) with name and address.
    await page.locator('.mapboxgl-marker[title="E2E Museum"]').dispatchEvent('click');
    // It is the one shared map pin card — never a second card layered over it.
    const card = page.getByTestId('map-pin-card');
    await expect(card).toHaveCount(1);
    await expect(card).toContainText('E2E Museum');
    await expect(card).toContainText('1 Test St');

    // Hotel search is an option in the left panel (Places / Hotels), not a map toggle.
    const resultsType = page.getByRole('tablist', { name: 'Results type' });
    await expect(resultsType.getByRole('tab', { name: 'Places' })).toHaveAttribute('aria-selected', 'true');
    await resultsType.getByRole('tab', { name: 'Hotels' }).click();
    await expect(resultsType.getByRole('tab', { name: 'Hotels' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('nearby-results')).toHaveCount(0);
    await resultsType.getByRole('tab', { name: 'Places' }).click();

    await page.getByRole('button', { name: 'Collapse' }).click();
    await expect(page.getByText('E2E Museum').first()).toBeVisible();
  });
});
