import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signedInHome } from '../../lib/landing';
import { SEARCH_ON } from '../utils/price-search';

// The walkthrough opens on search while price search is on, otherwise on the board.
const FIRST_STEP = SEARCH_ON ? /everything in one search/i : /find a community of travelers/i;
const FIRST_CHAPTER_STEPS = SEARCH_ON ? '06' : '04';

// The marketing home redirects authenticated users to signedInHome(), so these run
// signed out (no stored auth) with reduced motion for deterministic timing
// (the intro is immediately dismissible under reduced motion).
test.use({ storageState: { cookies: [], origins: [] }, reducedMotion: 'reduce' });

const INTRO = /Covelo intro/i;

test.describe('Home — / (signed out)', () => {
  test('intro shows first; NavBar + deck appear after it is dismissed', async ({ page }) => {
    await page.goto('/');

    const intro = page.getByLabel(INTRO);
    await expect(intro).toBeVisible();
    // NavBar Sign in is hidden behind the intro.
    await expect(page.getByRole('button', { name: /^sign in$/i })).toBeHidden();

    await page.getByRole('button', { name: /scroll to continue/i }).click();

    await expect(intro).toBeHidden();
    await expect(page.getByRole('button', { name: /^sign in$/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: FIRST_STEP })).toBeVisible();
  });

  test('intro does not reappear after it is dismissed (once per session)', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();
    await expect(page.getByLabel(INTRO)).toBeHidden();

    // A soft re-navigation within the session keeps the intro gone.
    await page.getByRole('button', { name: /^sign in$/i }).first().waitFor();
    await page.goto('/');
    await expect(page.getByLabel(INTRO)).toBeHidden();
  });

  test('deck controls advance the step', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();

    // Pause so autoplay does not race the assertions.
    await page.getByRole('button', { name: /pause walkthrough/i }).click();
    await expect(page.getByText(new RegExp(`STEP 01 / ${FIRST_CHAPTER_STEPS}`))).toBeVisible();
    await page.getByRole('button', { name: /next step/i }).click();
    await expect(page.getByText(new RegExp(`STEP 02 / ${FIRST_CHAPTER_STEPS}`))).toBeVisible();
  });

  test('controls stay reachable on a short viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();

    const next = page.getByRole('button', { name: /next step/i });
    await next.scrollIntoViewIfNeeded();
    await expect(next).toBeVisible();
    await next.click();
  });

  for (const width of [375, 1280]) {
    test(`the page scrolls freely, with no section snap, at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await page.getByRole('button', { name: /scroll to continue/i }).click();
      await expect(page.getByLabel(INTRO)).toBeHidden();

      expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollSnapType)).toBe('none');
      // Stops between two sections instead of jumping to the nearest one
      const target = await page.evaluate(() => {
        const y = Math.round(document.querySelector('#features')!.getBoundingClientRect().top + window.scrollY) - 250;
        window.scrollTo(0, y);
        return y;
      });
      await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
      expect(Math.abs((await page.evaluate(() => window.scrollY)) - target)).toBeLessThan(2);
    });
  }

  test('a focused control scrolls clear of the sticky nav', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();
    await expect(page.getByLabel(INTRO)).toBeHidden();

    // Worst case: the browser brings the control just to the top edge
    const tile = page.locator('#features').getByRole('link').first();
    await tile.evaluate((el: HTMLElement) => { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start' }); });
    const gap = () => page.evaluate(() =>
      document.activeElement!.getBoundingClientRect().top - document.querySelector('nav')!.getBoundingClientRect().bottom);
    await expect.poll(gap).toBeGreaterThanOrEqual(0);
  });

  test('the account CTA navigates to the auth page', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();

    await page.getByRole('link', { name: /sign in or create account/i }).click();
    await expect(page).toHaveURL(/\/auth/);
    await expect(page.getByPlaceholder('you@example.com')).toBeVisible();
  });

  test('Continue browsing goes straight to the signed-in home', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();

    await page.getByRole('link', { name: /continue browsing/i }).click();
    await expect(page).toHaveURL(new RegExp(signedInHome()));
  });

  test('the "What\'s next" roadmap shows the Covelo AI card', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();

    const card = page.getByRole('heading', { name: /^Covelo AI$/ });
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    await expect(
      page.getByText(/surprise-me itineraries, trip ideas and smart points recommendations/i),
    ).toBeVisible();
  });

  test('Features shows four tiles that link to their pages, with no status badges', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();

    const features = page.locator('#features');
    await features.scrollIntoViewIfNeeded();
    await expect(features.getByRole('link')).toHaveCount(4);
    for (const [name, href] of [
      ['Discover deals', '/discover'],
      ['The board', '/discover/board'],
      ['Cards', '/cards'],
      ['Trip planner', '/trip-planner'],
    ]) {
      const tile = features.getByRole('link').filter({ has: page.getByRole('heading', { name, exact: true }) });
      await expect(tile).toBeVisible();
      await expect(tile).toHaveAttribute('href', href);
    }
    for (const section of [features, page.locator('#next')]) {
      await expect(section.getByText(/^(available now|coming soon|later|new)$/i)).toHaveCount(0);
    }

    await features.getByRole('heading', { name: 'Cards', exact: true }).click();
    await expect(page).toHaveURL(/\/cards$/);
  });

  test('the "What\'s next" roadmap shows the creator program and planned features', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();

    const next = page.locator('#next');
    const creator = next.getByRole('heading', { name: /^Bring your audience to covelo$/ });
    await creator.scrollIntoViewIfNeeded();
    await expect(creator).toBeVisible();
    await expect(next.getByRole('button', { name: 'Join the creator waitlist' })).toBeVisible();
    for (const name of ['Covelo for iPhone', 'Points price search', 'Price alerts', 'Claude and ChatGPT connector']) {
      await expect(next.getByRole('heading', { name, exact: true })).toBeVisible();
    }
  });

  for (const width of [375, 768, 1024, 1280]) {
    test(`Features and What's next fit a ${width}px screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await page.getByRole('button', { name: /scroll to continue/i }).click();
      await page.locator('#next').scrollIntoViewIfNeeded();

      // Nothing wider than the page, and no tile drawing taller than its frame
      const spills = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        art: [...document.querySelectorAll('#features a > div:first-child')]
          .filter((el) => el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth).length,
      }));
      expect(spills).toEqual({ page: 0, art: 0 });
    });
  }

  test('passes accessibility checks after the intro is dismissed', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /scroll to continue/i }).click();
    await expect(page.getByRole('heading', { name: FIRST_STEP })).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});

test.describe('Home — / (signed in)', () => {
  test.use({ storageState: 'e2e/.auth/admin.json' });

  test('goes straight to the signed-in home, with no intro', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(`${signedInHome()}$`));
    await expect(page.getByLabel(INTRO)).toHaveCount(0);
  });
});
