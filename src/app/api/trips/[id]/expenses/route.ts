import { asc, eq } from "drizzle-orm";
import { expenses, expenseSplits, tripMembers } from "@/db/schema";
import {
  bumpTripDataVersion,
  withLockedTripMutation,
} from "@/lib/api/helpers";
import { resolveExpenseSplits } from "@/lib/finance/engine";
import type { MemberRole } from "@/lib/finance/types";
import { handleRouteError, jsonOk } from "@/lib/http";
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
    const result = await withLockedTripMutation(
      req,
      id,
      { role: "ACTIVE_OR_ADMIN", schema: createExpenseSchema },
      async ({ tx, lockedTrip, currentMember, body, now }) => {
        const expenseAt = new Date(body.expenseAt);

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

        await bumpTripDataVersion(tx, id, now);
        const summary = await computeSummaryForTrip(tx, lockedTrip);

        return {
          expense: {
            ...insertedExpense,
            splits: resolvedSplits,
          },
          summary,
        };
      }
    );

    return jsonOk(result, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
