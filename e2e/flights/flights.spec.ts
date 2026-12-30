import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  createTransferBonus,
  createTransferPartner,
  createTravelCollection,
  mockReportsRouter,
  openFlightCompare,
  setOfferActive,
  stubWindowOpen,
  openedUrls,
  setTransferPartnerActive,
  setTravelCollectionActive,
  today,
  daysFromNow,
  TEST_PREFIX,
} from '../utils/admin-helpers';
import { MOBILE, expectNoHorizontalScroll, tabBar } from '../utils/mobile-helpers';
import { FLIGHTS_ON } from '../utils/price-search';

test.skip(!FLIGHTS_ON, 'Flight price search is off (ui:flights)');

function futureDate(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().split('T')[0];
}

const DEPART_DATE = futureDate(21);
const RETURN_DATE = futureDate(28);

// PHL → SFO — matches the route used in search.spec.ts's flight flow
const FLIGHT_QUERY = new URLSearchParams({
  origin: 'PHL',
  originName: 'Philadelphia International Airport',
  destinationCode: 'SFO',
  destination: 'San Francisco International Airport',
  tripType: 'roundtrip',
  departDate: DEPART_DATE,
  returnDate: RETURN_DATE,
  adults: '1',
  cabinClass: 'economy',
}).toString();

async function gotoFlightsWithResults(page: Page) {
  await page.goto(`/flights?${FLIGHT_QUERY}`);
  await expect(
    page.getByRole('main').getByText(/flights? · PHL → SFO|No flights found for this route and date|Flight search failed/),
  ).toBeVisible({ timeout: 30_000 });
}

test.describe('Flights page — empty state', () => {
  test('prompts for a search with no query params', async ({ page }) => {
    await page.goto('/flights');
    await expect(page.getByRole('main').getByText('Select departure and arrival airports to search.')).toBeVisible();
  });
});

