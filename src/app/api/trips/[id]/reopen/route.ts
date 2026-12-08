import { and, eq, sql } from "drizzle-orm";
import { trips } from "@/db/schema";
import {
  assertExpectedVersion,
  withLockedTripMutation,
} from "@/lib/api/helpers";
import { ApiError, handleRouteError, jsonOk } from "@/lib/http";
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
    const updatedTrip = await withLockedTripMutation(
      req,
      id,
      { role: "ADMIN", allowClosed: true, schema: expectedVersionSchema },
      async ({ tx, lockedTrip, body, now }) => {
        assertExpectedVersion(
          lockedTrip.version,
          body.expectedVersion,
          "Trip was updated by another member.",
          lockedTrip
        );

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
      }
    );

    return jsonOk({ trip: updatedTrip }, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
