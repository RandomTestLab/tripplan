import { and, eq, sql } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import { withDbRetry } from "@/db";
import { routeLegs, routeStops, trips } from "@/db/schema";
import {
  requireActiveOrAdmin,
  requireTripOpen,
  resolveTripAuth,
} from "@/lib/auth";
import { ApiError, handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";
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
    const { currentMember } = await resolveTripAuth(req, id);
    requireActiveOrAdmin(currentMember);

    const body = await parseJsonBody(req, reorderStopsSchema);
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
        requireTripOpen(lockedTrip);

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

        // Clear existing order_rank uniqueness conflicts before assigning fresh sequential ranks.
        for (const stop of currentStops) {
          await tx
            .update(routeStops)
            .set({ orderRank: `tmp_${stop.id}` })
            .where(and(eq(routeStops.id, stop.id), eq(routeStops.tripId, id)));
        }

        const freshRanks = generateNKeysBetween(null, null, body.stopIds.length);
        for (let i = 0; i < body.stopIds.length; i++) {
          await tx
            .update(routeStops)
            .set({
              orderRank: freshRanks[i],
              version: sql`${routeStops.version} + 1`,
              updatedAt: now,
            })
            .where(
              and(
                eq(routeStops.id, body.stopIds[i]),
                eq(routeStops.tripId, id)
              )
            );
        }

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
      })
    );

    return jsonOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
