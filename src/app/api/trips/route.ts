import { eq } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import { withDbRetry } from "@/db";
import { routeLegs, routeStops, tripMembers, trips } from "@/db/schema";
import {
  attachSessionCookie,
  generateMemberToken,
  hashMemberToken,
  sanitizeMember,
} from "@/lib/auth";
import { handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";
import {
  createPrefixedId,
  generateJoinCode,
  pickAvatarColor,
} from "@/lib/trip-helpers";
import { createTripSchema } from "@/lib/validation/trip";

export const dynamic = "force-dynamic";

/**
 * POST /api/trips — Atomically creates a trip, Admin member, 2 initial stops, and 1 car leg.
 */
export async function POST(req: Request) {
  try {
    const body = await parseJsonBody(req, createTripSchema);
    const memberToken = generateMemberToken();
    const tokenHash = hashMemberToken(memberToken);
    const now = new Date();

    const result = await withDbRetry((db) =>
      db.transaction(async (tx) => {
        let joinCode = generateJoinCode();
        for (let attempt = 0; attempt < 5; attempt++) {
          const [existing] = await tx
            .select({ id: trips.id })
            .from(trips)
            .where(eq(trips.joinCode, joinCode))
            .limit(1);
          if (!existing) break;
          joinCode = generateJoinCode();
        }

        const tripId = createPrefixedId("trip");
        const memberId = createPrefixedId("mem");
        const originStopId = createPrefixedId("stop");
        const destStopId = createPrefixedId("stop");
        const legId = createPrefixedId("leg");
        const [originRank, destRank] = generateNKeysBetween(null, null, 2);

        const [trip] = await tx
          .insert(trips)
          .values({
            id: tripId,
            name: body.name,
            joinCode,
            origin: body.origin,
            destination: body.destination,
            startDate: body.startDate,
            endDate: body.endDate,
            baseCurrency: body.baseCurrency,
            timezone: body.timezone,
            status: "OPEN",
            isDemo: false,
            routeVersion: 1,
            dataVersion: 1,
            version: 1,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        const [member] = await tx
          .insert(tripMembers)
          .values({
            id: memberId,
            tripId,
            name: body.creatorName,
            role: "ADMIN",
            joinedAt: now,
            leftAt: null,
            tokenHash,
            avatarColor: pickAvatarColor(0),
            version: 1,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        const insertedStops = await tx
          .insert(routeStops)
          .values([
            {
              id: originStopId,
              tripId,
              name: body.origin,
              orderRank: originRank,
              notes: "",
              version: 1,
              createdAt: now,
              updatedAt: now,
            },
            {
              id: destStopId,
              tripId,
              name: body.destination,
              orderRank: destRank,
              notes: "",
              version: 1,
              createdAt: now,
              updatedAt: now,
            },
          ])
          .returning();

        const [leg] = await tx
          .insert(routeLegs)
          .values({
            id: legId,
            tripId,
            fromStopId: originStopId,
            toStopId: destStopId,
            travelMode: "car",
            notes: "",
            version: 1,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        return {
          trip,
          member: sanitizeMember(member),
          stops: insertedStops,
          legs: [leg],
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
    return attachSessionCookie(res, req, result.trip.id, memberToken);
  } catch (err) {
    return handleRouteError(err);
  }
}
