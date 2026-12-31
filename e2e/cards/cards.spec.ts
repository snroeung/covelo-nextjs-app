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

const CATEGORIES = ['dining', 'travel', 'shopping', 'groceries', null];

/** Live offers for every Capital One card: 40 cash back across the categories, one credit, one transfer bonus. */
async function stubOffers(page: Page) {
  const base = {
    issuer: 'c1', description: null, tags: [], card_ids: [], start_date: null, end_date: '2099-02-10', active: true,
    upvotes: 0, is_targeted: false, country: 'US', updated_at: '2026-12-01T00:00:00Z',
  };
  const spending = [...Array(40).keys()].map((i) => ({
    ...base, id: `cash-${i}`, merchant_name: `Shop ${i}`, category: CATEGORIES[i % 5], bonus_type: 'cash_back_pct', bonus_multiplier: 15 - (i % 13),
  }));
  const credit = { ...base, id: 'credit', merchant_name: 'Sample hotel', category: 'travel', bonus_type: 'dollar_amount', bonus_multiplier: 100 };
  const transfer = { ...base, id: 'transfer', transfer_partner: 'Sample airline', bonus_pct: 30, min_transfer_points: null, effective_ratio: 1.3 };
  const answers: Record<string, unknown> = { 'offers.listSpendingBonuses': [...spending, credit], 'offers.listTransferBonuses': [transfer] };
  // Both lists come in one batch; anything else in it goes to the server
  await page.route('**/api/trpc/*offers.list*', async (route) => {
    const procs = decodeURIComponent(new URL(route.request().url()).pathname.split('/api/trpc/')[1]).split(',');
    const real = procs.every((p) => p in answers) ? [] : await (await route.fetch()).json();
    await route.fulfill({ json: procs.map((p, i) => (p in answers ? { result: { data: answers[p] } } : real[i])) });
  });
}

async function useDark(page: Page) {
  await page.addInitScript(() => localStorage.setItem('covelo_theme', 'dark'));
}