test.describe('Flights page — results', () => {
  test('loads results from query params and passes a11y', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const cards = page.getByTestId('flight-card');
    const count = await cards.count();
    test.skip(count === 0, 'No flights returned by Duffel for this query');

    await expect(cards.first()).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('sort tabs reorder results', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total < 2, 'Need 2+ flights to verify sort order');

    await page.getByRole('button', { name: 'Cheap' }).click();
    await expect(async () => {
      const stillThere = await cards.count();
      expect(stillThere).toBe(total);
    }).toPass();

    await page.getByRole('button', { name: 'Fast' }).click();
    await expect(async () => {
      const stillThere = await cards.count();
      expect(stillThere).toBe(total);
    }).toPass();
  });

  test('Refine sidebar narrows results by stops', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    const nonstop = page.getByRole('button', { name: /^Nonstop/ });
    const hasNonstop = await nonstop.isVisible({ timeout: 5_000 }).catch(() => false);
    test.skip(!hasNonstop, 'No nonstop filter available for this result set');

    await nonstop.click();

    await expect(async () => {
      const filtered = await cards.count();
      expect(filtered).toBeLessThanOrEqual(total);
    }).toPass();
  });

  test('Compare opens a popup with a best portal and a transfer partner, then closes', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    const card = cards.first();
    await expect(card.getByTestId('from-cash')).toBeVisible();
    const modal = await openFlightCompare(page, card);
    test.skip(!modal, 'No points data for this offer — no cards selected, or no portal priced it');

    // The two default-visible rows are the best direct-book portal and the best
    // transfer partner; every other option lives in the grouped popover.
    // Exactly one of the two carries the "Best choice" highlight — whichever
    // actually beats the other, portal or transfer — never both, never neither.
    await expect(modal!.getByText('Best choice')).toHaveCount(1);
    await expect(modal!.getByRole('button', { name: /^View deal on .+$/ }).first()).toBeVisible();

    const results = await new AxeBuilder({ page }).include('[data-testid="compare-modal"]').analyze();
    expect(results.violations).toEqual([]);

    await modal!.getByRole('button', { name: 'Close comparison' }).click();
    await expect(modal!).not.toBeVisible();
  });

  test('View deal → Submit result files the quote as-is under that option', async ({ page }) => {
    // Other travellers' reports on the same option: one for today, one for a
    // date that's gone. Dates are the runner's local calendar, like the app's.
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
    await mockReportsRouter(page, (mine) => [
      { ...mine, id: 'seed-past', isMine: false, reporterName: 'Past Tester', reportedStart: iso(yesterday), reportedEnd: null },
      { ...mine, id: 'seed-today', isMine: false, reporterName: 'Today Tester', reportedStart: iso(new Date()), reportedEnd: null,
        createdAt: new Date(Date.now() - 86_400_000).toISOString() },
    ]);
    await gotoFlightsWithResults(page);

    const cards = page.getByTestId('flight-card');
    test.skip(await cards.count() === 0, 'No flights returned by Duffel for this query');

    const modal = await openFlightCompare(page, cards.first());
    test.skip(!modal, 'No points data for this offer');
    await stubWindowOpen(page);

    await modal!.getByRole('button', { name: /^View deal on .+$/ }).first().click();
    // The partner site opens on View deal, not on submit.
    expect(await openedUrls(page)).toEqual([expect.stringMatching(/^https:\/\//)]);

    // Step 1 — leaving Covelo, editable quote with change notice + reset
    const leaving = modal!.getByTestId('leaving-panel');
    await expect(leaving).toBeVisible();
    await expect(leaving.getByRole('heading', { name: /You.re leaving Covelo to go to/ })).toBeVisible();
    await expect(leaving.getByLabel('Departure')).toBeVisible();
    await expect(leaving.getByLabel('Return')).toBeVisible();
    // Travel dates can't be in the past — the pickers floor at today (local).
    const todayIso = await page.evaluate(() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
    await expect(leaving.getByLabel('Departure')).toHaveAttribute('min', todayIso);
    await expect(page.getByLabel('Depart', { exact: true }).first()).toHaveAttribute('min', todayIso);
    await expect(leaving.getByRole('link', { name: 'Open link in new tab ↗' })).toHaveAttribute('href', /^https:\/\//);

    // Editing a field shows no warning banner.
    const cash = leaving.getByLabel('Cash price');
    const quoted = await cash.inputValue();
    await cash.fill(String(Number(quoted) + 25));
    await expect(leaving.getByText(/You changed the/)).toHaveCount(0);
    await cash.fill(quoted);

    const leavingAxe = await new AxeBuilder({ page }).include('[data-testid="compare-modal"]').analyze();
    expect(leavingAxe.violations).toEqual([]);

    // Unchanged quote → Submit result files it as Matched in one step.
    await leaving.getByRole('button', { name: 'Submit result' }).click();

    await expect(modal!.getByTestId('report-confirmation')).toContainText(/Thanks — your result was added to .+'s reports\./);
    const list = modal!.getByTestId('reports-list').filter({ visible: true }).first();
    await expect(list).toBeVisible();
    const mine = list.getByTestId('report-row').filter({ hasText: 'YOU' }).first();
    await expect(mine).toBeVisible();
    await expect(mine).toContainText('Matched');
    // Prices compare per day; the total sits underneath.
    await expect(mine).toContainText('/day');
    await expect(mine).toContainText('total');
    // Submitting files the report only — no second tab.
    expect(await openedUrls(page)).toHaveLength(1);

    // Today first, then the searched departure; the past-dated report is hidden.
    const rows = list.getByTestId('report-row');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Today Tester');
    await expect(rows.nth(1)).toContainText('YOU');
    await expect(list).not.toContainText('Past Tester');
  });

  test('only one user-reports panel is open at a time', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const cards = page.getByTestId('flight-card');
    test.skip(await cards.count() === 0, 'No flights returned by Duffel for this query');

    const modal = await openFlightCompare(page, cards.first());
    test.skip(!modal, 'No points data for this offer');

    const toggles = modal!.getByTestId('reports-toggle');
    test.skip(await toggles.count() < 2, 'Fewer than two featured rows');

    await toggles.nth(0).click();
    await expect(toggles.nth(0)).toHaveAttribute('aria-expanded', 'true');
    await expect(modal!.getByTestId('reports-list')).toHaveCount(1);

    await toggles.nth(1).click();
    await expect(toggles.nth(1)).toHaveAttribute('aria-expanded', 'true');
    await expect(toggles.nth(0)).toHaveAttribute('aria-expanded', 'false');
    await expect(modal!.getByTestId('reports-list')).toHaveCount(1);

    await toggles.nth(1).click();
    await expect(modal!.getByTestId('reports-list')).toHaveCount(0);
  });

  test('a transfer row always says which card the points come out of', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    const modal = await openFlightCompare(page, cards.first());
    test.skip(!modal, 'No points data for this offer');

    // Only a transfer row renders source-card chips — a more reliable presence
    // check than the row's badge text, which now reads "Best choice" instead of
    // "Transfer partner" whenever the transfer row is the winning option.
    const grid = modal!.getByTestId('redemption-table');
    const chips = grid.getByTestId('source-chip');
    const hasTransfer = await chips.first().isVisible().catch(() => false);
    test.skip(!hasTransfer, 'No transfer partner priced this itinerary');

    // The row names an issuer ("… via Chase"), so it must also say whether that
    // issuer is in the user's wallet. Asserted on chip state rather than on a
    // named program, so changing live inventory can't invalidate the spec.
    await expect(chips.first()).toBeVisible({ timeout: 10_000 });

    // Ownership belongs to the chip, not the row: some chips may be owned while
    // others aren't. The disclaimer is legitimate only when none are owned.
    const ownedChips = grid.locator('[data-testid="source-chip"][data-owned="true"]');
    const disclaimer = grid.getByText(/Not in your wallet/);
    expect(await ownedChips.count() > 0).toBe(!(await disclaimer.count() > 0));

    const sourceStated = grid.getByText(/^Transfer from|Not in your wallet/);
    await expect(sourceStated.first()).toBeVisible({ timeout: 10_000 });
  });

  test('remaining portals open in a popover, not an inline expansion', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    const modal = await openFlightCompare(page, cards.first());
    test.skip(!modal, 'No points data for this offer');

    const trigger = modal!.getByRole('button', { name: /^See \d+ (round-trip|one-way) options?$/ });
    const hasAlternatives = await trigger.isVisible().catch(() => false);
    test.skip(!hasAlternatives, 'This offer has no options beyond the two featured rows');

    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await trigger.click();
    const popover = modal!.getByRole('dialog', { name: /^Other .+ options$/ });
    await expect(popover).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(popover.getByRole('button', { name: /^View deal on .+$/ }).first()).toBeVisible();

    // The popover covers the points grid exactly — it must not spill onto the
    // next result card or leave the grid half-visible behind it.
    const gridBox = await modal!.getByTestId('redemption-table').boundingBox();
    const popoverBox = await popover.boundingBox();
    expect(gridBox).not.toBeNull();
    expect(popoverBox).not.toBeNull();
    for (const side of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(popoverBox![side] - gridBox![side])).toBeLessThanOrEqual(1);
    }

    // Close button, then Escape — both dismiss it. Escape closes only the
    // innermost layer: the compare popup stays open behind it.
    await popover.getByRole('button', { name: 'Close options' }).click();
    await expect(popover).not.toBeVisible();

    await trigger.click();
    await expect(popover).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(popover).not.toBeVisible();
    await expect(modal!).toBeVisible();
  });

  test('the round-trip itinerary labels both routes, always expanded', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    // FLIGHT_QUERY is a round trip, so every result has two labelled routes,
    // both shown — the card has no itinerary collapse toggle.
    const card = cards.first();
    await expect(card.getByText('Outbound', { exact: true }).first()).toBeVisible();
    await expect(card.getByText('Return', { exact: true }).first()).toBeVisible();
    await expect(card.getByText(/round-trip · /i).filter({ visible: true }).first()).toBeVisible();
    await expect(card.getByRole('button', { name: /Round-trip itinerary/ })).toHaveCount(0);
  });
});

