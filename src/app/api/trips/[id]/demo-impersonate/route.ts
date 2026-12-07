import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { withDbRetry } from "@/db";
import { tripMembers, trips } from "@/db/schema";
import {
  attachSessionCookie,
  generateMemberToken,
  hashMemberToken,
  sanitizeMember,
} from "@/lib/auth";
import { ApiError, handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";

export const dynamic = "force-dynamic";

const impersonateSchema = z.object({
  memberId: z.string().trim().min(1, "memberId is required."),
});

/**
 * POST /api/trips/[id]/demo-impersonate — Issues a session token for any member of a demo trip only.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await parseJsonBody(req, impersonateSchema);

    const memberToken = generateMemberToken();
    const tokenHash = hashMemberToken(memberToken);

    const member = await withDbRetry((db) =>
      db.transaction(async (tx) => {
        const [trip] = await tx
          .select()
          .from(trips)
          .where(eq(trips.id, id))
          .limit(1);

        if (!trip) {
          throw new ApiError(404, "TRIP_NOT_FOUND", "Trip not found.");
        }
        if (!trip.isDemo) {
          throw new ApiError(
            403,
            "NOT_DEMO_TRIP",
            "Evaluator switching is only permitted on demo trips."
          );
        }

        const [target] = await tx
          .select()
          .from(tripMembers)
          .where(
            and(
              eq(tripMembers.tripId, id),
              eq(tripMembers.id, body.memberId)
            )
          )
          .limit(1);

        if (!target) {
          throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found.");
        }

        const [updated] = await tx
          .update(tripMembers)
          .set({ tokenHash })
          .where(
            and(
              eq(tripMembers.id, target.id),
              eq(tripMembers.tripId, id)
            )
          )
          .returning();

        return sanitizeMember(updated);
      })
    );

    const res = jsonOk({ member, memberToken }, 200);
    return attachSessionCookie(res, req, id, memberToken);
  } catch (err) {
    return handleRouteError(err);
  }
}
