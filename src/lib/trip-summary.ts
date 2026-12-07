import { asc, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/db";
import {
  expenses,
  expenseSplits,
  tripMembers,
  type ExpenseRow,
  type ExpenseSplitRow,
  type TripMemberRow,
  type TripRow,
} from "@/db/schema";
import { computeTripSummary } from "@/lib/finance/engine";
import type {
  ExpenseCategory,
  ExpenseInput,
  ExpenseSplitRecord,
  MemberInput,
  MemberRole,
  SplitType,
  TripSummary,
} from "@/lib/finance/types";

export type DbOrTx = Pick<Database, "select">;

export interface ExpenseWithSplits extends ExpenseRow {
  splits: ExpenseSplitRecord[];
}

export async function loadTripExpensesWithSplits(
  executor: DbOrTx,
  tripId: string
): Promise<ExpenseWithSplits[]> {
  const expenseRows = await executor
    .select()
    .from(expenses)
    .where(eq(expenses.tripId, tripId))
    .orderBy(desc(expenses.expenseAt), desc(expenses.createdAt));

  if (expenseRows.length === 0) {
    return [];
  }

  const expenseIds = expenseRows.map((e) => e.id);
  const splitRows = await executor
    .select()
    .from(expenseSplits)
    .where(inArray(expenseSplits.expenseId, expenseIds))
    .orderBy(asc(expenseSplits.memberId));

  const splitsByExpenseId = new Map<string, ExpenseSplitRecord[]>();
  for (const row of splitRows as ExpenseSplitRow[]) {
    const list = splitsByExpenseId.get(row.expenseId) ?? [];
    list.push({
      memberId: row.memberId,
      shareMinor: row.shareMinor,
      isOverride: row.isOverride,
    });
    splitsByExpenseId.set(row.expenseId, list);
  }

  return expenseRows.map((expense) => ({
    ...expense,
    splits: splitsByExpenseId.get(expense.id) ?? [],
  }));
}

export function toMemberInputs(rows: TripMemberRow[]): MemberInput[] {
  return rows.map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role as MemberRole,
    joinedAt: m.joinedAt,
    leftAt: m.leftAt,
  }));
}

export function toExpenseInputs(rows: ExpenseWithSplits[]): ExpenseInput[] {
  return rows.map((e) => ({
    id: e.id,
    title: e.title,
    amountMinor: e.amountMinor,
    category: e.category as ExpenseCategory,
    expenseAt: e.expenseAt,
    paidByMemberId: e.paidByMemberId,
    splitType: e.splitType as SplitType,
    isUpfront: e.isUpfront,
    splits: e.splits,
  }));
}

/**
 * Loads trip members and expenses from Postgres and delegates analytics/settlement calculation to the pure engine.
 */
export async function computeSummaryForTrip(
  executor: DbOrTx,
  trip: TripRow
): Promise<TripSummary> {
  const [memberRows, expenseRows] = await Promise.all([
    executor
      .select()
      .from(tripMembers)
      .where(eq(tripMembers.tripId, trip.id))
      .orderBy(asc(tripMembers.joinedAt), asc(tripMembers.id)),
    loadTripExpensesWithSplits(executor, trip.id),
  ]);

  return computeTripSummary({
    members: toMemberInputs(memberRows),
    expenses: toExpenseInputs(expenseRows),
    startDate: trip.startDate,
    endDate: trip.endDate,
    timezone: trip.timezone,
  });
}
