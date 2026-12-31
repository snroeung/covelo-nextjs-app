import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { getSupabaseAdmin } from '../../lib/supabase/admin';
import { MOBILE, expectNoHorizontalScroll, tabBar } from '../utils/mobile-helpers';

// The visible one: desktop and phone stacks are both in the page, one hidden by CSS
const stack = (page: Page) => page.getByRole('list', { name: 'Cards' });

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

async function useDark(page: Page) {
  await page.addInitScript(() => localStorage.setItem('covelo_theme', 'dark'));
}

test.describe('Cards — desktop', () => {
  test('picking a card shows its front, back and features side by side', async ({ page }) => {
    await page.goto('/cards');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cards');

    await stack(page).getByRole('button', { name: 'Capital One Venture X', exact: true }).click({ position: { x: 60, y: 30 } });
    const picked = stack(page).getByRole('button', { name: 'Capital One Venture X', exact: true });
    await expect(picked).toHaveAttribute('aria-pressed', 'true');
    // Fully uncovered: the next card starts below its bottom edge
    await expect.poll(() => picked.evaluate((el) => {
      const next = el.closest('li')!.nextElementSibling!;
      return next.getBoundingClientRect().top >= el.getBoundingClientRect().bottom;
    })).toBe(true);
    const details = page.getByRole('article', { name: 'Venture X' });
    await expect(details.getByRole('img', { name: 'Capital One Venture X card' })).toBeVisible();
    await expect(details.getByText('ANNUAL FEE')).toBeVisible();
    await expect(details.getByText('TOP FEATURES')).toBeVisible();
    await expect(details.getByRole('heading', { name: 'BIGGEST FEATURES' })).toBeVisible();
    await expect(details.getByRole('heading', { name: 'LIVE OFFERS FOR THIS CARD' })).toBeVisible();
    await expect(details.getByText('Loading offers')).toHaveCount(0);
    await expectAccessible(page);
  });

  test('a visitor with no wallet can add cards from "My cards only"', async ({ browser }) => {
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, ...MOBILE });
    const page = await context.newPage();
    await page.goto('/cards');
    await expect(stack(page).getByRole('listitem').nth(1)).toBeVisible();
    await page.getByRole('button', { name: 'My cards', exact: true }).tap();
    await page.getByRole('button', { name: 'Add your cards' }).tap();
    const picker = page.getByRole('region', { name: 'Add your cards' });
    await expect(picker.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await picker.getByRole('button', { name: /Sapphire Preferred/ }).tap();
    await expectNoHorizontalScroll(page);
    await expectAccessible(page);
    await picker.getByRole('button', { name: 'Done' }).tap();
    await expect(stack(page).getByRole('listitem')).toHaveCount(1);
    await context.close();
  });

  test('"My cards only" narrows the stack to the wallet', async ({ page }) => {
    await page.goto('/cards');
    await expect(stack(page).getByRole('listitem').nth(1)).toBeVisible();
    const all = await stack(page).getByRole('listitem').count();
    await page.getByLabel('My cards only').check();
    // How many are left depends on the account's wallet; an empty one explains itself
    await expect(async () => {
      const left = await stack(page).getByRole('listitem').count();
      expect(left).toBeLessThan(all);
      if (left === 0) await expect(page.getByRole('button', { name: 'Add your cards' })).toBeVisible();
    }).toPass();
  });

  test('a signed-in wallet that has not loaded can not be overwritten', async ({ page }) => {
    await page.route('**/rest/v1/profiles*', (route) => route.abort());
    await page.addInitScript(() => localStorage.removeItem('milepath_selected_cards'));
    await page.goto('/cards');
    await expect(stack(page).getByRole('listitem').nth(1)).toBeVisible();
    await page.getByLabel('My cards only').check();
    await expect(page.getByText('Your wallet hasn’t loaded yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add your cards' })).toHaveCount(0);
  });

  test('dark mode passes accessibility checks', async ({ page }) => {
    await useDark(page);
    await page.goto('/cards');
    await expect(page.getByRole('article')).toBeVisible();
    await expectAccessible(page);
  });

  test('loading state deals card outlines, and a failure offers a retry', async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/api/trpc/**cards.list**', async (route) => { await held; await route.abort(); });
    await page.goto('/cards');
    await expect(page.getByText('Loading cards')).toBeAttached();
    await expect(page.locator('.cv-deal')).toHaveCount(6);
    // Settled colours: the status line crossfades, and mid-fade is not what axe should judge
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expectAccessible(page);

    release();
    const retry = page.getByRole('button', { name: 'Try again' });
    await expect(retry).toBeVisible({ timeout: 20_000 });
    await page.unroute('**/api/trpc/**cards.list**');
    await retry.click();
    await expect(page.getByRole('article')).toBeVisible();
  });
});

test.describe('Cards — phone', () => {
  test.use(MOBILE);

  const tops = (page: Page) => page.getByTestId('card-stack').locator('> li').evaluateAll((els) => els.slice(0, 4).map((e) => e.getBoundingClientRect().top));
  const gaps = (t: number[]) => t.slice(1).map((v, i) => Math.round(v - t[i]));

  test('tapping a card opens it, tapping again flips it, Done puts it back', async ({ page }) => {
    await page.goto('/cards');
    const opener = stack(page).getByRole('button', { name: 'Open Chase Sapphire Preferred' });
    await opener.tap({ position: { x: 100, y: 25 } });

    const sheet = page.getByRole('dialog', { name: 'Sapphire Preferred' });
    const flip = sheet.getByRole('button', { name: /Flip card/ });
    await expect(flip).toHaveAttribute('aria-pressed', 'false');
    await flip.tap();
    await expect(flip).toHaveAttribute('aria-pressed', 'true');
    // The back is what a screen reader now gets
    await expect(flip).toHaveAccessibleName(/ANNUAL FEE/);
    await page.waitForTimeout(700); // flip transition, so axe reads final colours
    await expectNoHorizontalScroll(page);
    await expectAccessible(page);

    await sheet.getByRole('button', { name: 'Done' }).tap();
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
    // Reopens face up
    await opener.tap({ position: { x: 100, y: 25 } });
    await expect(flip).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  });

  test('opening a card empties its slot and drops the rest; the pile or a swipe down puts it back', async ({ page }) => {
    await page.goto('/cards');
    const opener = stack(page).getByRole('button', { name: 'Open Chase Sapphire Preferred' });
    const slot = page.getByTestId('card-stack').locator('> li:has(button[aria-label="Open Chase Sapphire Preferred"])');
    await expect(opener).toBeVisible();
    const rest = await tops(page);
    const sheet = page.getByRole('dialog', { name: 'Sapphire Preferred' });

    await opener.tap({ position: { x: 100, y: 25 } });
    await expect(slot).toHaveCSS('opacity', '0');
    await expect.poll(async () => (await tops(page))[1]).toBeGreaterThan(rest[1] + 200);
    await sheet.getByRole('button', { name: 'Back to all cards' }).tap();
    await expect(sheet).toBeHidden();
    await expect(slot).toHaveCSS('opacity', '1');
    await expect.poll(() => tops(page)).toEqual(rest);

    await opener.tap({ position: { x: 100, y: 25 } });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(600); // glide in
    const cdp = await page.context().newCDPSession(page);
    const swipe = async (to: number) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: 250 }] });
      for (let y = 270; y <= to; y += 20) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await swipe(310); // too short: settles back
    await page.waitForTimeout(500);
    await expect(sheet).toBeVisible();
    await swipe(450);
    await expect(sheet).toBeHidden();
    await expect.poll(() => tops(page)).toEqual(rest);

    // Escape still works after tapping plain text, and a widened screen closes it for good
    await opener.tap({ position: { x: 100, y: 25 } });
    await sheet.getByText(/Tap the card to flip it/).tap();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await opener.tap({ position: { x: 100, y: 25 } });
    await expect(sheet).toBeVisible();
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(sheet).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(opener).toBeVisible();
    await expect(sheet).toHaveCount(0);
  });

  test('a link in the sheet opens the next page at its top', async ({ page }) => {
    await page.goto('/cards');
    await expect(stack(page).getByRole('button').first()).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    // Which cards have a live offer depends on the data: open them until one does
    const link = page.getByRole('dialog').getByRole('link').first();
    for (const opener of await stack(page).getByRole('button').all()) {
      await opener.evaluate((el: HTMLElement) => el.click());
      await expect(page.getByRole('dialog').getByText('Loading offers')).toHaveCount(0);
      if (await link.count()) break;
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    test.skip(await link.count() === 0, 'no live offers or tips in this environment');
    await link.tap();
    await expect(page).not.toHaveURL(/\/cards$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    await page.waitForTimeout(500); // the old bug scrolled a moment after arrival
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('scrolling tucks the cards in; pulling down at the top fans them out', async ({ page }) => {
    await page.goto('/cards');
    await expect(stack(page).getByRole('button').first()).toBeVisible();
    const rest = gaps(await tops(page));

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect.poll(async () => gaps(await tops(page))[0]).toBeLessThan(rest[0] / 2);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => gaps(await tops(page))).toEqual(rest);

    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 190, y: 300 }] });
    for (const y of [320, 360, 420, 480]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 190, y }] });
    }
    await expect.poll(async () => gaps(await tops(page))[0]).toBeGreaterThan(rest[0] + 20);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => gaps(await tops(page))).toEqual(rest);
  });

  test('reduced motion: no fan, no flip animation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/cards');
    await stack(page).getByRole('button', { name: 'Open Chase Sapphire Preferred' }).tap({ position: { x: 100, y: 25 } });
    await expect(page.locator('.cv-card-flip')).toHaveCSS('transition-property', 'none');
    await expect(page.getByTestId('card-stack').locator('> li').first()).toHaveCSS('position', 'static');
  });

  test('top bar menu and the Discover tab', async ({ page }) => {
    await page.goto('/cards');
    await expect(tabBar(page).getByRole('link', { name: 'Discover' })).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: /Cards menu/ }).tap();
    const nav = page.getByRole('navigation').first();
    await expect(nav.getByRole('link', { name: /Discover home/ })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectAccessible(page);
    await nav.getByRole('link', { name: /Deals/ }).tap();
    await expect(page).toHaveURL(/\/offers$/);
    await expect(page.getByRole('button', { name: /Deals menu/ })).toBeVisible();
  });
});

test.describe('Admin — Cards tab', () => {
  // Added hidden, so a shared environment's Cards page (and its cache) never shows it
  const name = `ZZ E2E ${Math.random().toString(36).slice(2, 8)}`;
  const id = `bilt_${name.toLowerCase().replace(/ /g, '_')}`;
  test.afterAll(async () => { await getSupabaseAdmin().from('card_catalog').delete().eq('id', id); });

  test('add a hidden card, edit it, discard a change', async ({ page }) => {
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Cards', exact: true }).click();
    await page.getByRole('button', { name: '+ Add card' }).click();

    await page.getByLabel('CARD NAME').fill(name);
    await page.getByRole('combobox', { name: /^ISSUER/ }).selectOption('bilt');
    await page.getByLabel(/ANNUAL FEE/).fill('99');
    for (const [i, title] of [[1, 'First'], [2, 'Second']] as const) {
      await page.getByRole('button', { name: '+ Add feature' }).click();
      await page.getByLabel(`Feature ${i} title`).fill(title);
    }
    await page.getByLabel('Show on the Cards page').uncheck();
    await page.getByRole('button', { name: 'Save card' }).click();
    await expect(page.getByRole('status').filter({ hasText: `${name} saved` })).toBeVisible();

    const row = page.getByRole('button', { name: new RegExp(name) });
    await expect(row).toContainText('2 features · hidden');

    await page.getByRole('button', { name: 'Move feature 2 up' }).click();
    await page.getByRole('button', { name: 'Remove feature 2' }).click();
    await page.getByRole('button', { name: 'Save card' }).click();
    await expect(row).toContainText('1 feature · hidden');
    await expect(page.getByLabel('Feature 1 title')).toHaveValue('Second');

    // Leaving a changed form asks first
    await page.getByLabel(/ANNUAL FEE/).fill('55');
    page.once('dialog', (d) => d.dismiss());
    await page.getByRole('button', { name: /^Venture X/ }).click();
    await expect(page.getByLabel(/ANNUAL FEE/)).toHaveValue('55');
    page.once('dialog', (d) => d.dismiss());
    await page.getByRole('button', { name: 'Offers', exact: true }).click();
    await expect(page.getByLabel(/ANNUAL FEE/)).toHaveValue('55');

    await page.getByLabel(/ANNUAL FEE/).fill('12x');
    await expect(page.getByRole('button', { name: 'Save card' })).toBeDisabled();
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByLabel(/ANNUAL FEE/)).toHaveValue('99');
    await expectAccessible(page);

    await page.goto('/cards');
    await expect(stack(page).getByRole('button', { name: 'Capital One Venture X', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name })).toHaveCount(0);
  });

  test('phone: picking a card brings its editor into view', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/admin');
    await page.getByRole('button', { name: /Section/ }).click();
    await page.getByRole('option', { name: /^Cards/ }).click();
    await page.getByRole('button', { name: /^Venture X/ }).click();
    await expect(page.getByRole('heading', { name: 'Edit Venture X' })).toBeInViewport();
    await expectNoHorizontalScroll(page);
    await expectAccessible(page);
  });
});
