import { and, asc, eq, sql } from "drizzle-orm";
import { withDbRetry } from "@/db";
import { expenses, expenseSplits, tripMembers, trips } from "@/db/schema";
import {
  requireActiveOrAdmin,
  requireTripOpen,
  resolveTripAuth,
} from "@/lib/auth";
import { resolveExpenseSplits } from "@/lib/finance/engine";
import type { MemberRole, SplitType } from "@/lib/finance/types";
import { ApiError, handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";
import { createPrefixedId } from "@/lib/trip-helpers";
import { computeSummaryForTrip, toMemberInputs } from "@/lib/trip-summary";
import { updateExpenseSchema } from "@/lib/validation/expense";

export const dynamic = "force-dynamic";

function assertCanMutateExpense(
  actorId: string,
  actorRole: string,
  createdByMemberId: string
): void {
  if (actorRole !== "ADMIN" && createdByMemberId !== actorId) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Only a Trip Admin or the expense creator can modify or delete this expense."
    );
  }
}

/**
 * PATCH /api/trips/[id]/expenses/[eid] — Updates an expense with optimistic version check and engine split resolution.
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; eid: string }> }
) {
  try {
    const { id, eid } = await context.params;
    const { currentMember } = await resolveTripAuth(req, id);
    requireActiveOrAdmin(currentMember);

    const body = await parseJsonBody(req, updateExpenseSchema);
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

        const [existing] = await tx
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, eid), eq(expenses.tripId, id)))
          .for("update");

        if (!existing) {
          throw new ApiError(404, "EXPENSE_NOT_FOUND", "Expense not found.");
        }

        assertCanMutateExpense(
          currentMember.id,
          currentMember.role,
          existing.createdByMemberId
        );

        const existingSplits = await tx
          .select()
          .from(expenseSplits)
          .where(eq(expenseSplits.expenseId, eid))
          .orderBy(asc(expenseSplits.memberId));

        if (existing.version !== body.expectedVersion) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Expense was updated by another member.",
            {
              currentRecord: {
                ...existing,
                splits: existingSplits.map((s) => ({
                  memberId: s.memberId,
                  shareMinor: s.shareMinor,
                  isOverride: s.isOverride,
                })),
              },
            }
          );
        }

        const nextAmountMinor = body.amountMinor ?? existing.amountMinor;
        const nextExpenseAt =
          body.expenseAt !== undefined
            ? new Date(body.expenseAt)
            : existing.expenseAt;
        const nextPaidByMemberId =
          body.paidByMemberId ?? existing.paidByMemberId;
        const nextSplitType = (body.splitType ??
          existing.splitType) as SplitType;
        const nextIsUpfront = body.isUpfront ?? existing.isUpfront;

        const memberRows = await tx
          .select()
          .from(tripMembers)
          .where(eq(tripMembers.tripId, id))
          .orderBy(asc(tripMembers.joinedAt), asc(tripMembers.id));

        const resolvedSplits = resolveExpenseSplits({
          amountMinor: nextAmountMinor,
          expenseAt: nextExpenseAt,
          paidByMemberId: nextPaidByMemberId,
          splitType: nextSplitType,
          isUpfront: nextIsUpfront,
          actorRole: currentMember.role as MemberRole,
          members: toMemberInputs(memberRows),
          participantIds:
            nextSplitType === "EQUAL"
              ? (body.participantIds ??
                existingSplits.map((s) => s.memberId))
              : undefined,
          exactSplits:
            nextSplitType === "EXACT"
              ? (body.exactSplits ??
                (existing.splitType === "EXACT"
                  ? existingSplits.map((s) => ({
                      memberId: s.memberId,
                      shareMinor: s.shareMinor,
                    }))
                  : []))
              : undefined,
        });

        const [updatedExpense] = await tx
          .update(expenses)
          .set({
            title: body.title ?? existing.title,
            amountMinor: nextAmountMinor,
            category: body.category ?? existing.category,
            expenseAt: nextExpenseAt,
            paidByMemberId: nextPaidByMemberId,
            splitType: nextSplitType,
            isUpfront: nextIsUpfront,
            notes: body.notes ?? existing.notes,
            version: sql`${expenses.version} + 1`,
            updatedAt: now,
          })
          .where(
            and(
              eq(expenses.id, eid),
              eq(expenses.tripId, id),
              eq(expenses.version, body.expectedVersion)
            )
          )
          .returning();

        if (!updatedExpense) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Expense was updated by another member.",
            {
              currentRecord: {
                ...existing,
                splits: existingSplits.map((s) => ({
                  memberId: s.memberId,
                  shareMinor: s.shareMinor,
                  isOverride: s.isOverride,
                })),
              },
            }
          );
        }

        await tx.delete(expenseSplits).where(eq(expenseSplits.expenseId, eid));
        await tx.insert(expenseSplits).values(
          resolvedSplits.map((split) => ({
            id: createPrefixedId("spl"),
            expenseId: eid,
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
            ...updatedExpense,
            splits: resolvedSplits,
          },
          summary,
        };
      })
    );

    return jsonOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}

/**
 * DELETE /api/trips/[id]/expenses/[eid] — Deletes an expense (Admin or creator while trip is OPEN).
 */
export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; eid: string }> }
) {
  try {
    const { id, eid } = await context.params;
    const { currentMember } = await resolveTripAuth(req, id);
    requireActiveOrAdmin(currentMember);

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

        const [existing] = await tx
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, eid), eq(expenses.tripId, id)))
          .for("update");

        if (!existing) {
          throw new ApiError(404, "EXPENSE_NOT_FOUND", "Expense not found.");
        }

        assertCanMutateExpense(
          currentMember.id,
          currentMember.role,
          existing.createdByMemberId
        );

        await tx
          .delete(expenses)
          .where(and(eq(expenses.id, eid), eq(expenses.tripId, id)));

        await tx
          .update(trips)
          .set({
            dataVersion: sql`${trips.dataVersion} + 1`,
            updatedAt: now,
          })
          .where(eq(trips.id, id));

        const summary = await computeSummaryForTrip(tx, lockedTrip);

        return {
          deletedId: eid,
          summary,
        };
      })
    );

    return jsonOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
