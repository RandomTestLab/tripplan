import { and, count, eq, inArray, ne, sql } from "drizzle-orm";
import { expenses, expenseSplits, tripMembers } from "@/db/schema";
import {
  assertExpectedVersion,
  bumpTripDataVersion,
  withLockedTripMutation,
} from "@/lib/api/helpers";
import { sanitizeMember } from "@/lib/auth";
import {
  calculateEqualSplit,
  isMemberTimeEligible,
} from "@/lib/finance/engine";
import { ApiError, handleRouteError, jsonOk } from "@/lib/http";
import { createPrefixedId } from "@/lib/trip-helpers";
import { loadTripExpensesWithSplits } from "@/lib/trip-summary";
import { updateMemberSchema } from "@/lib/validation/trip";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/trips/[id]/members/[mid] — Admin member role & membership-window updates with batched retroactive split recalculation.
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; mid: string }> }
) {
  try {
    const { id, mid } = await context.params;
    const result = await withLockedTripMutation(
      req,
      id,
      { role: "ADMIN", schema: updateMemberSchema },
      async ({ tx, body, now }) => {
        const [target] = await tx
          .select()
          .from(tripMembers)
          .where(and(eq(tripMembers.id, mid), eq(tripMembers.tripId, id)))
          .for("update");

        if (!target) {
          throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found.");
        }

        assertExpectedVersion(
          target.version,
          body.expectedVersion,
          "Member record was updated by another member.",
          sanitizeMember(target)
        );

        const nextRole = body.role ?? (target.role as "ADMIN" | "MEMBER");
        if (target.role === "ADMIN" && nextRole === "MEMBER") {
          const [{ otherAdminCount }] = await tx
            .select({ otherAdminCount: count() })
            .from(tripMembers)
            .where(
              and(
                eq(tripMembers.tripId, id),
                eq(tripMembers.role, "ADMIN"),
                ne(tripMembers.id, mid)
              )
            );
          if (Number(otherAdminCount) === 0) {
            throw new ApiError(
              400,
              "LAST_ADMIN_REQUIRED",
              "Promote another Admin before demoting the sole remaining Trip Admin."
            );
          }
        }

        const nextJoinedAt =
          body.joinedAt !== undefined
            ? new Date(body.joinedAt)
            : target.joinedAt;
        const nextLeftAt =
          body.leftAt !== undefined
            ? body.leftAt === null
              ? null
              : new Date(body.leftAt)
            : target.leftAt;

        if (
          nextLeftAt !== null &&
          nextLeftAt.getTime() < nextJoinedAt.getTime()
        ) {
          throw new ApiError(
            400,
            "INVALID_MEMBERSHIP_WINDOW",
            "Exit time (leftAt) must be on or after join time (joinedAt)."
          );
        }

        const [updatedMember] = await tx
          .update(tripMembers)
          .set({
            role: nextRole,
            joinedAt: nextJoinedAt,
            leftAt: nextLeftAt,
            version: sql`${tripMembers.version} + 1`,
            updatedAt: now,
          })
          .where(
            and(
              eq(tripMembers.id, mid),
              eq(tripMembers.tripId, id),
              eq(tripMembers.version, body.expectedVersion)
            )
          )
          .returning();

        if (!updatedMember) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Member record was updated by another member.",
            { currentRecord: sanitizeMember(target) }
          );
        }

        const warnings: string[] = [];
        const recalculatedExpenseIds: string[] = [];
        const touchedExpenseIds: string[] = [];
        const overrideExpenseIds: string[] = [];
        const splitDeleteExpenseIds: string[] = [];
        const splitInsertRows: Array<{
          id: string;
          expenseId: string;
          memberId: string;
          shareMinor: number;
          isOverride: boolean;
        }> = [];

        const windowChanged =
          nextJoinedAt.getTime() !== target.joinedAt.getTime() ||
          (nextLeftAt?.getTime() ?? null) !== (target.leftAt?.getTime() ?? null);

        if (body.recalculateExistingSplits && windowChanged) {
          const tripExpenses = await loadTripExpensesWithSplits(tx, id);

          for (const exp of tripExpenses) {
            const memberSplit = exp.splits.find((s) => s.memberId === mid);
            if (!memberSplit) continue;

            const eligible = isMemberTimeEligible(
              { joinedAt: nextJoinedAt, leftAt: nextLeftAt },
              exp.expenseAt
            );
            if (eligible) continue;

            if (
              !exp.isUpfront &&
              exp.splitType === "EQUAL" &&
              !memberSplit.isOverride
            ) {
              const remainingSplits = exp.splits.filter(
                (s) => s.memberId !== mid
              );

              if (remainingSplits.length >= 1) {
                const overrideByMemberId = new Map(
                  remainingSplits.map((s) => [s.memberId, s.isOverride])
                );
                const newShares = calculateEqualSplit(
                  exp.amountMinor,
                  remainingSplits.map((s) => s.memberId)
                );

                splitDeleteExpenseIds.push(exp.id);
                for (const share of newShares) {
                  splitInsertRows.push({
                    id: createPrefixedId("spl"),
                    expenseId: exp.id,
                    memberId: share.memberId,
                    shareMinor: share.shareMinor,
                    isOverride: overrideByMemberId.get(share.memberId) ?? false,
                  });
                }

                recalculatedExpenseIds.push(exp.id);
                touchedExpenseIds.push(exp.id);
              } else {
                overrideExpenseIds.push(exp.id);
                touchedExpenseIds.push(exp.id);
                warnings.push(
                  `Expense ${exp.id} ("${exp.title}") has "${updatedMember.name}" as sole participant outside membership window; marked as override.`
                );
              }
            } else {
              if (!memberSplit.isOverride) {
                overrideExpenseIds.push(exp.id);
                touchedExpenseIds.push(exp.id);
              }
              warnings.push(
                `Expense ${exp.id} ("${exp.title}") includes "${updatedMember.name}" outside membership window; amounts preserved and marked as override.`
              );
            }
          }

          if (splitDeleteExpenseIds.length > 0) {
            await tx
              .delete(expenseSplits)
              .where(inArray(expenseSplits.expenseId, splitDeleteExpenseIds));
            await tx.insert(expenseSplits).values(splitInsertRows);
          }

          if (overrideExpenseIds.length > 0) {
            await tx
              .update(expenseSplits)
              .set({ isOverride: true })
              .where(
                and(
                  inArray(expenseSplits.expenseId, overrideExpenseIds),
                  eq(expenseSplits.memberId, mid)
                )
              );
          }

          if (touchedExpenseIds.length > 0) {
            await tx
              .update(expenses)
              .set({
                version: sql`${expenses.version} + 1`,
                updatedAt: now,
              })
              .where(inArray(expenses.id, touchedExpenseIds));
          }
        }

        await bumpTripDataVersion(tx, id, now);

        return {
          member: sanitizeMember(updatedMember),
          warnings,
          recalculatedExpenseIds,
        };
      }
    );

    return jsonOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
