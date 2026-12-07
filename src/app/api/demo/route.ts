import { eq } from "drizzle-orm";
import { withDbRetry } from "@/db";
import { trips } from "@/db/schema";
import { DEMO_TRIP_ID } from "@/lib/demo-seed";
import { ApiError, handleRouteError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/demo — Returns metadata for the seeded GOA2026 demo trip.
 */
export async function GET() {
  try {
    const trip = await withDbRetry(async (db) => {
      const [found] = await db
        .select({
          tripId: trips.id,
          joinCode: trips.joinCode,
          name: trips.name,
        })
        .from(trips)
        .where(eq(trips.id, DEMO_TRIP_ID))
        .limit(1);
      return found ?? null;
    });

    if (!trip) {
      throw new ApiError(
        404,
        "DEMO_NOT_SEEDED",
        "Demo trip GOA2026 is not seeded yet."
      );
    }

    return jsonOk(trip, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
