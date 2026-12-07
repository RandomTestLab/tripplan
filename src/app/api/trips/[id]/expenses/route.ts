import { asc, eq, sql } from "drizzle-orm";
import { withDbRetry } from "@/db";
import { expenses, expenseSplits, tripMembers, trips } from "@/db/schema";
import {
  requireActiveOrAdmin,
  requireTripOpen,
  resolveTripAuth,
} from "@/lib/auth";
import { resolveExpenseSplits } from "@/lib/finance/engine";
import type { MemberRole } from "@/lib/finance/types";
import { ApiError, handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";
import { createPrefixedId } from "@/lib/trip-helpers";
import { computeSummaryForTrip, toMemberInputs } from "@/lib/trip-summary";
import { createExpenseSchema } from "@/lib/validation/expense";

export const dynamic = "force-dynamic";

/**
 * POST /api/trips/[id]/expenses — Creates an expense with deterministic split calculation and eligibility enforcement.
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { currentMember } = await resolveTripAuth(req, id);
    requireActiveOrAdmin(currentMember);

    const body = await parseJsonBody(req, createExpenseSchema);
    const expenseAt = new Date(body.expenseAt);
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

        const memberRows = await tx
          .select()
          .from(tripMembers)
          .where(eq(tripMembers.tripId, id))
          .orderBy(asc(tripMembers.joinedAt), asc(tripMembers.id));

        const resolvedSplits = resolveExpenseSplits({
          amountMinor: body.amountMinor,
          expenseAt,
          paidByMemberId: body.paidByMemberId,
          splitType: body.splitType,
          isUpfront: body.isUpfront,
          actorRole: currentMember.role as MemberRole,
          members: toMemberInputs(memberRows),
          participantIds: body.participantIds,
          exactSplits: body.exactSplits,
        });

        const expenseId = createPrefixedId("exp");
        const [insertedExpense] = await tx
          .insert(expenses)
          .values({
            id: expenseId,
            tripId: id,
            title: body.title,
            amountMinor: body.amountMinor,
            category: body.category,
            expenseAt,
            paidByMemberId: body.paidByMemberId,
            createdByMemberId: currentMember.id,
            splitType: body.splitType,
            isUpfront: body.isUpfront,
            notes: body.notes,
            version: 1,
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        await tx.insert(expenseSplits).values(
          resolvedSplits.map((split) => ({
            id: createPrefixedId("spl"),
            expenseId,
            memberId: split.memberId,
            shareMinor: split.shareMinor,
            isOverride: split.isOverride,
          }))
        );

        await tx
          .update(trips)
          .set({
            dataVersion: sql`${trips.dataVersion} + 1`,
            updatedAt: now,
          })
          .where(eq(trips.id, id));

        const summary = await computeSummaryForTrip(tx, lockedTrip);

        return {
          expense: {
            ...insertedExpense,
            splits: resolvedSplits,
          },
          summary,
        };
      })
    );

    return jsonOk(result, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
