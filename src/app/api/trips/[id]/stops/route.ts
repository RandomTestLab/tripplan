import { and, eq } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import { routeLegs, routeStops } from "@/db/schema";
import { withLockedTripMutation } from "@/lib/api/helpers";
import { handleRouteError, jsonOk } from "@/lib/http";
import {
  deriveStopTimes,
  detectStopOverlapWarnings,
  loadOrderedRoute,
  resolveInsertionNeighbors,
  syncTripRouteState,
} from "@/lib/route/topology";
import { createPrefixedId } from "@/lib/trip-helpers";
import {
  assertValidTravelMode,
  createStopSchema,
} from "@/lib/validation/route";

export const dynamic = "force-dynamic";

/**
 * POST /api/trips/[id]/stops — Inserts a stop anywhere in the route inside a row-locked transaction.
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
      { role: "ACTIVE_OR_ADMIN", schema: createStopSchema },
      async ({ tx, body, now }) => {
        const incomingOverride =
          body.incomingMode !== undefined
            ? assertValidTravelMode(body.incomingMode)
            : undefined;
        const outgoingOverride =
          body.outgoingMode !== undefined
            ? assertValidTravelMode(body.outgoingMode)
            : undefined;

        const times = deriveStopTimes({
          plannedArrival: body.plannedArrival
            ? new Date(body.plannedArrival)
            : null,
          plannedDeparture: body.plannedDeparture
            ? new Date(body.plannedDeparture)
            : null,
          durationMinutes: body.durationMinutes ?? null,
        });

        const { stops: currentStops, legs: currentLegs } =
          await loadOrderedRoute(tx, id);

        const { prevStop, nextStop } = resolveInsertionNeighbors(
          currentStops,
          body.afterStopId,
          body.beforeStopId
        );

        const newRank = generateKeyBetween(
          prevStop?.orderRank ?? null,
          nextStop?.orderRank ?? null
        );

        const [insertedStop] = await tx
          .insert(routeStops)
          .values({
            id: createPrefixedId("stop"),
            tripId: id,
            name: body.name,
            orderRank: newRank,
            plannedArrival: times.plannedArrival,
            plannedDeparture: times.plannedDeparture,
            durationMinutes: times.durationMinutes,
            notes: body.notes,
            lat: body.lat ?? null,
            lng: body.lng ?? null,
            version: 1,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        if (prevStop && nextStop) {
          const splitLeg = currentLegs.find(
            (l) =>
              l.fromStopId === prevStop.id && l.toStopId === nextStop.id
          );
          const inheritedMode = splitLeg?.travelMode ?? "car";

          if (splitLeg) {
            await tx
              .delete(routeLegs)
              .where(
                and(eq(routeLegs.id, splitLeg.id), eq(routeLegs.tripId, id))
              );
          }

          await tx.insert(routeLegs).values([
            {
              id: createPrefixedId("leg"),
              tripId: id,
              fromStopId: prevStop.id,
              toStopId: insertedStop.id,
              travelMode: incomingOverride ?? inheritedMode,
              notes: "",
              version: 1,
              createdAt: now,
              updatedAt: now,
            },
            {
              id: createPrefixedId("leg"),
              tripId: id,
              fromStopId: insertedStop.id,
              toStopId: nextStop.id,
              travelMode: outgoingOverride ?? inheritedMode,
              notes: "",
              version: 1,
              createdAt: now,
              updatedAt: now,
            },
          ]);
        } else if (!prevStop && nextStop) {
          await tx.insert(routeLegs).values({
            id: createPrefixedId("leg"),
            tripId: id,
            fromStopId: insertedStop.id,
            toStopId: nextStop.id,
            travelMode: outgoingOverride ?? "car",
            notes: "",
            version: 1,
            createdAt: now,
            updatedAt: now,
          });
        } else if (prevStop && !nextStop) {
          await tx.insert(routeLegs).values({
            id: createPrefixedId("leg"),
            tripId: id,
            fromStopId: prevStop.id,
            toStopId: insertedStop.id,
            travelMode: incomingOverride ?? "car",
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
        const warnings = detectStopOverlapWarnings(updatedStops);

        return {
          stop: insertedStop,
          stops: updatedStops,
          legs: updatedLegs,
          routeVersion: updatedTrip.routeVersion,
          warnings,
        };
      }
    );

    return jsonOk(result, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
