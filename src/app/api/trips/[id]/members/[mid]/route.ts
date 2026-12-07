import { and, count, eq, ne, sql } from "drizzle-orm";
import { withDbRetry } from "@/db";
import { expenses, expenseSplits, tripMembers, trips } from "@/db/schema";
import {
  requireAdmin,
  requireTripOpen,
  resolveTripAuth,
  sanitizeMember,
} from "@/lib/auth";
import {
  calculateEqualSplit,
  isMemberTimeEligible,
} from "@/lib/finance/engine";
import { ApiError, handleRouteError, jsonOk, parseJsonBody } from "@/lib/http";
import { loadTripExpensesWithSplits } from "@/lib/trip-summary";
import { updateMemberSchema } from "@/lib/validation/trip";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/trips/[id]/members/[mid] — Admin member role & membership-window updates with retroactive split adjustment.
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; mid: string }> }
) {
  try {
    const { id, mid } = await context.params;
    const { currentMember } = await resolveTripAuth(req, id);
    requireAdmin(currentMember);

    const body = await parseJsonBody(req, updateMemberSchema);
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

        const [target] = await tx
          .select()
          .from(tripMembers)
          .where(and(eq(tripMembers.id, mid), eq(tripMembers.tripId, id)))
          .for("update");

        if (!target) {
          throw new ApiError(404, "MEMBER_NOT_FOUND", "Member not found.");
        }

        if (target.version !== body.expectedVersion) {
          throw new ApiError(
            409,
            "VERSION_CONFLICT",
            "Member record was updated by another member.",
            { currentRecord: sanitizeMember(target) }
          );
        }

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
          body.joinedAt !== undefined ? new Date(body.joinedAt) : target.joinedAt;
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
              const remainingIds = exp.splits
                .filter((s) => s.memberId !== mid)
                .map((s) => s.memberId);

              if (remainingIds.length >= 1) {
                const newShares = calculateEqualSplit(
                  exp.amountMinor,
                  remainingIds
                );

                await tx
                  .delete(expenseSplits)
                  .where(
                    and(
                      eq(expenseSplits.expenseId, exp.id),
                      eq(expenseSplits.memberId, mid)
                    )
                  );

                for (const share of newShares) {
                  await tx
                    .update(expenseSplits)
                    .set({ shareMinor: share.shareMinor })
                    .where(
                      and(
                        eq(expenseSplits.expenseId, exp.id),
                        eq(expenseSplits.memberId, share.memberId)
                      )
                    );
                }

                await tx
                  .update(expenses)
                  .set({
                    version: sql`${expenses.version} + 1`,
                    updatedAt: now,
                  })
                  .where(eq(expenses.id, exp.id));

                recalculatedExpenseIds.push(exp.id);
              } else {
                await tx
                  .update(expenseSplits)
                  .set({ isOverride: true })
                  .where(
                    and(
                      eq(expenseSplits.expenseId, exp.id),
                      eq(expenseSplits.memberId, mid)
                    )
                  );

                await tx
                  .update(expenses)
                  .set({
                    version: sql`${expenses.version} + 1`,
                    updatedAt: now,
                  })
                  .where(eq(expenses.id, exp.id));

                warnings.push(
                  `Expense ${exp.id} ("${exp.title}") has "${updatedMember.name}" as sole participant outside membership window; marked as override.`
                );
              }
            } else {
              if (!memberSplit.isOverride) {
                await tx
                  .update(expenseSplits)
                  .set({ isOverride: true })
                  .where(
                    and(
                      eq(expenseSplits.expenseId, exp.id),
                      eq(expenseSplits.memberId, mid)
                    )
                  );

                await tx
                  .update(expenses)
                  .set({
                    version: sql`${expenses.version} + 1`,
                    updatedAt: now,
                  })
                  .where(eq(expenses.id, exp.id));
              }

              warnings.push(
                `Expense ${exp.id} ("${exp.title}") includes "${updatedMember.name}" outside membership window; amounts preserved and marked as override.`
              );
            }
          }
        }

        await tx
          .update(trips)
          .set({
            dataVersion: sql`${trips.dataVersion} + 1`,
            updatedAt: now,
          })
          .where(eq(trips.id, id));

        return {
          member: sanitizeMember(updatedMember),
          warnings,
          recalculatedExpenseIds,
        };
      })
    );

    return jsonOk(result, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
