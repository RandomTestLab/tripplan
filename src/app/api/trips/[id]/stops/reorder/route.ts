import { eq, sql } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import { routeLegs } from "@/db/schema";
import { withLockedTripMutation } from "@/lib/api/helpers";
import { ApiError, handleRouteError, jsonOk } from "@/lib/http";
import { loadOrderedRoute, syncTripRouteState } from "@/lib/route/topology";
import { createPrefixedId } from "@/lib/trip-helpers";
import { reorderStopsSchema } from "@/lib/validation/route";

export const dynamic = "force-dynamic";

/**
 * POST /api/trips/[id]/stops/reorder — Reorders all trip stops atomically with routeVersion check.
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
      { role: "ACTIVE_OR_ADMIN", schema: reorderStopsSchema },
      async ({ tx, lockedTrip, body, now }) => {
        const { stops: currentStops, legs: currentLegs } =
          await loadOrderedRoute(tx, id);

        if (lockedTrip.routeVersion !== body.expectedRouteVersion) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Route was modified by another member.",
            {
              routeVersion: lockedTrip.routeVersion,
              stops: currentStops,
              legs: currentLegs,
            }
          );
        }

        const currentIdSet = new Set(currentStops.map((s) => s.id));
        const requestedIdSet = new Set(body.stopIds);
        if (
          body.stopIds.length !== currentStops.length ||
          requestedIdSet.size !== currentStops.length ||
          body.stopIds.some((stopId) => !currentIdSet.has(stopId))
        ) {
          throw new ApiError(
            400,
            "INVALID_STOP_SET",
            "stopIds must match the exact set of stops in this trip."
          );
        }

        const existingLegsByPair = new Map<
          string,
          { travelMode: string; notes: string }
        >();
        for (const leg of currentLegs) {
          existingLegsByPair.set(`${leg.fromStopId}::${leg.toStopId}`, {
            travelMode: leg.travelMode,
            notes: leg.notes,
          });
        }

        // Batch temporary and final rank updates in two SQL statements to avoid unique collisions and N round-trips.
        const tmpCases = sql.join(
          currentStops.map((s) => sql`WHEN ${s.id} THEN ${`tmp_${s.id}`}`),
          sql` `
        );
        await tx.execute(
          sql`UPDATE route_stops SET order_rank = CASE id ${tmpCases} END WHERE trip_id = ${id}`
        );

        const freshRanks = generateNKeysBetween(null, null, body.stopIds.length);
        const rankCases = sql.join(
          body.stopIds.map(
            (stopId, idx) => sql`WHEN ${stopId} THEN ${freshRanks[idx]}`
          ),
          sql` `
        );
        await tx.execute(
          sql`UPDATE route_stops SET order_rank = CASE id ${rankCases} END, version = version + 1, updated_at = ${now} WHERE trip_id = ${id}`
        );

        await tx.delete(routeLegs).where(eq(routeLegs.tripId, id));

        const newLegs = [];
        for (let i = 0; i < body.stopIds.length - 1; i++) {
          const fromStopId = body.stopIds[i];
          const toStopId = body.stopIds[i + 1];
          const preserved = existingLegsByPair.get(
            `${fromStopId}::${toStopId}`
          );
          newLegs.push({
            id: createPrefixedId("leg"),
            tripId: id,
            fromStopId,
            toStopId,
            travelMode: preserved?.travelMode ?? "car",
            notes: preserved?.notes ?? "",
            version: 1,
            createdAt: now,
            updatedAt: now,
          });
        }

        if (newLegs.length > 0) {
          await tx.insert(routeLegs).values(newLegs);
        }

        const { stops: updatedStops, legs: updatedLegs } =
          await loadOrderedRoute(tx, id);
        const updatedTrip = await syncTripRouteState(
          tx,
          id,
          updatedStops,
          now,
          true
        );

        return {
          stops: updatedStops,
          legs: updatedLegs,
          routeVersion: updatedTrip.routeVersion,
        };
      }
    );

    return jsonOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
