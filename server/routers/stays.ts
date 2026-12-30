import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { flaggedProcedure, router } from "@/server/trpc";

// Hotel price search has no provider: Duffel and HotelBeds were removed and `api:stays` is off in
// every environment. The procedures keep their inputs so the /hotels and /search pages still compile
// and a future price source can be plugged in here without touching the callers.

const guestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("adult") }),
  z.object({ type: z.literal("child"), age: z.number().int().min(0).max(17) }),
]);

/** The room-level shape HotelDetailModal renders, kept as the contract for a future source. */
export interface StayRoomRate {
  id: string;
  total_amount: string;
  total_currency: string;
  board_type: string;
  payment_type: string;
  quantity_available: number | null;
  cancellation_timeline: Array<{ refund_amount: string; before: string; currency: string }>;
}

export interface StayRoom {
  name: string;
  beds: Array<{ type: string; count: number }>;
  photos: Array<{ url: string }>;
  rates: StayRoomRate[];
}

export interface AccommodationDetails {
  description: string | null;
  check_in_information: { check_in_after_time: string; check_out_before_time: string } | null;
  rooms: StayRoom[];
}

function noPriceSource(): never {
  throw new TRPCError({
    code: "NOT_FOUND",
    message: "Hotel price search is not available.",
  });
}

export const staysRouter = router({
  accommodationDetails: flaggedProcedure("api:stays")
    .input(z.object({ accommodationId: z.string(), searchResultId: z.string() }))
    .query(async (): Promise<AccommodationDetails> => noPriceSource()),

  search: flaggedProcedure("api:stays")
    .input(
      z.object({
        latitude: z.number(),
        longitude: z.number(),
        radius: z.number().positive().default(5),
        checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD"),
        checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD"),
        rooms: z.number().int().min(1).default(1),
        guests: z.array(guestSchema).min(1),
        freeCancellationOnly: z.boolean().optional().default(false),
      })
    )
    .mutation(async (): Promise<unknown[]> => noPriceSource()),
});