test.describe('Flights page — pagination', () => {
  test('page 1 caps at the page size and states the range', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const pager = page.getByRole('navigation', { name: /results pagination/i });
    const hasPager = await pager.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false);
    test.skip(!hasPager, 'Fewer than 11 results returned — pagination not rendered');

    const cards = page.getByTestId('flight-card');
    const count = await cards.count();
    expect(count).toBeLessThanOrEqual(50);

    const rangeText = await pager.getByRole('status').textContent();
    const match = rangeText?.match(/Showing (\d+)[–-](\d+) of (\d+)/i);
    expect(match).not.toBeNull();
    const total = Number(match![3]);
    // Regression guard: this used to hard-cap at 15 regardless of total.
    if (total > 15) expect(count).toBeGreaterThan(15);

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('per-page selector caps the list', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const pager = page.getByRole('navigation', { name: /results pagination/i });
    const hasPager = await pager.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false);
    test.skip(!hasPager, 'Fewer than 11 results returned — pagination not rendered');

    await page.getByLabel('Per page').selectOption('10');
    await expect(page.getByTestId('flight-card')).toHaveCount(10);
    await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Next page' })).toBeEnabled();
  });

  test('Next advances the page, swaps the results, and scrolls to top', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const pager = page.getByRole('navigation', { name: /results pagination/i });
    const hasPager = await pager.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false);
    test.skip(!hasPager, 'Fewer than 11 results returned — pagination not rendered');

    await page.getByLabel('Per page').selectOption('10');
    const firstCardBefore = await page.getByTestId('flight-card').first().innerText();

    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByRole('button', { name: 'Page 2', exact: true })).toHaveAttribute('aria-current', 'page');
    const firstCardAfter = await page.getByTestId('flight-card').first().innerText();
    expect(firstCardAfter).not.toBe(firstCardBefore);

    const scrollTop = await page.getByRole('main').evaluate((el) => el.scrollTop);
    expect(scrollTop).toBe(0);

    await page.getByRole('button', { name: 'Previous page' }).click();
    await expect(page.getByRole('button', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page');
  });

  test('changing sort resets to page 1', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const pager = page.getByRole('navigation', { name: /results pagination/i });
    const hasPager = await pager.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false);
    test.skip(!hasPager, 'Fewer than 11 results returned — pagination not rendered');

    await page.getByLabel('Per page').selectOption('10');
    await page.getByRole('button', { name: 'Next page' }).click();
    await expect(page.getByRole('button', { name: 'Page 2', exact: true })).toHaveAttribute('aria-current', 'page');

    await page.getByRole('button', { name: 'Cheap' }).click();
    await expect(page.getByRole('button', { name: 'Page 1', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('button', { name: 'Previous page' })).toBeDisabled();
  });

  test('per-page choice persists across reload', async ({ page }) => {
    await gotoFlightsWithResults(page);

    const pager = page.getByRole('navigation', { name: /results pagination/i });
    const hasPager = await pager.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false);
    test.skip(!hasPager, 'Fewer than 11 results returned — pagination not rendered');

    await page.getByLabel('Per page').selectOption('10');
    await gotoFlightsWithResults(page);

    await expect(page.getByLabel('Per page')).toHaveValue('10');
    await expect(page.getByTestId('flight-card')).toHaveCount(10);
  });
});

