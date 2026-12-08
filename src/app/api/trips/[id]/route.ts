import { and, asc, count, eq, sql } from "drizzle-orm";
import { withDbRetry } from "@/db";
import { expenses, tripMembers, trips } from "@/db/schema";
import {
  assertExpectedVersion,
  withLockedTripMutation,
} from "@/lib/api/helpers";
import { resolveTripAuth, sanitizeMember } from "@/lib/auth";
import { ApiError, handleRouteError, jsonOk } from "@/lib/http";
import { loadOrderedRoute } from "@/lib/route/topology";
import { loadTripExpensesWithSplits } from "@/lib/trip-summary";
import { updateTripSchema } from "@/lib/validation/trip";

export const dynamic = "force-dynamic";

/**
 * GET /api/trips/[id] — Returns full trip snapshot for authenticated members.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { trip, currentMember } = await resolveTripAuth(req, id);

    const snapshot = await withDbRetry(async (db) => {
      const [memberRows, route, expenseRows] = await Promise.all([
        db
          .select()
          .from(tripMembers)
          .where(eq(tripMembers.tripId, id))
          .orderBy(asc(tripMembers.joinedAt), asc(tripMembers.id)),
        loadOrderedRoute(db, id),
        loadTripExpensesWithSplits(db, id),
      ]);

      return {
        trip,
        currentMember: sanitizeMember(currentMember),
        members: memberRows.map(sanitizeMember),
        stops: route.stops,
        legs: route.legs,
        expenses: expenseRows,
      };
    });

    return jsonOk(snapshot, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}

/**
 * PATCH /api/trips/[id] — Updates trip metadata (Admin only, optimistic version check).
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const updatedTrip = await withLockedTripMutation(
      req,
      id,
      { role: "ADMIN", schema: updateTripSchema },
      async ({ tx, lockedTrip, body, now }) => {
        assertExpectedVersion(
          lockedTrip.version,
          body.expectedVersion,
          "Trip was updated by another member.",
          lockedTrip
        );

        const nextStartDate = body.startDate ?? lockedTrip.startDate;
        const nextEndDate = body.endDate ?? lockedTrip.endDate;
        if (nextEndDate < nextStartDate) {
          throw new ApiError(
            400,
            "VALIDATION_ERROR",
            "End date must be on or after start date."
          );
        }

        if (
          body.baseCurrency !== undefined &&
          body.baseCurrency !== lockedTrip.baseCurrency
        ) {
          const [{ expenseCount }] = await tx
            .select({ expenseCount: count() })
            .from(expenses)
            .where(eq(expenses.tripId, id));
          if (Number(expenseCount) > 0) {
            throw new ApiError(
              409,
              "CURRENCY_LOCKED",
              "Base currency cannot be changed once expenses exist."
            );
          }
        }

        const [updated] = await tx
          .update(trips)
          .set({
            name: body.name ?? lockedTrip.name,
            startDate: nextStartDate,
            endDate: nextEndDate,
            baseCurrency: body.baseCurrency ?? lockedTrip.baseCurrency,
            timezone: body.timezone ?? lockedTrip.timezone,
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
          const [fresh] = await tx
            .select()
            .from(trips)
            .where(eq(trips.id, id))
            .limit(1);
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Trip was updated by another member.",
            { currentRecord: fresh }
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
