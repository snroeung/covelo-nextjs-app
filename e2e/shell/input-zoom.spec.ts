import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { MOBILE } from '../utils/mobile-helpers';
import { SEARCH_ON, HOTELS_ON, FLIGHTS_ON } from '../utils/price-search';

// iOS Safari zooms in on a focused control under 16px and stays zoomed after
// blur. Every visible text control on a phone must therefore be ≥16px.

const ROUTES = [
  ...(SEARCH_ON ? ['/search'] : []),
  ...(HOTELS_ON ? ['/hotels'] : []),
  ...(FLIGHTS_ON ? ['/flights'] : []),
  '/discover/board',
  '/offers',
];

const CONTROLS =
  'input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="file"], [type="submit"], [type="button"], [type="reset"], [type="image"], [type="hidden"]), textarea, select, [contenteditable]:not([contenteditable="false"])';
// Exempt controls (`data-keep-font`) are measured too: opting out is only
// allowed for controls that set their own size of 16px or more.

async function controlFontSizes(page: Page) {
  return page.locator(CONTROLS).evaluateAll((els) =>
    els
      .filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
      .map((e) => ({
        id: e.id || e.getAttribute('name') || e.getAttribute('placeholder') || e.tagName,
        px: parseFloat(getComputedStyle(e).fontSize),
      })),
  );
}

test.describe('Form controls do not trigger focus zoom — phone', () => {
  test.use(MOBILE);

  for (const route of ROUTES) {
    test(`${route} text controls are at least 16px`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState('networkidle').catch(() => {});

      const sizes = await controlFontSizes(page);
      expect(sizes.filter((s) => s.px < 16)).toEqual([]);

      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }

  test('viewport keeps pinch zoom available', async ({ page }) => {
    await page.goto('/offers');
    const content = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(content).not.toMatch(/maximum-scale|user-scalable=no/);
  });
});

test.describe('Form controls keep their own size — desktop', () => {
  test('/hotels controls are not forced to 16px', async ({ page }) => {
    test.skip(!HOTELS_ON, 'Hotel price search is off (ui:hotels)');
    await page.goto('/hotels');
    await page.waitForLoadState('networkidle').catch(() => {});
    const sizes = await controlFontSizes(page);
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.some((s) => s.px < 16)).toBe(true);
  });
});
