import { describe, expect, it } from 'vitest';
import { checkWaitlist, waitlistSchema, type WaitlistDraft } from '@/lib/creators/waitlist';

const draft = (over: Partial<WaitlistDraft> = {}): WaitlistDraft => ({
  name: 'Ana Ruiz', email: 'ana@example.com', platforms: ['youtube'], links: ['https://youtube.com/@ana'], audienceSize: '', ...over,
});
const entry = (over?: Partial<WaitlistDraft>) => {
  const r = checkWaitlist(draft(over));
  if ('errors' in r) throw new Error(JSON.stringify(r.errors));
  return r.entry;
};
const errors = (over?: Partial<WaitlistDraft>) => {
  const r = checkWaitlist(draft(over));
  return 'errors' in r ? r.errors : null;
};

describe('checkWaitlist', () => {
  it('cleans up a good draft', () => {
    expect(entry({ name: '  Ana ', email: ' Ana@Example.COM ', platforms: ['blog', 'tiktok'], audienceSize: '5k_25k' })).toEqual({
      name: 'Ana', email: 'ana@example.com', platforms: ['blog', 'tiktok'], links: ['https://youtube.com/@ana'], audienceSize: '5k_25k',
    });
  });

  it('leaves audience size optional', () => expect(entry().audienceSize).toBeNull());

  it('reports every missing field of an empty form', () => {
    expect(errors({ name: ' ', email: '', platforms: [], links: [''] })).toEqual({
      name: 'Enter your name.',
      email: 'Enter a full email, like you@example.com.',
      platforms: 'Pick at least one.',
      links: { 0: 'Add a link that starts with https://.' },
    });
  });

  it.each(['ana', 'ana@', 'ana@example', 'a b@example.com'])('rejects the email %j', (email) => {
    expect(errors({ email })?.email).toBeTruthy();
  });

  it('drops empty extra link boxes', () => {
    expect(entry({ links: ['', 'https://a.com/x', ' '] }).links).toEqual(['https://a.com/x']);
  });

  it('puts a link error on the box it came from, past empty ones', () => {
    expect(errors({ links: ['https://a.com', '', 'nope'] })?.links).toEqual({ 2: expect.any(String) });
  });

  it.each(['instagram.com/ana', 'javascript:alert(1)', 'https://', 'https://localhost', 'https://a b.com', 'ftp://a.com'])('rejects the link %j', (link) => {
    expect(errors({ links: [link] })?.links[0]).toBeTruthy();
  });

  it('caps links at five and ignores a platform sent twice', () => {
    const base = entry();
    expect(waitlistSchema.safeParse({ ...base, links: Array(6).fill('https://a.com') }).success).toBe(false);
    expect(waitlistSchema.parse({ ...base, platforms: ['blog', 'blog'] }).platforms).toEqual(['blog']);
  });
});
