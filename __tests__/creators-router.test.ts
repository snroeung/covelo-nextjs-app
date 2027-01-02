import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: vi.fn() }));
vi.mock('@/lib/redis', () => ({ redis: { get: vi.fn(), set: vi.fn(), del: vi.fn(), incr: vi.fn(), expire: vi.fn() } }));
const off = new Set<string>();
vi.mock('@/lib/feature-flags', () => ({ isEnabled: (f: string) => !off.has(f) }));

import { redis } from '@/lib/redis';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { appRouter } from '@/server/routers/_app';

const upsert = vi.fn();
const from = vi.fn(() => ({ upsert }));
const input = {
  name: 'Ana', email: 'Ana@Example.com', platforms: ['instagram' as const, 'blog' as const],
  links: ['https://instagram.com/ana'], audienceSize: null,
};
const join = (over = {}, ip: string | undefined = '203.0.113.7') => appRouter.createCaller({ ip }).creators.joinWaitlist({ ...input, ...over });

beforeEach(() => {
  vi.clearAllMocks();
  off.clear();
  upsert.mockResolvedValue({ error: null });
  vi.mocked(getSupabaseAdmin).mockReturnValue({ from } as never);
  vi.mocked(redis.incr).mockResolvedValue(1);
  vi.mocked(redis.expire).mockResolvedValue(1);
});

describe('creators.joinWaitlist', () => {
  it('saves a signup with no account, without replacing an existing one', async () => {
    await expect(join()).resolves.toEqual({ ok: true });
    expect(from).toHaveBeenCalledWith('creator_waitlist');
    expect(upsert).toHaveBeenCalledWith(
      { name: 'Ana', email: 'ana@example.com', platforms: ['instagram', 'blog'], links: ['https://instagram.com/ana'], audience_size: null },
      { onConflict: 'email', ignoreDuplicates: true },
    );
  });

  it('rejects a bad form before touching the database', async () => {
    await expect(join({ email: 'nope' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(join({ links: ['javascript:alert(1)'] })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(from).not.toHaveBeenCalled();
  });

  it('allows ten tries an hour from one address, then stops', async () => {
    vi.mocked(redis.incr).mockResolvedValue(10);
    await expect(join()).resolves.toEqual({ ok: true });
    vi.mocked(redis.incr).mockResolvedValue(11);
    await expect(join()).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('never puts the address itself in Redis, and never extends the window', async () => {
    await join();
    const key = expect.stringMatching(/^creators:waitlist-joins:[0-9a-f]{64}$/);
    expect(redis.incr).toHaveBeenCalledWith(key);
    expect(redis.expire).toHaveBeenCalledWith(key, 3600, 'NX');
  });

  it('still stops an address over the limit when setting the expiry fails', async () => {
    vi.mocked(redis.incr).mockResolvedValue(11);
    vi.mocked(redis.expire).mockRejectedValue(new Error('down'));
    await expect(join()).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
  });

  it('still saves when Redis is down or switched off', async () => {
    vi.mocked(redis.incr).mockRejectedValue(new Error('down'));
    await expect(join()).resolves.toEqual({ ok: true });
    off.add('integration:redis:creators');
    vi.mocked(redis.incr).mockClear();
    await expect(join()).resolves.toEqual({ ok: true });
    expect(redis.incr).not.toHaveBeenCalled();
  });

  it('keeps personal data out of a database error', async () => {
    upsert.mockResolvedValue({ error: { code: '23514', message: 'row', details: 'Failing row contains (ana@example.com)' } });
    const err = await join().catch((e) => e);
    expect(err).toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    expect(err.message).not.toContain('ana@');
  });

  it('NOT_FOUND when the flag is off', async () => {
    off.add('api:creators');
    await expect(join()).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
