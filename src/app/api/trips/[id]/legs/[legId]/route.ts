import { and, eq, sql } from "drizzle-orm";
import { withDbRetry } from "@/db";
import { routeLegs, trips } from "@/db/schema";
import {
  requireActiveOrAdmin,
  requireTripOpen,
  resolveTripAuth,
} from "@/lib/auth";
import { ApiError, handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";
import {
  assertValidTravelMode,
  updateLegSchema,
} from "@/lib/validation/route";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/trips/[id]/legs/[legId] — Updates leg travelMode or notes with optimistic version check.
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; legId: string }> }
) {
  try {
    const { id, legId } = await context.params;
    const { currentMember } = await resolveTripAuth(req, id);
    requireActiveOrAdmin(currentMember);

    const body = await parseJsonBody(req, updateLegSchema);
    const nextTravelMode =
      body.travelMode !== undefined
        ? assertValidTravelMode(body.travelMode)
        : undefined;

    const now = new Date();

    const updatedLeg = await withDbRetry((db) =>
      db.transaction(async (tx) => {
        const [lockedTrip] = await tx
          .select()
          .from(trips)
          .where(eq(trips.id, id))
          .for("update");

        if (!lockedTrip) {
          throw new ApiError(404, "TRIP_NOT_FOUND", "Trip not found.");
        }
        requireTripOpen(lockedTrip);

        const [existing] = await tx
          .select()
          .from(routeLegs)
          .where(and(eq(routeLegs.id, legId), eq(routeLegs.tripId, id)))
          .for("update");

        if (!existing) {
          throw new ApiError(404, "LEG_NOT_FOUND", "Route leg not found.");
        }

        if (existing.version !== body.expectedVersion) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Route leg was updated by another member.",
            { currentRecord: existing }
          );
        }

        const [updated] = await tx
          .update(routeLegs)
          .set({
            travelMode: nextTravelMode ?? existing.travelMode,
            notes: body.notes ?? existing.notes,
            version: sql`${routeLegs.version} + 1`,
            updatedAt: now,
          })
          .where(
            and(
              eq(routeLegs.id, legId),
              eq(routeLegs.tripId, id),
              eq(routeLegs.version, body.expectedVersion)
            )
          )
          .returning();

        if (!updated) {
          const [fresh] = await tx
            .select()
            .from(routeLegs)
            .where(and(eq(routeLegs.id, legId), eq(routeLegs.tripId, id)))
            .limit(1);
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Route leg was updated by another member.",
            { currentRecord: fresh }
          );
        }

        await tx
          .update(trips)
          .set({
            dataVersion: sql`${trips.dataVersion} + 1`,
            updatedAt: now,
          })
          .where(eq(trips.id, id));

        return updated;
      })
    );

    return jsonOk({ leg: updatedLeg }, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
