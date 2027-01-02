import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { router, flaggedProcedure } from "@/server/trpc";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { redis } from "@/lib/redis";
import { isEnabled } from "@/lib/feature-flags";
import { CACHE, cacheKeys } from "@/lib/cache-config";
import { waitlistSchema } from "@/lib/creators/waitlist";

/** Joins one network address may send per hour: room for a shared office, not for a script. */
const JOINS_PER_HOUR = 10;

/**
 * Counts this caller's attempts in Redis. The address is hashed and expires with the
 * counter, so none is stored with a signup. Fails open: a Redis outage must not lose one.
 */
async function overLimit(ip: string | undefined): Promise<boolean> {
  if (!ip || !isEnabled("integration:redis:creators")) return false;
  const key = cacheKeys.creatorWaitlistJoins(createHash("sha256").update(ip).digest("hex"));
  try {
    const joins = await redis.incr(key);
    // NX keeps the first attempt's expiry, so the window can't be pushed along. Sent every
    // time, so a key that somehow has none gets one instead of blocking the address for good.
    await redis.expire(key, CACHE.creatorWaitlistJoins.ttl, "NX").catch(() => {});
    return joins > JOINS_PER_HOUR;
  } catch {
    return false;
  }
}

export const creatorsRouter = router({
  /**
   * Public: no account needed. An address already on the list answers exactly like a new
   * one and its row is left alone, so nobody can look up or overwrite someone else's signup.
   */
  joinWaitlist: flaggedProcedure("api:creators")
    .input(waitlistSchema)
    .mutation(async ({ input, ctx }): Promise<{ ok: true }> => {
      if (await overLimit(ctx.ip)) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many tries. Try again in an hour." });
      }
      const { error } = await getSupabaseAdmin()
        .from("creator_waitlist")
        .upsert({
          name: input.name,
          email: input.email,
          platforms: input.platforms,
          links: input.links,
          audience_size: input.audienceSize,
        }, { onConflict: "email", ignoreDuplicates: true });
      if (error) {
        // The code only: Postgres details can quote the row, which is personal data
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `Waitlist signup failed (${error.code || "no code: database unreachable?"})` });
      }
      return { ok: true };
    }),
});
