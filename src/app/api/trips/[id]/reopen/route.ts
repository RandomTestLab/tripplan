import { and, eq, sql } from "drizzle-orm";
import { withDbRetry } from "@/db";
import { trips } from "@/db/schema";
import { requireAdmin, resolveTripAuth } from "@/lib/auth";
import { ApiError, handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";
import { expectedVersionSchema } from "@/lib/validation/trip";

export const dynamic = "force-dynamic";

/**
 * POST /api/trips/[id]/reopen — Reopens a closed trip (Admin only).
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

    const updatedTrip = await withDbRetry((db) =>
      db.transaction(async (tx) => {
        const [lockedTrip] = await tx
          .select()
          .from(trips)
          .where(eq(trips.id, id))
          .for("update");

        if (!lockedTrip) {
          throw new ApiError(404, "TRIP_NOT_FOUND", "Trip not found.");
        }

        if (lockedTrip.version !== body.expectedVersion) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Trip was updated by another member.",
            { currentRecord: lockedTrip }
          );
        }

        const [updated] = await tx
          .update(trips)
          .set({
            status: "OPEN",
            closedAt: null,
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

        if (!updated) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Trip was updated by another member.",
            { currentRecord: lockedTrip }
          );
        }

        return updated;
      })
    );

    return jsonOk({ trip: updatedTrip }, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
