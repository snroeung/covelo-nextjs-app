import { test, expect } from '@playwright/test';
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
});
