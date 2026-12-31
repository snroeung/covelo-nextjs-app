import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { flaggedProcedure, router } from "@/server/trpc";

// Flight price search has no provider: Duffel was removed and `api:flights` is off in every
// environment. The procedures keep their inputs so the /flights and /search pages still compile
// and a future price source can be plugged in here without touching the callers.

function noPriceSource(): never {
  throw new TRPCError({
    code: "NOT_FOUND",
    message: "Flight price search is not available.",
  });
}

export const flightsRouter = router({
  searchOffers: flaggedProcedure("api:flights")
    .input(
      z.object({
        origin: z.string().length(3, "Must be a 3-letter IATA airport code"),
        destination: z.string().length(3, "Must be a 3-letter IATA airport code"),
        departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD"),
        // Round-trip: include returnDate. Omit for one-way.
        returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD").optional(),
        passengers: z.number().int().min(1).max(9),
        cabinClass: z
          .enum(["economy", "premium_economy", "business", "first"])
          .optional()
          .default("economy"),
      })
    )
    .mutation(async (): Promise<unknown> => noPriceSource()),

  board: flaggedProcedure("api:flights")
    .input(
      z.object({
        origin: z.string().length(3),
        destinations: z.array(z.string().length(3)).min(1).max(12),
        departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
    )
    .query(async (): Promise<unknown[]> => noPriceSource()),
});
