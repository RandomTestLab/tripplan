import { and, eq, sql } from "drizzle-orm";
import { routeLegs, routeStops } from "@/db/schema";
import {
  assertExpectedVersion,
  withLockedTripMutation,
} from "@/lib/api/helpers";
import { ApiError, handleRouteError, jsonOk } from "@/lib/http";
import {
  deriveStopTimes,
  detectStopOverlapWarnings,
  loadOrderedRoute,
  syncTripRouteState,
} from "@/lib/route/topology";
import { createPrefixedId } from "@/lib/trip-helpers";
import { updateStopSchema } from "@/lib/validation/route";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/trips/[id]/stops/[stopId] — Updates stop fields with optimistic version check.
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; stopId: string }> }
) {
  try {
    const { id, stopId } = await context.params;
    const result = await withLockedTripMutation(
      req,
      id,
      { role: "ACTIVE_OR_ADMIN", schema: updateStopSchema },
      async ({ tx, body, now }) => {
        const [existing] = await tx
          .select()
          .from(routeStops)
          .where(and(eq(routeStops.id, stopId), eq(routeStops.tripId, id)))
          .for("update");

        if (!existing) {
          throw new ApiError(404, "STOP_NOT_FOUND", "Stop not found.");
        }

        assertExpectedVersion(
          existing.version,
          body.expectedVersion,
          "Stop was updated by another member.",
          existing
        );

        const nextArrival =
          body.plannedArrival !== undefined
            ? body.plannedArrival === null
              ? null
              : new Date(body.plannedArrival)
            : existing.plannedArrival;

        const nextDeparture =
          body.plannedDeparture !== undefined
            ? body.plannedDeparture === null
              ? null
              : new Date(body.plannedDeparture)
            : existing.plannedDeparture;

        const nextDuration =
          body.durationMinutes !== undefined
            ? body.durationMinutes
            : existing.durationMinutes;

        const derived = deriveStopTimes({
          plannedArrival: nextArrival,
          plannedDeparture: nextDeparture,
          durationMinutes: nextDuration,
        });

        const [updatedStop] = await tx
          .update(routeStops)
          .set({
            name: body.name ?? existing.name,
            plannedArrival: derived.plannedArrival,
            plannedDeparture: derived.plannedDeparture,
            durationMinutes: derived.durationMinutes,
            notes: body.notes ?? existing.notes,
            lat: body.lat !== undefined ? body.lat : existing.lat,
            lng: body.lng !== undefined ? body.lng : existing.lng,
            version: sql`${routeStops.version} + 1`,
            updatedAt: now,
          })
          .where(
            and(
              eq(routeStops.id, stopId),
              eq(routeStops.tripId, id),
              eq(routeStops.version, body.expectedVersion)
            )
          )
          .returning();

        if (!updatedStop) {
          const [fresh] = await tx
            .select()
            .from(routeStops)
            .where(and(eq(routeStops.id, stopId), eq(routeStops.tripId, id)))
            .limit(1);
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Stop was updated by another member.",
            { currentRecord: fresh }
          );
        }

        const { stops: orderedStops } = await loadOrderedRoute(tx, id);
        await syncTripRouteState(tx, id, orderedStops, now, false);
        const warnings = detectStopOverlapWarnings(orderedStops);

        return { stop: updatedStop, warnings };
      }
    );

    return jsonOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}

/**
 * DELETE /api/trips/[id]/stops/[stopId] — Removes a stop (>= 2 stops invariant) and merges adjacent legs.
 */
export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; stopId: string }> }
) {
  try {
    const { id, stopId } = await context.params;

    const url = new URL(req.url);
    const expectedRouteRaw = url.searchParams.get("expectedRouteVersion");
    let expectedRouteVersion: number | null = null;
    if (expectedRouteRaw !== null && expectedRouteRaw.trim() !== "") {
      const parsed = Number(expectedRouteRaw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "expectedRouteVersion must be a positive integer."
        );
      }
      expectedRouteVersion = parsed;
    }

    const result = await withLockedTripMutation(
      req,
      id,
      { role: "ACTIVE_OR_ADMIN" },
      async ({ tx, lockedTrip, now }) => {
        const { stops: currentStops, legs: currentLegs } =
          await loadOrderedRoute(tx, id);

        if (
          expectedRouteVersion !== null &&
          lockedTrip.routeVersion !== expectedRouteVersion
        ) {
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

        const idx = currentStops.findIndex((s) => s.id === stopId);
        if (idx === -1) {
          throw new ApiError(404, "STOP_NOT_FOUND", "Stop not found.");
        }

        if (currentStops.length <= 2) {
          throw new ApiError(
            400,
            "MIN_STOPS_REQUIRED",
            "A trip route must have at least 2 stops."
          );
        }

        const prevStop = idx > 0 ? currentStops[idx - 1] : null;
        const nextStop =
          idx < currentStops.length - 1 ? currentStops[idx + 1] : null;

        let preservedIncomingMode = "car";
        if (prevStop && nextStop) {
          const incomingLeg = currentLegs.find(
            (l) => l.fromStopId === prevStop.id && l.toStopId === stopId
          );
          if (incomingLeg) {
            preservedIncomingMode = incomingLeg.travelMode;
          }
        }

        await tx
          .delete(routeStops)
          .where(and(eq(routeStops.id, stopId), eq(routeStops.tripId, id)));

        if (prevStop && nextStop) {
          await tx.insert(routeLegs).values({
            id: createPrefixedId("leg"),
            tripId: id,
            fromStopId: prevStop.id,
            toStopId: nextStop.id,
            travelMode: preservedIncomingMode,
            notes: "",
            version: 1,
            createdAt: now,
            updatedAt: now,
          });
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