test.describe('Cards — desktop', () => {
  const pileCard = (page: Page, name: string) => stack(page).getByRole('button', { name, exact: true });
  const EDGE = { position: { x: 60, y: 15 } }; // the strip that shows above the next card

  test('opens with every card in the pile; a click slides one out, another click puts it back', async ({ page }) => {
    await page.goto('/cards');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cards');
    await expect(page.getByText('Click any card to see its details.')).toBeVisible();
    const venture = pileCard(page, 'Capital One Venture X');
    const below = pileCard(page, 'American Express Gold');
    await expect(venture).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('article')).toHaveCount(0);

    const start = (await venture.boundingBox())!;
    const belowStart = (await below.boundingBox())!;
    await venture.click(EDGE);
    // It slides, rather than jumping: every frame until it lands
    const xs = await venture.evaluate((el) => new Promise<number[]>((done) => {
      const seen: number[] = [];
      const t0 = performance.now();
      const step = () => { seen.push(Math.round(el.getBoundingClientRect().x)); if (performance.now() - t0 < 700) requestAnimationFrame(step); else done(seen); };
      step();
    }));
    expect(new Set(xs).size).toBeGreaterThan(5);
    await expect(venture).toHaveAttribute('aria-pressed', 'true');
    const details = page.getByRole('article', { name: 'Venture X' });
    await expect(details.getByText('Annual fee')).toBeVisible();
    await expect(details.getByText('Top features')).toBeVisible();
    await expect(details.getByRole('heading', { name: 'Biggest features' })).toBeVisible();
    await page.waitForTimeout(900); // slide, turn and rise
    // Clear of the pile, bigger, and level with its back on the right
    const landed = (await venture.boundingBox())!;
    expect(landed.x).toBeGreaterThan(start.x + start.width);
    expect(landed.width).toBeGreaterThan(start.width);
    const back = (await page.locator('.cv-pile-back').boundingBox())!;
    expect(back.x).toBeGreaterThan(landed.x + landed.width);
    expect(Math.abs(back.y - landed.y)).toBeLessThan(2);
    // The others never moved
    expect((await below.boundingBox())!.y).toBeCloseTo(belowStart.y, 0);
    await expectAccessible(page);

    // Another card swaps places with it
    await pileCard(page, 'Chase Sapphire Preferred').click(EDGE);
    await expect(venture).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('article', { name: 'Sapphire Preferred' })).toBeVisible();
    await expect.poll(async () => (await venture.boundingBox())!.x).toBeCloseTo(start.x, 0);

    // Clicking the open card sends it home
    await pileCard(page, 'Chase Sapphire Preferred').click();
    await expect(page.getByRole('article')).toHaveCount(0);
  });

  test('offers are grouped: chips narrow a group, "Show all" opens the rest, one group at a time', async ({ page }) => {
    await stubOffers(page);
    await page.goto('/cards');
    await pileCard(page, 'Capital One Venture X').click(EDGE);
    const details = page.getByRole('article');
    await expect(details.getByRole('heading', { name: 'Live offers for this card (42)' })).toBeVisible();
    const cash = details.getByRole('button', { name: /^Cash back 40 offers, up to 15%/ });
    await expect(details.getByRole('listitem').filter({ hasText: 'Shop' })).toHaveCount(0);

    await cash.click();
    const rows = details.getByRole('listitem').filter({ hasText: /Shop \d+/ });
    await expect(rows).toHaveCount(10);
    await expect(rows.first()).toContainText('15%');
    await details.getByRole('button', { name: 'Show all 40' }).click();
    await expect(rows).toHaveCount(40);
    await details.getByRole('button', { name: 'Dining 8' }).click();
    await expect(details.getByRole('button', { name: 'Dining 8' })).toHaveAttribute('aria-pressed', 'true');
    await expect(rows).toHaveCount(8);
    await page.waitForTimeout(700); // details rise in, so axe reads final colours
    await expectAccessible(page);

    await details.getByRole('button', { name: /^Credits/ }).click();
    await expect(cash).toHaveAttribute('aria-expanded', 'false');
    await expect(rows).toHaveCount(0);
    await expect(details.getByText('Sample hotel')).toBeVisible();
    // A new card starts with its groups closed
    await pileCard(page, 'Capital One Venture').click(EDGE);
    await expect(page.getByRole('article', { name: 'Venture', exact: true }).getByRole('button', { name: /^Credits/ })).toHaveAttribute('aria-expanded', 'false');
  });

  test('a card picked from low in the pile lands in view', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 560 });
    await page.goto('/cards');
    const blue = pileCard(page, 'Bilt Blue');
    await blue.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, 600));
    await blue.click(EDGE);
    await expect(page.getByRole('heading', { name: 'Blue', exact: true })).toBeInViewport();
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
    await stubOffers(page);
    await page.goto('/cards');
    await pileCard(page, 'Capital One Venture X').click(EDGE);
    await page.getByRole('article').getByRole('button', { name: /^Cash back/ }).click();
    await page.waitForTimeout(1300); // slide, turn and rise, so axe reads final colours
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
    await expect(pileCard(page, 'Bilt Blue')).toBeVisible();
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
    await expect(flip).toHaveAccessibleName(/Annual fee/);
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

  test('"More details" fades in after the flip and opens its own card; a long offer list grows over the flipped one', async ({ page }) => {
    await stubOffers(page);
    await page.goto('/cards');
    await stack(page).getByRole('button', { name: 'Open Capital One Venture X' }).tap({ position: { x: 100, y: 25 } });
    const sheet = page.getByRole('dialog', { name: 'Venture X' });
    const more = sheet.getByRole('button', { name: 'More details', exact: true });
    const flip = sheet.getByRole('button', { name: /Flip card/ });
    await expect(sheet.getByText('Tap the card to flip it')).toBeVisible();
    await expect(more).toBeHidden();
    await flip.tap();
    await expect(sheet.getByText('Tap the card to flip it')).toBeHidden();
    await expect(more).toBeVisible();
    await expect(page.locator('.cv-card-more')).toHaveCSS('opacity', '1');

    await more.tap();
    const panel = sheet.getByRole('region', { name: 'More details' });
    await expect(panel.getByRole('heading', { name: 'How you earn' })).toBeVisible();
    await expect(panel.getByRole('heading', { name: 'Live offers (42)' })).toBeAttached();
    await page.waitForTimeout(600); // rise
    const card = (await flip.boundingBox())!;
    const box = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;
    expect((await box(panel)).y).toBeGreaterThan(card.y + card.height);
    expect((await box(sheet.getByRole('button', { name: 'Back to all cards' }))).height).toBeLessThan(60);
    await expectNoHorizontalScroll(page);
    await expectAccessible(page);

    await panel.getByRole('button', { name: /^Cash back 40/ }).tap();
    const group = sheet.getByRole('region', { name: 'Cash back (40)' });
    await expect(group.getByRole('listitem')).toHaveCount(40);
    await expect(group.getByRole('button', { name: 'Back to more details' })).toBeFocused();
    await expect.poll(async () => (await box(group)).y).toBeLessThan(card.y + 5);
    await group.getByRole('button', { name: 'Travel 8' }).tap();
    await expect(group.getByRole('listitem')).toHaveCount(8);
    await expectNoHorizontalScroll(page);
    await expectAccessible(page);

    // Back lands where the details were left
    await group.getByRole('button', { name: 'Back to more details' }).tap();
    await expect(panel.getByRole('button', { name: /^Cash back 40/ })).toBeInViewport();
    await expect(panel.getByRole('button', { name: /^Cash back 40/ })).toBeFocused();
    // Escape goes back one step, and closing brings the button back
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(more).toBeFocused();
    await more.tap();
    await panel.getByRole('button', { name: 'Close more details' }).tap();
    await expect(panel).toHaveCount(0);
    // Turning it face up takes the button away
    await flip.tap();
    await expect(more).toBeHidden();
    await expect(sheet.getByText('Tap the card to flip it')).toBeHidden();
    await sheet.getByRole('button', { name: 'Done' }).tap();
    await expect(sheet).toHaveCount(0);
  });

  test('dark mode passes accessibility checks with details open', async ({ page }) => {
    await useDark(page);
    await stubOffers(page);
    await page.goto('/cards');
    await stack(page).getByRole('button', { name: 'Open Capital One Venture X' }).tap({ position: { x: 100, y: 25 } });
    await page.getByRole('button', { name: /Flip card/ }).tap();
    await page.getByRole('button', { name: 'More details', exact: true }).tap();
    await page.waitForTimeout(700); // rise, so axe reads final colours
    await expectAccessible(page);
    await page.getByRole('button', { name: /^Cash back/ }).tap();
    await page.waitForTimeout(500);
    await expectAccessible(page);
  });

  test('the tab bar still works while a card is out', async ({ page }) => {
    await page.goto('/cards');
    await stack(page).getByRole('button', { name: 'Open Chase Sapphire Preferred' }).tap({ position: { x: 100, y: 25 } });
    await expect(page.getByRole('dialog')).toBeVisible();
    await tabBar(page).getByRole('link', { name: 'Discover' }).tap();
    await expect(page).toHaveURL(/\/discover$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('an offer in the sheet opens the next page at its top', async ({ page }) => {
    await stubOffers(page);
    await page.goto('/cards');
    await expect(stack(page).getByRole('button').first()).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await stack(page).getByRole('button', { name: 'Open Capital One Savor' }).evaluate((el: HTMLElement) => el.click());
    await page.getByRole('button', { name: /Flip card/ }).tap();
    await page.getByRole('button', { name: 'More details', exact: true }).tap();
    await page.getByRole('button', { name: /^Transfer bonuses/ }).tap();
    await page.getByRole('dialog').getByRole('link', { name: /Sample airline/ }).tap();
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

  test('reduced motion: no fan, no flip animation, no fade', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/cards');
    await stack(page).getByRole('button', { name: 'Open Chase Sapphire Preferred' }).tap({ position: { x: 100, y: 25 } });
    await expect(page.locator('.cv-card-flip')).toHaveCSS('transition-property', 'none');
    await expect(page.locator('.cv-card-more')).toHaveCSS('transition-property', 'none');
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
