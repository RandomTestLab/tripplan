import { and, eq, sql } from "drizzle-orm";
import { withDbRetry } from "@/db";
import { trips } from "@/db/schema";
import { requireAdmin, resolveTripAuth } from "@/lib/auth";
import { ApiError, handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";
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
    const { currentMember } = await resolveTripAuth(req, id);
    requireAdmin(currentMember);

    const body = await parseJsonBody(req, expectedVersionSchema);
    const now = new Date();

    const result = await withDbRetry((db) =>
      db.transaction(async (tx) => {
        const [lockedTrip] = await tx
          .select()
          .from(trips)
          .where(eq(trips.id, id))
          .for("update");

        if (!lockedTrip) {
          throw new ApiError(404, "TRIP_NOT_FOUND", "Trip not found.");
        }

        if (lockedTrip.status === "CLOSED") {
          throw new ApiError(409, "TRIP_CLOSED", "Trip is already closed.");
        }

        if (lockedTrip.version !== body.expectedVersion) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Trip was updated by another member.",
            { currentRecord: lockedTrip }
          );
        }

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
      })
    );

    return jsonOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