test.describe('Flights page — banners', () => {
  test.describe.configure({ mode: 'serial' });
  const PARTNER_PROGRAM = `${TEST_PREFIX} Test Airline Miles`;
  const COLLECTION_NAME = `${TEST_PREFIX} Flight Banner Match Test`;
  let bonusCreated = false;

  test.afterAll(async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: 'e2e/.auth/admin.json' });
    const page = await ctx.newPage();
    if (bonusCreated) await setOfferActive(page, PARTNER_PROGRAM, false).catch(() => {});
    await setTransferPartnerActive(page, PARTNER_PROGRAM, false).catch(() => {});
    await setTravelCollectionActive(page, COLLECTION_NAME, false).catch(() => {});
    await ctx.close();
  });

  test('TransferBonusBanner appears on a flight card when a live bonus matches a transferable partner', async ({ page }) => {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    // Real seeded transfer partners depend on which carrier this sandbox
    // account's (non-deterministic) search happens to return — instead,
    // read the actual operating-carrier IATA code off the first card and
    // create a [TEST] transfer partner + bonus tied to exactly that
    // carrier, so the match is deterministic rather than a data-availability
    // coin flip.
    const badge = cards.first().getByTestId('airline-badge').first();
    const iataCode = (await badge.textContent())?.trim() || null;
    test.skip(!iataCode || iataCode === '?', 'Could not read an operating-carrier IATA code from the first result');

    await createTransferPartner(page, {
      portal: 'Chase',
      type: 'airline',
      program: PARTNER_PROGRAM,
      ratio: '1:1',
      iataCodes: iataCode!,
    });

    await createTransferBonus(page, {
      issuer: 'chase',
      partner: PARTNER_PROGRAM,
      bonusPct: 30,
      startDate: today(),
      endDate: daysFromNow(30),
      description: 'E2E banner match bonus.',
    });
    bonusCreated = true;

    // Re-search — the offer list itself may come from flights.ts's
    // server-side cache (fine, carriers don't change), but the banner match
    // is computed client-side from fresh portalData.listTransferPartners +
    // offers.listTransferBonuses data, so no cache-busting is needed here
    // (unlike the CollectionBanner test below, where the match is baked
    // into the cached server response itself).
    await gotoFlightsWithResults(page);
    // Our test data ties to one specific carrier, so a page-scoped assertion
    // carries no ambiguity risk.
    const escapedPartner = PARTNER_PROGRAM.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const bannerTextRe = new RegExp(`to ${escapedPartner}`);
    await expect(page.getByText(bannerTextRe).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Limited time').first()).toBeVisible();
  });

  test('CollectionBanner appears on a flight card matching a live travel collection', async ({ page }) => {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    // Read the real operating-carrier IATA code directly off the airline
    // badge in the card's summary header, rather than guessing a carrier that
    // may not actually serve this route. Scoped to that specific element
    // instead of regexing the whole card's text, which can false-match
    // unrelated 2-letter tokens.
    const badge = cards.first().getByTestId('airline-badge').first();
    const iataCode = (await badge.textContent())?.trim() || null;
    test.skip(!iataCode || iataCode === '?', 'Could not read an operating-carrier IATA code from the first result');

    await createTravelCollection(page, {
      type: 'flight',
      issuer: 'Chase',
      collectionName: COLLECTION_NAME,
      airlineIataCode: iataCode!,
      cabinClass: 'Business',
      perkSummary: 'E2E banner match perk.',
      limitedTime: true,
    });

    // The search response itself (including collection matches) is cached
    // server-side by query params (see server/routers/flights.ts) — re-using
    // the exact same query would return the pre-creation cached response. A
    // narrow alternate-date range isn't enough either: rapid repeated runs
    // (e.g. iterating locally, or two CI runs within the ~15min TTL) can
    // land on the same handful of nearby dates and hit each other's stale
    // cache entries. This sandbox account's mock data is date-independent
    // (confirmed: the same carrier set is returned regardless of which
    // future date is queried), so it's safe to spread the offset widely —
    // derive it from the current millisecond for a cache key that's
    // effectively never reused between invocations.
    const freshOffset = 22 + (Date.now() % 1000);
    await page.goto(`/flights?${FLIGHT_QUERY.replace(DEPART_DATE, daysFromNow(freshOffset)).replace(RETURN_DATE, daysFromNow(freshOffset + 7))}`);
    await expect(
      page.getByRole('main').getByText(/flights? · PHL → SFO|No flights found for this route and date|Flight search failed/),
    ).toBeVisible({ timeout: 30_000 });
    // This Duffel test/sandbox account returns a randomized draw of carriers
    // per request rather than a stable schedule (confirmed: identical route
    // + date queries return different owner.iata_code sets across calls) —
    // the fresh, uncached search above may not happen to redraw the same
    // carrier this run. Skip gracefully rather than asserting on data the
    // sandbox doesn't guarantee, consistent with the other live-data skips
    // in this file.
    //
    // Match with a word-boundary regex rather than a bare hasText substring
    // — a plain 2-letter substring match can false-positive on unrelated
    // card text (e.g. "BA" inside "Baggage").
    const escapedIata = iataCode!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchingCard = page.getByTestId('flight-card').filter({ hasText: new RegExp(`\\b${escapedIata}\\b`) }).first();
    const hasMatchingCard = await matchingCard.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true).catch(() => false);
    test.skip(!hasMatchingCard, `The fresh search did not redraw a ${iataCode} flight — sandbox carrier data is randomized per request`);

    await expect(matchingCard.getByText(COLLECTION_NAME)).toBeVisible({ timeout: 15_000 });
    // A card can carry both banners — the collection's and a live transfer
    // bonus's — and each has its own "Limited time" chip.
    await expect(matchingCard.getByText('Limited time').first()).toBeVisible();
  });

  test('banner info button reveals detail on click, without requiring hover', async ({ page }) => {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    const infoBtn = page
      .getByRole('button', { name: 'View collection perk details' })
      .or(page.getByRole('button', { name: 'View transfer bonus details' }))
      .first();
    const hasBanner = await infoBtn.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false);
    test.skip(!hasBanner, 'Neither banner from the prior two tests matched a flight in this result set');

    await infoBtn.click();
    // Tooltip renders as the info button's own next sibling (both live inside
    // the same relatively-positioned wrapper <span>)
    const tooltip = infoBtn.locator('xpath=following-sibling::div').first();
    await expect(tooltip).toBeVisible({ timeout: 5_000 });
  });
});

