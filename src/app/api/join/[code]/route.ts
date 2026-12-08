import { and, count, eq, sql } from "drizzle-orm";
import { withDbRetry } from "@/db";
import { tripMembers, trips } from "@/db/schema";
import {
  attachSessionCookie,
  extractMemberToken,
  generateMemberToken,
  hashMemberToken,
  requireTripOpen,
  sanitizeMember,
} from "@/lib/auth";
import { ApiError, handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";
import { createPrefixedId, pickAvatarColor } from "@/lib/trip-helpers";
import { joinTripSchema } from "@/lib/validation/trip";

export const dynamic = "force-dynamic";

/**
 * GET /api/join/[code] — Returns public trip summary for the join screen.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const normalizedCode = code.trim().toUpperCase();

    const payload = await withDbRetry(async (db) => {
      const [trip] = await db
        .select({
          id: trips.id,
          name: trips.name,
          origin: trips.origin,
          destination: trips.destination,
          startDate: trips.startDate,
          endDate: trips.endDate,
          baseCurrency: trips.baseCurrency,
          status: trips.status,
        })
        .from(trips)
        .where(eq(trips.joinCode, normalizedCode))
        .limit(1);

      if (!trip) {
        throw new ApiError(
          404,
          "TRIP_NOT_FOUND",
          `No trip found for join code "${normalizedCode}".`
        );
      }

      const rawToken = extractMemberToken(req, trip.id);
      const [[{ total }], foundMembers] = await Promise.all([
        db
          .select({ total: count() })
          .from(tripMembers)
          .where(eq(tripMembers.tripId, trip.id)),
        rawToken
          ? db
              .select()
              .from(tripMembers)
              .where(
                and(
                  eq(tripMembers.tripId, trip.id),
                  eq(tripMembers.tokenHash, hashMemberToken(rawToken))
                )
              )
              .limit(1)
          : Promise.resolve([]),
      ]);

      const existingMember = foundMembers[0]
        ? sanitizeMember(foundMembers[0])
        : null;

      return {
        trip: {
          ...trip,
          memberCount: Number(total),
        },
        existingMember,
      };
    });

    return jsonOk(payload, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}

/**
 * POST /api/join/[code] — Joins an open trip as a Member and issues a persistent member token.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const normalizedCode = code.trim().toUpperCase();
    const body = await parseJsonBody(req, joinTripSchema);

    const memberToken = generateMemberToken();
    const tokenHash = hashMemberToken(memberToken);
    const now = new Date();

    const result = await withDbRetry((db) =>
      db.transaction(async (tx) => {
        const [trip] = await tx
          .select()
          .from(trips)
          .where(eq(trips.joinCode, normalizedCode))
          .for("update");

        if (!trip) {
          throw new ApiError(
            404,
            "TRIP_NOT_FOUND",
            `No trip found for join code "${normalizedCode}".`
          );
        }

        requireTripOpen(trip);

        const [{ total }] = await tx
          .select({ total: count() })
          .from(tripMembers)
          .where(eq(tripMembers.tripId, trip.id));

        const [member] = await tx
          .insert(tripMembers)
          .values({
            id: createPrefixedId("mem"),
            tripId: trip.id,
            name: body.name,
            role: "MEMBER",
            joinedAt: now,
            leftAt: null,
            tokenHash,
            avatarColor: pickAvatarColor(Number(total)),
            version: 1,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        await tx
          .update(trips)
          .set({
            dataVersion: sql`${trips.dataVersion} + 1`,
            updatedAt: now,
          })
          .where(eq(trips.id, trip.id));

        return {
          tripId: trip.id,
          member: sanitizeMember(member),
        };
      })
    );

    const res = jsonOk(
      {
        ...result,
        memberToken,
      },
      201
    );
    return attachSessionCookie(res, req, result.tripId, memberToken);
  } catch (err) {
    return handleRouteError(err);
  }
}
