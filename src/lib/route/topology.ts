import { eq, sql } from "drizzle-orm";
import type { Database } from "@/db";
import {
  routeLegs,
  routeStops,
  trips,
  type RouteLegRow,
  type RouteStopRow,
  type TripRow,
} from "@/db/schema";
import { ApiError } from "@/lib/http";

type RouteExecutor = Pick<Database, "select" | "update">;

/**
 * Sorts route legs in exact route-sequence order matching the ordered stops list.
 */
export function orderLegsByStops<
  TStop extends Pick<RouteStopRow, "id">,
  TLeg extends Pick<RouteLegRow, "fromStopId" | "toStopId">,
>(stops: TStop[], legs: TLeg[]): TLeg[] {
  const stopIndex = new Map(stops.map((stop, idx) => [stop.id, idx]));
  return [...legs].sort((a, b) => {
    const fromA = stopIndex.get(a.fromStopId) ?? Number.MAX_SAFE_INTEGER;
    const fromB = stopIndex.get(b.fromStopId) ?? Number.MAX_SAFE_INTEGER;
    if (fromA !== fromB) return fromA - fromB;
    const toA = stopIndex.get(a.toStopId) ?? Number.MAX_SAFE_INTEGER;
    const toB = stopIndex.get(b.toStopId) ?? Number.MAX_SAFE_INTEGER;
    return toA - toB;
  });
}

/**
 * Loads route stops strictly sorted by byte-order collation matching JS fractional-indexing keys,
 * and returns legs sorted along that stop chain.
 */
export async function loadOrderedRoute(
  executor: RouteExecutor,
  tripId: string
): Promise<{ stops: RouteStopRow[]; legs: RouteLegRow[] }> {
  const [stops, legs] = await Promise.all([
    executor
      .select()
      .from(routeStops)
      .where(eq(routeStops.tripId, tripId))
      .orderBy(sql`${routeStops.orderRank} COLLATE "C" ASC`),
    executor.select().from(routeLegs).where(eq(routeLegs.tripId, tripId)),
  ]);
  return { stops, legs: orderLegsByStops(stops, legs) };
}

/**
 * Syncs trip origin/destination to first/last stop names and increments data_version (and route_version).
 */
export async function syncTripRouteState(
  executor: RouteExecutor,
  tripId: string,
  orderedStops: RouteStopRow[],
  now: Date,
  bumpRouteVersion: boolean
): Promise<TripRow> {
  const origin = orderedStops[0]?.name;
  const destination = orderedStops[orderedStops.length - 1]?.name;

  const [updated] = await executor
    .update(trips)
    .set({
      ...(origin !== undefined ? { origin } : {}),
      ...(destination !== undefined ? { destination } : {}),
      ...(bumpRouteVersion
        ? { routeVersion: sql`${trips.routeVersion} + 1` }
        : {}),
      dataVersion: sql`${trips.dataVersion} + 1`,
      updatedAt: now,
    })
    .where(eq(trips.id, tripId))
    .returning();

  return updated;
}

export interface StopTimeWarning {
  code: "OVERLAPPING_STOP_TIMES";
  stopId: string;
}

export interface DerivedStopTimes {
  plannedArrival: Date | null;
  plannedDeparture: Date | null;
  durationMinutes: number | null;
}

/**
 * Derives and validates stop arrival, departure, and stay duration per Spec §8.3.
 */
export function deriveStopTimes(input: {
  plannedArrival: Date | null;
  plannedDeparture: Date | null;
  durationMinutes: number | null;
}): DerivedStopTimes {
  const { plannedArrival, plannedDeparture, durationMinutes } = input;

  if (durationMinutes !== null && durationMinutes < 0) {
    throw new ApiError(
      400,
      "INVALID_STOP_TIMES",
      "Duration of stay cannot be negative."
    );
  }

  if (plannedArrival !== null && plannedDeparture !== null) {
    if (plannedDeparture.getTime() < plannedArrival.getTime()) {
      throw new ApiError(
        400,
        "INVALID_STOP_TIMES",
        "Planned departure must be on or after planned arrival."
      );
    }
    const computedDuration = Math.round(
      (plannedDeparture.getTime() - plannedArrival.getTime()) / 60000
    );
    return {
      plannedArrival,
      plannedDeparture,
      durationMinutes: computedDuration,
    };
  }

  if (
    plannedArrival !== null &&
    plannedDeparture === null &&
    durationMinutes !== null
  ) {
    return {
      plannedArrival,
      plannedDeparture: new Date(
        plannedArrival.getTime() + durationMinutes * 60000
      ),
      durationMinutes,
    };
  }

  return {
    plannedArrival,
    plannedDeparture,
    durationMinutes,
  };
}

/**
 * Returns non-blocking warnings for consecutive stops whose planned times overlap.
 */
export function detectStopOverlapWarnings(
  orderedStops: RouteStopRow[]
): StopTimeWarning[] {
  const warnings: StopTimeWarning[] = [];
  for (let i = 0; i < orderedStops.length - 1; i++) {
    const prev = orderedStops[i];
    const curr = orderedStops[i + 1];
    if (
      prev.plannedDeparture !== null &&
      curr.plannedArrival !== null &&
      curr.plannedArrival.getTime() < prev.plannedDeparture.getTime()
    ) {
      warnings.push({
        code: "OVERLAPPING_STOP_TIMES",
        stopId: curr.id,
      });
    }
  }
  return warnings;
}

/**
 * Resolves the two neighboring stops around a newly inserted stop inside a locked route transaction.
 */
export function resolveInsertionNeighbors(
  orderedStops: RouteStopRow[],
  afterStopId?: string,
  beforeStopId?: string
): { prevStop: RouteStopRow | null; nextStop: RouteStopRow | null } {
  if (afterStopId !== undefined) {
    const afterIdx = orderedStops.findIndex((s) => s.id === afterStopId);
    if (afterIdx !== -1) {
      if (beforeStopId !== undefined) {
        const beforeIdx = orderedStops.findIndex((s) => s.id === beforeStopId);
        if (beforeIdx !== -1 && beforeIdx <= afterIdx) {
          throw new ApiError(
            400,
            "VALIDATION_ERROR",
            "beforeStopId must come after afterStopId in the route."
          );
        }
      }
      return {
        prevStop: orderedStops[afterIdx],
        nextStop: orderedStops[afterIdx + 1] ?? null,
      };
    }

    if (beforeStopId !== undefined) {
      const beforeIdx = orderedStops.findIndex((s) => s.id === beforeStopId);
      if (beforeIdx !== -1) {
        return {
          prevStop: orderedStops[beforeIdx - 1] ?? null,
          nextStop: orderedStops[beforeIdx],
        };
      }
    }

    throw new ApiError(404, "STOP_NOT_FOUND", "Target anchor stop not found.");
  }

  if (beforeStopId !== undefined) {
    const beforeIdx = orderedStops.findIndex((s) => s.id === beforeStopId);
    if (beforeIdx === -1) {
      throw new ApiError(
        404,
        "STOP_NOT_FOUND",
        "Target anchor stop not found."
      );
    }
    return {
      prevStop: orderedStops[beforeIdx - 1] ?? null,
      nextStop: orderedStops[beforeIdx],
    };
  }

  return {
    prevStop: orderedStops[orderedStops.length - 1] ?? null,
    nextStop: null,
  };
}
