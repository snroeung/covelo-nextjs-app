import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router, flaggedProcedure, adminProcedure } from "@/server/trpc";
import { isEnabled } from "@/lib/feature-flags";
import { CACHE, cacheKeys } from "@/lib/cache-config";
import { redis } from "@/lib/redis";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { AdminCatalogCard, CatalogCard } from "@/lib/types/cards";

// Everything the public may read — updated_by (an admin's user id) is deliberately absent,
// and migration 040 doesn't grant it to the public roles either.
const PUBLIC_COLUMNS =
  "id, issuer, name, annual_fee, points_currency, earn_rates, issuer_url, image_key, features, sort_order, visible, updated_at";

async function cacheGet<T>(key: string): Promise<T | null> {
  if (!isEnabled("integration:redis:cards")) return null;
  return redis.get<T>(key).catch(() => null);
}

async function cacheSet(key: string, value: unknown, ttl: number): Promise<void> {
  if (!isEnabled("integration:redis:cards")) return;
  await redis.set(key, value, { ex: ttl }).catch(() => {});
}

async function cacheClear(): Promise<void> {
  if (!isEnabled("integration:redis:cards")) return;
  await redis.del(cacheKeys.cardCatalog()).catch((err) => {
    console.error("[cards] cache clear failed; /cards may be stale until the TTL ends", err);
  });
}

const feature = z.object({
  title: z.string().trim().min(1).max(60),
  description: z.string().trim().max(240),
  short_label: z.string().trim().max(32),
});

const cardInput = z.object({
  /** true = add a card; an id that is already taken is refused instead of overwritten */
  isNew: z.boolean(),
  id: z.string().regex(/^[a-z0-9_]{2,60}$/),
  issuer: z.enum(["chase", "amex", "c1", "bilt", "citi"]),
  name: z.string().trim().min(1).max(60),
  annual_fee: z.number().int().min(0).max(100_000).nullable(),
  points_currency: z.string().trim().max(60),
  earn_rates: z.string().trim().max(400),
  issuer_url: z.string().trim().max(500).url().startsWith("https://").nullable(),
  image_key: z.string().regex(/^[a-z0-9_]{2,60}$/).nullable(),
  features: z.array(feature).max(12),
  visible: z.boolean(),
});

export const cardsRouter = router({
  /** Cards shown on /cards, in display order. */
  list: flaggedProcedure("api:cards").query(async (): Promise<CatalogCard[]> => {
    const key = cacheKeys.cardCatalog();
    const cached = await cacheGet<CatalogCard[]>(key);
    if (cached) return cached;

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("card_catalog")
      .select(PUBLIC_COLUMNS)
      // RLS hides the rest from the public, but an admin's own session can read hidden rows,
      // and this answer is cached for everyone
      .eq("visible", true)
      .order("sort_order")
      .order("name");
    if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: error.message });

    const cards = (data ?? []) as unknown as CatalogCard[];
    await cacheSet(key, cards, CACHE.cardCatalog.ttl);
    return cards;
  }),

  /** Every card, hidden ones included, with who last saved it. */
  adminList: adminProcedure("api:cards").query(async (): Promise<AdminCatalogCard[]> => {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("card_catalog")
      .select(`${PUBLIC_COLUMNS}, updated_by`)
      .order("sort_order")
      .order("name");
    if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: error.message });

    const rows = (data ?? []) as unknown as Array<CatalogCard & { updated_by: string | null }>;
    const editors = [...new Set(rows.flatMap((r) => (r.updated_by ? [r.updated_by] : [])))];
    const names = new Map<string, string>();
    if (editors.length > 0) {
      const { data: profiles } = await admin.from("profiles").select("id, display_name").in("id", editors);
      for (const p of profiles ?? []) if (p.display_name) names.set(p.id, p.display_name);
    }
    return rows.map(({ updated_by, ...card }) => ({
      ...card,
      updated_by_name: updated_by ? names.get(updated_by) ?? "Admin" : null,
    }));
  }),

  /** Add a card or save an edited one. Runs on the admin's own session, so RLS checks the role again. */
  upsert: adminProcedure("api:cards").input(cardInput).mutation(async ({ input, ctx }): Promise<{ id: string }> => {
    const { isNew, id, ...fields } = input;
    const row = { ...fields, updated_by: ctx.user.id };

    if (isNew) {
      const { data: last, error: lastError } = await ctx.supabase
        .from("card_catalog").select("sort_order").order("sort_order", { ascending: false }).limit(1);
      if (lastError) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: lastError.message });
      const sort_order = ((last?.[0]?.sort_order as number | undefined) ?? 0) + 10;
      const { error } = await ctx.supabase.from("card_catalog").insert({ id, ...row, sort_order });
      if (error?.code === "23505") throw new TRPCError({ code: "CONFLICT", message: "That card is already in the list." });
      if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: error.message });
    } else {
      const { data, error } = await ctx.supabase.from("card_catalog").update(row).eq("id", id).select("id");
      if (error) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: error.message });
      if (!data || data.length === 0) throw new TRPCError({ code: "NOT_FOUND", message: "That card no longer exists." });
    }

    await cacheClear();
    return { id };
  }),
});