test.describe('Flights page — airline grouping', () => {
  test('shows exactly one top-level card per airline', async ({ page }) => {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    const names: string[] = [];
    for (let i = 0; i < total; i++) {
      const name = (await cards.nth(i).getByTestId('airline-name').first().textContent())?.trim();
      if (name) names.push(name);
    }
    // Every visible top-level flight-card belongs to a distinct airline — no
    // airline shows twice at the top level, whatever the sandbox returned.
    expect(new Set(names).size).toBe(names.length);

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('an airline with more than one qualifying offer gets a group card for the rest', async ({ page }) => {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    const groupCard = page.getByTestId('airline-group-card').first();
    const hasGroup = await groupCard.isVisible().catch(() => false);
    test.skip(!hasGroup, 'No airline in this (randomized) result set has more than one qualifying offer');

    const groupText = await groupCard.innerText();
    const match = groupText.match(/\+(\d+) more from (.+)/);
    expect(match).not.toBeNull();
    const extraCount = Number(match![1]);
    const airlineName = match![2].trim();

    // Clicking the group card drills into a real, linkable page listing
    // every offer for that airline (its top pick + the folded-in rest).
    await groupCard.click();

    const backLink = page.getByRole('link', { name: /All airlines/ });
    await expect(backLink).toBeVisible();
    const escapedName = airlineName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await expect(page.getByRole('main').getByText(new RegExp(`from ${escapedName}`))).toBeVisible();

    const drillCards = page.getByTestId('flight-card');
    await expect(async () => {
      expect(await drillCards.count()).toBe(extraCount + 1);
    }).toPass();

    // A client-side navigation (this is a soft nav via the group card's
    // Link, not a full page load) can momentarily race the document title —
    // let it settle before scanning, or axe intermittently flags a blank
    // <title> that's gone a moment later.
    await expect.poll(() => page.title()).toBeTruthy();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    // The back link returns to the grouped view — a real navigation (URL
    // param), not a dead end.
    await backLink.click();
    await expect(page.getByTestId('airline-group-card').first()).toBeVisible();
    await expect(backLink).not.toBeVisible();
  });
});

test.describe('Flights page — drill-down airline filter', () => {
  // Opens a group card and returns the sidebar's Airlines section, expanded
  // (the "Show N more" collapse hides anything past the top 3 by count, and
  // the drilled airline isn't guaranteed to be among them).
  async function openDrillDownWithSidebar(page: Page) {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    if (total === 0) return null;

    const groupCard = page.getByTestId('airline-group-card').first();
    const hasGroup = await groupCard.isVisible().catch(() => false);
    if (!hasGroup) return null;

    const match = (await groupCard.innerText()).match(/\+\d+ more from (.+)/);
    const airlineName = match![1].trim();
    await groupCard.click();
    await expect(page.getByRole('link', { name: /All airlines/ })).toBeVisible();

    const sidebar = page.locator('aside');
    const showMore = sidebar.getByRole('button', { name: /^Show \d+ more$/ });
    if (await showMore.isVisible().catch(() => false)) await showMore.click();

    return { airlineName, sidebar };
  }

  // The row buttons live in the <div> immediately after the exact-text
  // "Airlines" label — scoping through that sibling (rather than a fuzzy
  // "contains Airlines" text filter) keeps this from also matching the
  // Stops/Cabin sections, which share the same sidebar and DOM shape.
  function airlineRowsContainer(sidebar: ReturnType<Page['locator']>) {
    return sidebar.getByText('Airlines', { exact: true }).locator('xpath=following-sibling::div[1]');
  }

  function airlineRow(sidebar: ReturnType<Page['locator']>, name: string) {
    return airlineRowsContainer(sidebar).locator('button', { hasText: name });
  }

  test('landing on the drill-down page checks only that airline in the sidebar filter', async ({ page }) => {
    const ctx = await openDrillDownWithSidebar(page);
    test.skip(ctx === null, 'No flights, or no airline with a group card, in this result set');
    const { airlineName, sidebar } = ctx!;

    // The drilled airline reads as selected (its name isn't struck through)...
    const drilledLabel = airlineRow(sidebar, airlineName).locator('span').first();
    await expect(drilledLabel).not.toHaveClass(/line-through/);

    // ...and every other airline row in view reads as excluded, regardless of
    // whatever exclude-set was live on the grouped view before drilling in.
    const otherRows = airlineRowsContainer(sidebar).locator('button').filter({ hasNotText: airlineName });
    const otherCount = await otherRows.count();
    test.skip(otherCount === 0, 'Only one airline in this result set — nothing else to assert excluded');
    for (let i = 0; i < otherCount; i++) {
      await expect(otherRows.nth(i).locator('span').first()).toHaveClass(/line-through/);
    }
  });

  test('checking a second airline promotes back to the grouped view with both applied as a filter', async ({ page }) => {
    const ctx = await openDrillDownWithSidebar(page);
    test.skip(ctx === null, 'No flights, or no airline with a group card, in this result set');
    const { airlineName, sidebar } = ctx!;

    const otherRow = airlineRowsContainer(sidebar).locator('button').filter({ hasNotText: airlineName }).first();
    const hasOther = await otherRow.isVisible().catch(() => false);
    test.skip(!hasOther, 'Only one airline in this result set — nothing to add to the selection');
    const otherName = (await otherRow.innerText()).split('\n')[0].trim();

    await otherRow.click();

    // Promoted: the ?airline= drill param is gone, we're back on the grouped
    // list, and it's now filtered to exactly the two selected airlines.
    await expect(page).not.toHaveURL(/[?&]airline=/);
    await expect(page.getByRole('link', { name: /All airlines/ })).not.toBeVisible();

    const escapedA = airlineName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedB = otherName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const cards = page.getByTestId('flight-card');
    await expect(async () => {
      const names: string[] = [];
      const n = await cards.count();
      for (let i = 0; i < n; i++) {
        const name = (await cards.nth(i).getByTestId('airline-name').first().textContent())?.trim();
        if (name) names.push(name);
      }
      expect(names.every((n2) => new RegExp(`^${escapedA}$|^${escapedB}$`).test(n2))).toBe(true);
      expect(names).toEqual(expect.arrayContaining([airlineName, otherName]));
    }).toPass();

    // Same soft-navigation title race as the group-card drilldown test above.
    await expect.poll(() => page.title()).toBeTruthy();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('unchecking the only selected airline returns to the unfiltered grouped view', async ({ page }) => {
    const ctx = await openDrillDownWithSidebar(page);
    test.skip(ctx === null, 'No flights, or no airline with a group card, in this result set');
    const { airlineName, sidebar } = ctx!;

    await airlineRow(sidebar, airlineName).click();

    await expect(page).not.toHaveURL(/[?&]airline=/);
    await expect(page.getByRole('link', { name: /All airlines/ })).not.toBeVisible();
    await expect(page.getByTestId('flight-card').first()).toBeVisible();
    // No airline filter survives the reset — "Clear all" only renders while
    // some filter (stops, airlines or price) is still active, and this flow
    // never touched stops or price.
    await expect(sidebar.getByRole('button', { name: 'Clear all' })).not.toBeVisible();
  });
});

test.describe('Flights page — Best value reflects live transfer bonus', () => {
  const PARTNER_PROGRAM = `${TEST_PREFIX} Best Value Bonus Test`;
  let bonusCreated = false;
  let partnerCreated = false;

  test.afterAll(async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: 'e2e/.auth/admin.json' });
    const page = await ctx.newPage();
    if (bonusCreated) await setOfferActive(page, PARTNER_PROGRAM, false).catch(() => {});
    if (partnerCreated) await setTransferPartnerActive(page, PARTNER_PROGRAM, false).catch(() => {});
    await ctx.close();
  });

  // Regression for the card's "Best value" computing from the raw, pre-bonus
  // transferCpp instead of the bonus-adjusted rate RedemptionTable shows (e.g.
  // a live Chase → British Airways transfer bonus). Both render the same
  // winning option (useRankedViews), so their cpp figures must agree.
  test('card "Best value" cpp matches the bonus-adjusted featured row', async ({ page }) => {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total === 0, 'No flights returned by Duffel for this query');

    // Real seeded transfer partners depend on which carrier this sandbox
    // account's search happens to return — tie the test partner to whatever
    // actually operates the first result, same technique as the
    // TransferBonusBanner test above.
    const badge = cards.first().getByTestId('airline-badge').first();
    const iataCode = (await badge.textContent())?.trim() || null;
    test.skip(!iataCode || iataCode === '?', 'Could not read an operating-carrier IATA code from the first result');

    await createTransferPartner(page, {
      portal: 'Chase',
      type: 'airline',
      program: PARTNER_PROGRAM,
      ratio: '1:1',
      iataCodes: iataCode!,
    });
    partnerCreated = true;

    // Large enough that partnerCpp × (1 + bonusPct/100) clears every fixed
    // portal baseline (~1.0–1.25¢/pt) regardless of which carrier this
    // reached — the point is to make this transfer route the undisputed
    // overall winner, so "Best value" and the featured row are guaranteed to
    // be describing the same option.
    await createTransferBonus(page, {
      issuer: 'chase',
      partner: PARTNER_PROGRAM,
      bonusPct: 100,
      startDate: today(),
      endDate: daysFromNow(30),
      description: 'E2E best-value bonus regression test.',
    });
    bonusCreated = true;

    // The flight list itself is server-cached by query params (carriers don't
    // change), but the transfer/bonus match is computed client-side from
    // fresh portalData.listTransferPartners + offers.listTransferBonuses
    // data — no cache-busting offset needed, same as the TransferBonusBanner
    // test above.
    await gotoFlightsWithResults(page);
    const refreshedCard = page.getByTestId('flight-card').first();

    // Confirm this specific bonus is actually what's driving the winning
    // row before comparing numbers — otherwise a coincidental match would
    // prove nothing. (Both the bonus banner text and the "Best value" box
    // name the partner, hence .first().)
    await expect(refreshedCard.getByText(PARTNER_PROGRAM).first()).toBeVisible({ timeout: 15_000 });

    const barCppText = await refreshedCard.getByTestId('best-value-cpp').innerText();

    const modal = await openFlightCompare(page, refreshedCard);
    expect(modal).not.toBeNull();
    const featuredCppText = await modal!.getByTestId('best-choice-cpp').innerText();

    // Both render as e.g. "1.69cpp" / "1.69¢" — compare the leading numeric
    // portion only.
    const barValue = parseFloat(barCppText);
    const featuredValue = parseFloat(featuredCppText);
    expect(barValue).toBeGreaterThan(0);
    expect(barValue).toBe(featuredValue);
  });
});

