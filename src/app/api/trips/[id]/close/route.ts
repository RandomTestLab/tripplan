import { and, eq, sql } from "drizzle-orm";
import { trips } from "@/db/schema";
import {
  assertExpectedVersion,
  withLockedTripMutation,
} from "@/lib/api/helpers";
import { ApiError, handleRouteError, jsonOk } from "@/lib/http";
import { computeSummaryForTrip } from "@/lib/trip-summary";
import { expectedVersionSchema } from "@/lib/validation/trip";

export const dynamic = "force-dynamic";

/**
 * POST /api/trips/[id]/close — Closes an open trip (Admin only) and returns the final TripSummary.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await withLockedTripMutation(
      req,
      id,
      { role: "ADMIN", allowClosed: true, schema: expectedVersionSchema },
      async ({ tx, lockedTrip, body, now }) => {
        if (lockedTrip.status === "CLOSED") {
          throw new ApiError(409, "TRIP_CLOSED", "Trip is already closed.");
        }

        assertExpectedVersion(
          lockedTrip.version,
          body.expectedVersion,
          "Trip was updated by another member.",
          lockedTrip
        );

        const [updatedTrip] = await tx
          .update(trips)
          .set({
            status: "CLOSED",
            closedAt: now,
            version: sql`${trips.version} + 1`,
            dataVersion: sql`${trips.dataVersion} + 1`,
            updatedAt: now,
          })
          .where(
            and(
              eq(trips.id, id),
              eq(trips.version, body.expectedVersion)
            )
          )
          .returning();

        if (!updatedTrip) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Trip was updated by another member.",
            { currentRecord: lockedTrip }
          );
        }

        const summary = await computeSummaryForTrip(tx, updatedTrip);
        return { trip: updatedTrip, summary };
      }
    );

    return jsonOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
