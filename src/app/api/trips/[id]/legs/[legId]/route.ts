import { and, eq, sql } from "drizzle-orm";
import { routeLegs } from "@/db/schema";
import {
  assertExpectedVersion,
  bumpTripDataVersion,
  withLockedTripMutation,
} from "@/lib/api/helpers";
import { ApiError, handleRouteError, jsonOk } from "@/lib/http";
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
    const updatedLeg = await withLockedTripMutation(
      req,
      id,
      { role: "ACTIVE_OR_ADMIN", schema: updateLegSchema },
      async ({ tx, body, now }) => {
        const nextTravelMode =
          body.travelMode !== undefined
            ? assertValidTravelMode(body.travelMode)
            : undefined;

        const [existing] = await tx
          .select()
          .from(routeLegs)
          .where(and(eq(routeLegs.id, legId), eq(routeLegs.tripId, id)))
          .for("update");

        if (!existing) {
          throw new ApiError(404, "LEG_NOT_FOUND", "Route leg not found.");
        }

        assertExpectedVersion(
          existing.version,
          body.expectedVersion,
          "Route leg was updated by another member.",
          existing
        );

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

        await bumpTripDataVersion(tx, id, now);
        return updated;
      }
    );

    return jsonOk({ leg: updatedLeg }, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
