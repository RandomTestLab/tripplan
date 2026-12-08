import { eq, sql } from "drizzle-orm";
import type { ZodType, ZodTypeDef } from "zod";
import { withDbRetry, type Database } from "@/db";
import { trips, type TripMemberRow, type TripRow } from "@/db/schema";
import {
  requireActiveOrAdmin,
  requireAdmin,
  requireTripOpen,
  resolveTripAuth,
} from "@/lib/auth";
import { ApiError, parseJsonBody } from "@/lib/http";

export type DbTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface TripMutationContext<TBody> {
  tx: DbTransaction;
  lockedTrip: TripRow;
  currentMember: TripMemberRow;
  body: TBody;
  now: Date;
}

interface TripMutationOptions<TBody> {
  role?: "ADMIN" | "ACTIVE_OR_ADMIN";
  allowClosed?: boolean;
  schema?: ZodType<TBody, ZodTypeDef, unknown>;
}

/**
 * Throws a 409 VERSION_CONFLICT ApiError when an optimistic lock check fails.
 */
export function assertExpectedVersion(
  actualVersion: number,
  expectedVersion: number,
  message: string,
  currentRecord: unknown
): void {
  if (actualVersion !== expectedVersion) {
    throw new ApiError(409, "VERSION_CONFLICT", message, { currentRecord });
  }
}

/**
 * Increments trips.dataVersion and stamps updatedAt inside an active transaction.
 */
export async function bumpTripDataVersion(
  tx: Pick<Database, "update">,
  tripId: string,
  now: Date
): Promise<void> {
  await tx
    .update(trips)
    .set({
      dataVersion: sql`${trips.dataVersion} + 1`,
      updatedAt: now,
    })
    .where(eq(trips.id, tripId));
}

/**
 * Shared auth, role check, Zod body parsing, and row-locked transaction wrapper
 * for trip-scoped mutation endpoints.
 */
export async function withLockedTripMutation<TBody = undefined, TResult = unknown>(
  req: Request,
  tripId: string,
  options: TripMutationOptions<TBody>,
  handler: (ctx: TripMutationContext<TBody>) => Promise<TResult>
): Promise<TResult> {
  const { currentMember } = await resolveTripAuth(req, tripId);

  if (options.role === "ADMIN") {
    requireAdmin(currentMember);
  } else if (options.role === "ACTIVE_OR_ADMIN") {
    requireActiveOrAdmin(currentMember);
  }

  const body = options.schema
    ? await parseJsonBody(req, options.schema)
    : (undefined as TBody);
  const now = new Date();

  return withDbRetry((db) =>
    db.transaction(async (tx) => {
      const [lockedTrip] = await tx
        .select()
        .from(trips)
        .where(eq(trips.id, tripId))
        .for("update");

      if (!lockedTrip) {
        throw new ApiError(404, "TRIP_NOT_FOUND", "Trip not found.");
      }

      if (!options.allowClosed) {
        requireTripOpen(lockedTrip);
      }

      return handler({ tx, lockedTrip, currentMember, body, now });
    })
  );
}
