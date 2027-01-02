import { afterEach, describe, expect, it, vi } from 'vitest';
import { load } from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import * as flags from '@/lib/feature-flags';
import { Features } from '@/components/home/Features';
import { Roadmap } from '@/components/home/Roadmap';
import { DiscoverCreatorBanner } from '@/components/discover/DiscoverCreatorBanner';

const BADGE = /^(available now|coming soon|later|new)$/i;

const features = () => load(renderToStaticMarkup(<Features />));
const roadmap = () => load(renderToStaticMarkup(<Roadmap />));
type Doc = ReturnType<typeof load>;

const headings = ($: Doc) => $('h3').map((_, el) => $(el).text()).get();
const badges = ($: Doc) => $('*').filter((_, el) => BADGE.test($(el).text().trim())).length;

afterEach(() => vi.restoreAllMocks());

describe('Features', () => {
  it('shows the four live features in order, each linking to its page', () => {
    const $ = features();
    expect(headings($)).toEqual(['Discover deals', 'The board', 'Cards', 'Trip planner']);
    expect($('a').map((_, el) => $(el).attr('href')).get()).toEqual(['/discover', '/discover/board', '/cards', '/trip-planner']);
  });

  it('gives every tile a drawing that screen readers skip', () => {
    const $ = features();
    $('a').each((_, el) => expect($(el).find('> div:first-child > [aria-hidden="true"]')).toHaveLength(1));
  });

  it('has no status badges and no subtext under the heading', () => {
    const $ = features();
    expect(badges($)).toBe(0);
    expect($('h2').text()).toBe('Features');
    expect($('h2').siblings()).toHaveLength(0);
  });

  it('never shows digits on the drawn cards', () => {
    const $ = features();
    expect($('a[href="/cards"] [aria-hidden="true"]').text()).not.toMatch(/\d/);
  });

  it('hides a tile whose page is flagged off', () => {
    const real = flags.isEnabled;
    vi.spyOn(flags, 'isEnabled').mockImplementation((f) => f !== 'ui:board' && real(f));
    expect(headings(features())).toEqual(['Discover deals', 'Cards', 'Trip planner']);
  });

  it('hides the board tile with Discover, since its route sits under /discover', () => {
    const real = flags.isEnabled;
    vi.spyOn(flags, 'isEnabled').mockImplementation((f) => f !== 'ui:discover' && real(f));
    expect(headings(features())).toEqual(['Cards', 'Trip planner']);
  });
});

describe('Roadmap', () => {
  it('shows Covelo AI, the creator program and the four planned features', () => {
    expect(headings(roadmap())).toEqual([
      'Covelo AI',
      'Bring your audience to covelo',
      'Covelo for iPhone',
      'Points price search',
      'Price alerts',
      'Claude and ChatGPT connector',
    ]);
  });

  it('has no status badges and no subtext under the heading', () => {
    const $ = roadmap();
    expect(badges($)).toBe(0);
    expect($('h2').text()).toBe("What's next");
    expect($('h2').siblings()).toHaveLength(0);
  });

  it('has one waitlist button', () => {
    const $ = roadmap();
    expect($('button')).toHaveLength(1);
    expect($('button').text()).toBe('Join the creator waitlist');
  });

  it('hides the waitlist button while signups are switched off', () => {
    const real = flags.isEnabled;
    vi.spyOn(flags, 'isEnabled').mockImplementation((f) => f !== 'api:creators' && real(f));
    expect(roadmap()('button')).toHaveLength(0);
  });

  it('gives the Discover banner one button, the waitlist', () => {
    const $ = load(renderToStaticMarkup(<DiscoverCreatorBanner isDark={false} />));
    expect($('button').map((_, el) => $(el).text()).get()).toEqual(['Join the creator waitlist']);
  });

  it('never says how creators are paid, here or on Discover', () => {
    for (const text of [roadmap().text(), load(renderToStaticMarkup(<DiscoverCreatorBanner isDark={false} />)).text()]) {
      expect(text).toContain('Bring your audience to covelo');
      expect(text).not.toMatch(/\b(paid|pay|payout|earn|earnings|commission|revenue)\b/i);
    }
  });

  it('names SearchApi as plain text only', () => {
    const $ = roadmap();
    expect($('p').text()).toContain('will come from SearchApi');
    expect($.text()).not.toMatch(/partner|powered by/i);
    expect($('img, a')).toHaveLength(0);
  });
});