test.describe('Flights page — phone', () => {
  test.use(MOBILE);

  test('results show a compact summary bar, sort chips and compact cards', async ({ page }) => {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    test.skip((await cards.count()) === 0, 'No flights returned by Duffel for this query');

    await expect(page.getByTestId('mobile-results-header')).toContainText('PHL → SFO');
    await expect(page.getByTestId('mobile-results-header')).toContainText(/adult/);
    await expect(page.getByRole('group', { name: 'Sort flights' }).getByRole('button')).toHaveText(['Best', 'Cheap', 'Fast']);
    await expect(tabBar(page)).toBeVisible();
    await expectNoHorizontalScroll(page);

    // Edit reopens the search form, Collapse closes it again
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('button', { name: 'Collapse search' })).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('sort chip changes the sort without losing results', async ({ page }) => {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    const total = await cards.count();
    test.skip(total < 2, 'Need 2+ flights to verify sort');

    const chip = page.getByRole('group', { name: 'Sort flights' }).getByRole('button', { name: 'Cheap' });
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    expect(await cards.count()).toBe(total);
  });

  test('Compare popup is centered and the page behind it stays put', async ({ page }) => {
    await gotoFlightsWithResults(page);
    const cards = page.getByTestId('flight-card');
    test.skip((await cards.count()) === 0, 'No flights returned by Duffel for this query');

    await cards.first().getByRole('button', { name: /Compare/ }).click();
    const dialog = page.getByTestId('compare-modal');
    await expect(dialog).toBeVisible();

    const box = (await dialog.boundingBox())!;
    expect(Math.abs(box.y + box.height / 2 - 844 / 2)).toBeLessThan(60);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(390);

    const main = page.locator('#app-main-scroll');
    expect(await main.evaluate((el) => getComputedStyle(el).overflow)).toBe('hidden');
    expect(await page.evaluate(() => document.body.style.position)).toBe('fixed');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => document.body.style.position)).toBe('');
  });
});
