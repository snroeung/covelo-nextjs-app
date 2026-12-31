import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signedInHome } from '../../lib/landing';

test.describe('Onboarding page', () => {
  test('redirects already-onboarded users to the signed-in home', async ({ page }) => {
    // Shared admin fixture (e2e/.auth/admin.json) already completed onboarding.
    await page.goto('/onboarding');
    await expect(page).toHaveURL(new RegExp(`${signedInHome()}$`), { timeout: 10_000 });
  });

  test('redirects unauthenticated users to /auth', async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await context.newPage();

    await page.goto('/onboarding');
    await expect(page).toHaveURL(/\/auth/, { timeout: 10_000 });

    await context.close();
  });

  // A signed-in user who hasn't onboarded: the admin fixture, with its profile read rewritten.
  // Nothing is saved — the test stops before Finish.
  test.describe('card picker', () => {
    test.beforeEach(async ({ page }) => {
      await page.route('**/rest/v1/profiles*', async (route) => {
        if (route.request().method() !== 'GET') return route.abort();
        const response = await route.fetch();
        const body = await response.json();
        const reset = (p: object) => ({ ...p, onboarding_completed: false, preferred_cards: [] });
        await route.fulfill({ response, json: Array.isArray(body) ? body.map(reset) : reset(body) });
      });
    });

    test('shows catalog names and fees, filters by issuer, and moves on to the username', async ({ page }) => {
      await page.goto('/onboarding');
      await expect(page.getByRole('heading', { name: 'What cards do you have?' })).toBeVisible();
      const cards = page.locator('button').filter({ has: page.locator('span', { hasText: /\/yr$|^No annual fee$/ }) });
      await expect(cards).toHaveCount(14);
      await expect(cards.filter({ hasText: 'Sapphire Reserve' })).toContainText('$795/yr');
      await expect(cards.filter({ hasText: 'Platinum' })).toContainText('$895/yr');

      await page.getByRole('button', { name: 'Capital One', exact: true }).click();
      await expect(cards).toHaveCount(3);
      const next = page.getByRole('button', { name: /^(Select a card to c|C)ontinue/ });
      await expect(next).toBeDisabled();
      await cards.filter({ hasText: 'Venture X' }).click();
      await next.click();
      await expect(page.getByRole('heading', { name: 'What cards do you have?' })).toHaveCount(0);
      await expect(page.getByRole('textbox').first()).toBeVisible();
    });

    test('still lists every card when the catalog fails to load', async ({ page }) => {
      await page.route('**/api/trpc/**cards.list**', (route) => route.abort());
      await page.goto('/onboarding');
      await expect(page.getByRole('button', { name: /Sapphire Reserve/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /Strata Elite/ })).toBeVisible();
      await expect(page.getByText(/\/yr$/)).toHaveCount(0);
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  });
});
