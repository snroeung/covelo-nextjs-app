import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: vi.fn() }));
vi.mock('@/lib/redis', () => ({ redis: { get: vi.fn(), set: vi.fn(), del: vi.fn() } }));
const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/lib/feature-flags', () => ({ isEnabled: (f: string) => !flags.off.has(f) }));

import { CACHE, cacheKeys } from '@/lib/cache-config';
import { redis } from '@/lib/redis';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { appRouter } from '@/server/routers/_app';

type Result = { data: unknown; error: unknown };
type Builder = Record<string, ReturnType<typeof vi.fn>>;

function builder(result: Result): Builder {
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'in', 'order', 'limit', 'insert', 'update']) b[m] = vi.fn().mockReturnValue(b);
  b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(result).then(ok, bad);
  return b as Builder;
}

/** Each `from()` call gets the next result; returns the builders for assertions. */
function client(results: Result[]) {
  const made: Builder[] = results.map(builder);
  let i = 0;
  return { made, from: vi.fn(() => made[Math.min(i++, made.length - 1)]) };
}

function session(results: Result[], role: 'admin' | 'member' | null = null) {
  const c = client(results);
  vi.mocked(createClient).mockResolvedValue({
    from: c.from,
    auth: { getUser: vi.fn().mockResolvedValue({
      data: { user: role ? { id: 'user-1', app_metadata: role === 'admin' ? { role } : {} } : null },
      error: null,
    }) },
  } as never);
  return c;
}

const row = { id: 'amex_gold', issuer: 'amex', name: 'Gold', annual_fee: 325, features: [], visible: true };
const input = {
  isNew: false, id: 'amex_gold', issuer: 'amex' as const, name: 'Gold', annual_fee: 325, points_currency: 'Membership Rewards',
  earn_rates: '', issuer_url: null, image_key: 'amex_gold', visible: true,
  features: [{ title: 'Dining', description: '', short_label: '' }],
};
const caller = () => appRouter.createCaller({});

beforeEach(() => {
  vi.clearAllMocks();
  flags.off.clear();
  vi.mocked(redis.get).mockResolvedValue(null);
  vi.mocked(redis.set).mockResolvedValue('OK');
  vi.mocked(redis.del).mockResolvedValue(1);
});

describe('cards.list', () => {
  it('reads visible rows only, never asks for updated_by, and caches the answer', async () => {
    const c = session([{ data: [row], error: null }]);
    expect(await caller().cards.list()).toEqual([row]);
    expect(c.made[0].eq).toHaveBeenCalledWith('visible', true);
    expect(c.made[0].select.mock.calls[0][0]).not.toContain('updated_by');
    expect(redis.set).toHaveBeenCalledWith(cacheKeys.cardCatalog(), [row], { ex: CACHE.cardCatalog.ttl });
  });

  it('answers from cache without touching the database', async () => {
    vi.mocked(redis.get).mockResolvedValue([row]);
    const c = session([{ data: [], error: null }]);
    expect(await caller().cards.list()).toEqual([row]);
    expect(c.from).not.toHaveBeenCalled();
  });

  it('skips Redis when its flag is off, and does not cache a failure', async () => {
    flags.off.add('integration:redis:cards');
    session([{ data: [row], error: null }]);
    await caller().cards.list();
    expect(redis.get).not.toHaveBeenCalled();
    expect(redis.set).not.toHaveBeenCalled();

    flags.off.clear();
    session([{ data: null, error: { message: 'down' } }]);
    await expect(caller().cards.list()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('is off when api:cards is off', async () => {
    flags.off.add('api:cards');
    await expect(caller().cards.list()).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('cards.adminList', () => {
  it('names the last editor without exposing the user id', async () => {
    session([], 'admin');
    const c = client([
      { data: [{ ...row, updated_by: 'user-1' }, { ...row, id: 'amex_green', updated_by: null }], error: null },
      { data: [{ id: 'user-1', display_name: 'Sam' }], error: null },
    ]);
    vi.mocked(getSupabaseAdmin).mockReturnValue(c as never);
    const list = await caller().cards.adminList();
    expect(list.map((r) => r.updated_by_name)).toEqual(['Sam', null]);
    expect(list[0]).not.toHaveProperty('updated_by');
  });

  it.each([['member' as const, 'FORBIDDEN'], [null, 'UNAUTHORIZED']])('refuses %s', async (role, code) => {
    session([], role);
    await expect(caller().cards.adminList()).rejects.toMatchObject({ code });
  });
});

describe('cards.upsert', () => {
  it('saves an existing card, records who, and clears the cache', async () => {
    const c = session([{ data: [{ id: 'amex_gold' }], error: null }], 'admin');
    expect(await caller().cards.upsert(input)).toEqual({ id: 'amex_gold' });
    const saved = c.made[0].update.mock.calls[0][0];
    expect(saved).toMatchObject({ name: 'Gold', updated_by: 'user-1' });
    expect(saved).not.toHaveProperty('isNew');
    expect(redis.del).toHaveBeenCalledWith(cacheKeys.cardCatalog());
  });

  it('puts a new card last', async () => {
    const c = session([{ data: [{ sort_order: 140 }], error: null }, { data: null, error: null }], 'admin');
    await caller().cards.upsert({ ...input, isNew: true, id: 'amex_new' });
    expect(c.made[1].insert).toHaveBeenCalledWith(expect.objectContaining({ id: 'amex_new', sort_order: 150 }));
  });

  it('refuses to overwrite when adding, and reports a card that is gone', async () => {
    session([{ data: [], error: null }, { data: null, error: { code: '23505', message: 'dup' } }], 'admin');
    await expect(caller().cards.upsert({ ...input, isNew: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    session([{ data: [], error: null }], 'admin');
    await expect(caller().cards.upsert(input)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(redis.del).not.toHaveBeenCalled();
  });

  it.each([['member' as const, 'FORBIDDEN'], [null, 'UNAUTHORIZED']])('refuses %s', async (role, code) => {
    const c = session([], role);
    await expect(caller().cards.upsert(input)).rejects.toMatchObject({ code });
    expect(c.from).not.toHaveBeenCalled();
  });

  it.each([
    ['a non-https link', { issuer_url: 'http://example.com' }], ['a script link', { issuer_url: 'javascript:alert(1)' }],
    ['a negative fee', { annual_fee: -1 }], ['a bad id', { id: 'Bad Id' }], ['a blank name', { name: '  ' }],
    ['an untitled feature', { features: [{ title: '', description: 'x', short_label: '' }] }],
  ])('rejects %s', async (_label, bad) => {
    session([], 'admin');
    await expect(caller().cards.upsert({ ...input, ...bad })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
