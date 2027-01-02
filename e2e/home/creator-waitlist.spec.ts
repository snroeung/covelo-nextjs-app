import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Signed out: the marketing home sends signed-in users elsewhere. The save itself is
// stubbed, so no run leaves a signup behind; the router has its own unit tests.
test.use({ storageState: { cookies: [], origins: [] }, reducedMotion: 'reduce' });

const TITLE = 'Join the creator waitlist';

async function stubJoin(page: Page, reply: { status: number; json: unknown }) {
  const sent: Record<string, unknown>[] = [];
  await page.route('**/api/trpc/creators.joinWaitlist*', async (route) => {
    sent.push(route.request().postDataJSON()['0']);
    await route.fulfill(reply);
  });
  return sent;
}
const OK = { status: 200, json: [{ result: { data: { ok: true } } }] };

async function openPopup(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /scroll to continue/i }).click();
  await page.locator('#next').getByRole('button', { name: TITLE }).click();
  const dialog = page.getByRole('dialog', { name: TITLE });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function fill(dialog: ReturnType<Page['getByRole']>) {
  await dialog.getByLabel('NAME', { exact: true }).fill('Ana Ruiz');
  await dialog.getByLabel('EMAIL', { exact: true }).fill('ana@example.com');
  await dialog.getByRole('checkbox', { name: 'Instagram' }).check();
  await dialog.getByRole('checkbox', { name: 'Blog' }).check();
  await dialog.getByLabel('Profile link 1').fill('https://instagram.com/ana');
}

const axe = async (page: Page) => expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations).toEqual([]);

for (const [name, viewport] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 375, height: 667 }]] as const) {
  for (const theme of ['light', 'dark']) {
    test(`join from ${name}, ${theme}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.addInitScript((t) => localStorage.setItem('covelo_theme', t), theme);
      const sent = await stubJoin(page, OK);
      const dialog = await openPopup(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

      // Centered on desktop; the full-width bottom edge on a phone
      const box = (await dialog.boundingBox())!;
      if (name === 'phone') {
        expect([box.x, box.width, Math.round(box.y + box.height)]).toEqual([0, viewport.width, viewport.height]);
      } else {
        expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(2);
        expect(Math.abs(box.y + box.height / 2 - viewport.height / 2)).toBeLessThan(2);
      }
      await axe(page);

      await fill(dialog);
      await dialog.getByRole('button', { name: 'Add another link' }).click();
      await expect(dialog.getByLabel('Profile link 2')).toBeFocused();
      await dialog.getByLabel('Profile link 2').fill('https://ana.example.com');
      await axe(page);
      await dialog.getByRole('button', { name: 'Join waitlist' }).click();

      await expect(dialog.getByRole('heading', { name: "You're on the waitlist" })).toBeVisible();
      await expect(dialog.getByText('ana@example.com')).toBeVisible();
      expect(sent).toEqual([{
        name: 'Ana Ruiz', email: 'ana@example.com', platforms: ['instagram', 'blog'],
        links: ['https://instagram.com/ana', 'https://ana.example.com'], audienceSize: null,
      }]);
      await axe(page);
      await expect(dialog.getByRole('button', { name: 'Done' })).toBeFocused();
      await dialog.getByRole('button', { name: 'Done' }).click();
      await expect(dialog).toBeHidden();
      await expect(page.locator('#next').getByRole('button', { name: TITLE })).toBeFocused();
    });
  }
}

test('missing details are named, and nothing is sent', async ({ page }) => {
  const sent = await stubJoin(page, OK);
  const dialog = await openPopup(page);
  await dialog.getByRole('button', { name: 'Join waitlist' }).click();
  for (const text of ['Enter your name.', 'Enter a full email, like you@example.com.', 'Pick at least one.', 'Add a link that starts with https://.']) {
    await expect(dialog.getByText(text)).toBeVisible();
  }
  await expect(dialog.getByLabel('NAME', { exact: true })).toBeFocused();
  await axe(page);
  await dialog.getByLabel('NAME', { exact: true }).fill('Ana');
  await expect(dialog.getByText('Enter your name.')).toBeHidden();
  expect(sent).toEqual([]);
});

test('links can be added up to five and removed', async ({ page }) => {
  const dialog = await openPopup(page);
  const add = dialog.getByRole('button', { name: 'Add another link' });
  for (let i = 0; i < 4; i++) await add.click();
  await expect(dialog.getByLabel(/^Profile link/)).toHaveCount(5);
  await expect(add).toBeHidden();
  await dialog.getByLabel('Profile link 3').fill('https://keep.example.com');
  await dialog.getByRole('button', { name: 'Remove link 2' }).click();
  await expect(dialog.getByLabel('Profile link 2')).toHaveValue('https://keep.example.com');
  await expect(add).toBeVisible();
});

test('a failed save keeps the form and says so', async ({ page }) => {
  await stubJoin(page, { status: 500, json: [{ error: { message: 'boom', code: -32603, data: { code: 'INTERNAL_SERVER_ERROR', httpStatus: 500 } } }] });
  const dialog = await openPopup(page);
  await fill(dialog);
  await dialog.getByRole('button', { name: 'Join waitlist' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Something went wrong on our side');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // Closing keeps what was typed
  await page.locator('#next').getByRole('button', { name: TITLE }).click();
  await expect(dialog.getByLabel('NAME', { exact: true })).toHaveValue('Ana Ruiz');
});

test('a link that is too long is called out, not cut short', async ({ page }) => {
  const dialog = await openPopup(page);
  await dialog.getByLabel('Profile link 1').fill(`https://example.com/${'a'.repeat(300)}`);
  await dialog.getByRole('button', { name: 'Join waitlist' }).click();
  await expect(dialog.getByText('That link is too long.')).toBeVisible();
});

test('the Discover banner opens the same popup and says nothing about pay', async ({ page }) => {
  await page.goto('/discover');
  const button = page.getByRole('button', { name: TITLE });
  await button.click();
  const dialog = page.getByRole('dialog', { name: TITLE });
  await expect(dialog).toBeVisible();
  await axe(page);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  await expect(page.getByText(/paid on/i)).toHaveCount(0);
});

test('the popup waits for the save before it can close or change', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/trpc/creators.joinWaitlist*', async (route) => { await held; await route.fulfill(OK); });
  const dialog = await openPopup(page);
  await fill(dialog);
  await dialog.getByRole('button', { name: 'Join waitlist' }).click();
  await expect(dialog.getByRole('button', { name: 'Joining…' })).toBeVisible();
  await page.keyboard.press('Escape');
  await dialog.getByLabel('NAME', { exact: true }).pressSequentially('x');
  await expect(dialog.getByLabel('NAME', { exact: true })).toHaveValue('Ana Ruiz');
  release();
  await expect(dialog.getByRole('heading', { name: "You're on the waitlist" })).toBeVisible();
});

test('a save that never answers gives up and lets the visitor out', async ({ page }) => {
  await page.route('**/api/trpc/creators.joinWaitlist*', () => {});
  const dialog = await openPopup(page);
  await fill(dialog);
  await dialog.getByRole('button', { name: 'Join waitlist' }).click();
  await expect(dialog.getByRole('alert')).toContainText('taking too long', { timeout: 20_000 });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
