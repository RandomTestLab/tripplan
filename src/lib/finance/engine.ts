import {
  CURRENCY_META,
  type CategoryTotal,
  type CurrencyCode,
  type DailySpendPoint,
  type ExpenseCategory,
  type ExpenseInput,
  type ExpenseSplitRecord,
  FinanceError,
  type MemberBalance,
  type MemberInput,
  type MemberRole,
  type SettlementTransfer,
  type SplitType,
  type TripSummary,
} from "./types";

const MAX_FORMATTER_CACHE = 64;

const EN_US_INT_FORMATTER = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const YMD_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>();

function getYmdFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = YMD_FORMATTER_CACHE.get(timeZone);
  if (cached) return cached;

  if (YMD_FORMATTER_CACHE.size >= MAX_FORMATTER_CACHE) {
    const oldestKey = YMD_FORMATTER_CACHE.keys().next().value;
    if (oldestKey !== undefined) {
      YMD_FORMATTER_CACHE.delete(oldestKey);
    }
  }

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  YMD_FORMATTER_CACHE.set(timeZone, formatter);
  return formatter;
}

const ALL_CATEGORIES: readonly ExpenseCategory[] = [
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
];

const EXACT_DP_MAX_ACTIVE = 14;

function compareStringsAsc(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Parses a decimal string (e.g. "19.99") into exact minor integer units without floating-point math.
 * @complexity Time: O(L) where L is input length. Space: O(L).
 */
export function parseMajorToMinor(input: string, currency: CurrencyCode): number {
  const trimmed = input.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) {
    throw new FinanceError(
      "INVALID_MONEY_INPUT",
      `Invalid money input "${input}". Expected a non-negative decimal number.`
    );
  }

  const { decimals } = CURRENCY_META[currency];
  const [intPart, fracPart = ""] = trimmed.split(".");

  if (fracPart.length > decimals) {
    throw new FinanceError(
      "INVALID_MONEY_INPUT",
      `Too many decimal places for ${currency} (max ${decimals}).`,
      { currency, maxDecimals: decimals, actualDecimals: fracPart.length }
    );
  }

  const combined = intPart + fracPart.padEnd(decimals, "0");
  const minor = Number.parseInt(combined, 10);

  if (!Number.isSafeInteger(minor)) {
    throw new FinanceError(
      "INVALID_MONEY_INPUT",
      "Amount exceeds safe integer range."
    );
  }

  if (minor <= 0) {
    throw new FinanceError(
      "INVALID_AMOUNT",
      "Amount must be greater than zero."
    );
  }

  return minor;
}

/**
 * Formats minor integer units into a display currency string using en-US grouping and exact currency precision.
 * @complexity Time: O(1) (fixed integer digits + cached Intl.NumberFormat). Space: O(1).
 */
export function formatMinorToDisplay(
  minor: number,
  currency: CurrencyCode
): string {
  if (!Number.isSafeInteger(minor)) {
    throw new FinanceError(
      "INVALID_MONEY_INPUT",
      "Minor amount must be a safe integer."
    );
  }

  const { symbol, decimals } = CURRENCY_META[currency];
  const isNegative = minor < 0;
  const abs = Math.abs(minor);
  const divisor = 10 ** decimals;
  const intPart = Math.floor(abs / divisor);
  const fracPart = abs - intPart * divisor;

  const formattedInt = EN_US_INT_FORMATTER.format(intPart);

  const numericStr =
    decimals === 0
      ? formattedInt
      : `${formattedInt}.${String(fracPart).padStart(decimals, "0")}`;

  return `${isNegative ? "-" : ""}${symbol}${numericStr}`;
}

/**
 * Returns true if the expense timestamp falls within [joinedAt, leftAt] (inclusive).
 * @complexity Time: O(1). Space: O(1).
 */
export function isMemberTimeEligible(
  member: Pick<MemberInput, "joinedAt" | "leftAt">,
  expenseAt: Date
): boolean {
  const e = expenseAt.getTime();
  const j = member.joinedAt.getTime();
  if (e < j) return false;
  if (member.leftAt !== null && e > member.leftAt.getTime()) return false;
  return true;
}

/**
 * Filters members to those time-eligible at the given expense timestamp.
 * @complexity Time: O(M) where M is member count. Space: O(M).
 */
export function getEligibleMembers(
  members: MemberInput[],
  expenseAt: Date
): MemberInput[] {
  return members.filter((member) => isMemberTimeEligible(member, expenseAt));
}

/**
 * Splits an integer minor-unit amount equally, distributing any remainder +1 to the first sorted member IDs.
 * @complexity Time: O(P log P) where P is participant count. Space: O(P).
 */
export function calculateEqualSplit(
  amountMinor: number,
  participantIds: string[]
): Array<{ memberId: string; shareMinor: number }> {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new FinanceError(
      "INVALID_AMOUNT",
      "Expense amount must be a positive safe integer."
    );
  }
  if (participantIds.length === 0) {
    throw new FinanceError(
      "EMPTY_PARTICIPANTS",
      "At least one participant is required for an expense split."
    );
  }

  const seen = new Set<string>();
  for (const id of participantIds) {
    if (seen.has(id)) {
      throw new FinanceError(
        "DUPLICATE_PARTICIPANT",
        `Duplicate participant "${id}" in split.`,
        { memberId: id }
      );
    }
    seen.add(id);
  }

  if (amountMinor < participantIds.length) {
    throw new FinanceError(
      "AMOUNT_TOO_SMALL_FOR_SPLIT",
      `Amount (${amountMinor}) is smaller than participant count (${participantIds.length}).`,
      { amountMinor, participantCount: participantIds.length }
    );
  }

  const sortedIds = [...participantIds].sort(compareStringsAsc);
  const n = sortedIds.length;
  const baseShare = Math.floor(amountMinor / n);
  const remainder = amountMinor - baseShare * n;

  return sortedIds.map((memberId, index) => ({
    memberId,
    shareMinor: index < remainder ? baseShare + 1 : baseShare,
  }));
}

/**
 * Validates an exact split so all participants are unique, positive safe integers, and sum to amountMinor.
 * @complexity Time: O(P log P) where P is participant count. Space: O(P).
 */
export function validateExactSplit(
  amountMinor: number,
  exactSplits: Array<{ memberId: string; shareMinor: number }>
): Array<{ memberId: string; shareMinor: number }> {
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new FinanceError(
      "INVALID_AMOUNT",
      "Expense amount must be a positive safe integer."
    );
  }
  if (exactSplits.length === 0) {
    throw new FinanceError(
      "EMPTY_PARTICIPANTS",
      "At least one participant is required for an exact split."
    );
  }

  const seen = new Set<string>();
  let actualSum = 0;

  for (const split of exactSplits) {
    if (seen.has(split.memberId)) {
      throw new FinanceError(
        "DUPLICATE_PARTICIPANT",
        `Duplicate participant "${split.memberId}" in exact split.`,
        { memberId: split.memberId }
      );
    }
    seen.add(split.memberId);

    if (!Number.isSafeInteger(split.shareMinor) || split.shareMinor <= 0) {
      throw new FinanceError(
        "INVALID_SHARE_AMOUNT",
        `Share amount for "${split.memberId}" must be a positive safe integer.`,
        { memberId: split.memberId, shareMinor: split.shareMinor }
      );
    }
    actualSum += split.shareMinor;
  }

  if (actualSum !== amountMinor) {
    throw new FinanceError(
      "SPLIT_SUM_MISMATCH",
      `Exact split shares (${actualSum}) must equal expense total (${amountMinor}).`,
      {
        expectedMinor: amountMinor,
        actualMinor: actualSum,
        diffMinor: actualSum - amountMinor,
      }
    );
  }

  return exactSplits
    .map((s) => ({ memberId: s.memberId, shareMinor: s.shareMinor }))
    .sort((a, b) => compareStringsAsc(a.memberId, b.memberId));
}

/**
 * Computes and authorizes expense split rows enforcing membership-time windows, upfront costs, and Admin overrides.
 * @complexity Time: O(M + P log P) where M is trip member count and P is participant count. Space: O(M + P).
 */
export function resolveExpenseSplits(params: {
  amountMinor: number;
  expenseAt: Date;
  paidByMemberId: string;
  splitType: SplitType;
  isUpfront: boolean;
  actorRole: MemberRole;
  members: MemberInput[];
  participantIds?: string[];
  exactSplits?: Array<{ memberId: string; shareMinor: number }>;
}): ExpenseSplitRecord[] {
  const {
    amountMinor,
    expenseAt,
    paidByMemberId,
    splitType,
    isUpfront,
    actorRole,
    members,
    participantIds,
    exactSplits,
  } = params;

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const payer = memberMap.get(paidByMemberId);
  if (!payer) {
    throw new FinanceError(
      "UNKNOWN_MEMBER",
      `Payer "${paidByMemberId}" is not a member of this trip.`,
      { memberId: paidByMemberId }
    );
  }

  if (
    !isUpfront &&
    actorRole !== "ADMIN" &&
    !isMemberTimeEligible(payer, expenseAt)
  ) {
    throw new FinanceError(
      "INELIGIBLE_PAYER",
      `Member "${payer.name}" is outside their membership window at this expense time.`,
      { memberId: payer.id }
    );
  }

  const baseSplits =
    splitType === "EQUAL"
      ? calculateEqualSplit(amountMinor, participantIds ?? [])
      : validateExactSplit(amountMinor, exactSplits ?? []);

  for (const split of baseSplits) {
    if (!memberMap.has(split.memberId)) {
      throw new FinanceError(
        "UNKNOWN_MEMBER",
        `Participant "${split.memberId}" is not a member of this trip.`,
        { memberId: split.memberId }
      );
    }
  }

  if (isUpfront) {
    return baseSplits.map((split) => ({
      memberId: split.memberId,
      shareMinor: split.shareMinor,
      isOverride: false,
    }));
  }

  return baseSplits.map((split) => {
    const member = memberMap.get(split.memberId)!;
    const eligible = isMemberTimeEligible(member, expenseAt);
    if (!eligible && actorRole !== "ADMIN") {
      throw new FinanceError(
        "FORBIDDEN_OVERRIDE",
        `Member "${member.name}" is outside trip membership dates and requires an Admin override.`,
        { memberId: member.id }
      );
    }
    return {
      memberId: split.memberId,
      shareMinor: split.shareMinor,
      isOverride: !eligible,
    };
  });
}

/**
 * Computes per-member paid, consumed, and net balances sorted by netMinor DESC, memberId ASC.
 * @complexity Time: O(E * P_avg + M log M) (single-pass O(E + M) aggregation over splits). Space: O(M).
 */
export function computeBalances(
  members: MemberInput[],
  expenses: ExpenseInput[]
): MemberBalance[] {
  const memberSet = new Set(members.map((m) => m.id));
  const paidByMember = new Map<string, number>();
  const consumedByMember = new Map<string, number>();

  for (const member of members) {
    paidByMember.set(member.id, 0);
    consumedByMember.set(member.id, 0);
  }

  for (const expense of expenses) {
    if (!memberSet.has(expense.paidByMemberId)) {
      throw new FinanceError(
        "UNKNOWN_MEMBER",
        `Expense "${expense.id}" references unknown payer "${expense.paidByMemberId}".`,
        { expenseId: expense.id, memberId: expense.paidByMemberId }
      );
    }
    if (!Number.isSafeInteger(expense.amountMinor) || expense.amountMinor <= 0) {
      throw new FinanceError(
        "INVALID_AMOUNT",
        `Expense "${expense.id}" has invalid amountMinor.`,
        { expenseId: expense.id, amountMinor: expense.amountMinor }
      );
    }

    paidByMember.set(
      expense.paidByMemberId,
      (paidByMember.get(expense.paidByMemberId) ?? 0) + expense.amountMinor
    );

    let splitSum = 0;
    for (const split of expense.splits) {
      if (!memberSet.has(split.memberId)) {
        throw new FinanceError(
          "UNKNOWN_MEMBER",
          `Expense "${expense.id}" split references unknown member "${split.memberId}".`,
          { expenseId: expense.id, memberId: split.memberId }
        );
      }
      if (!Number.isSafeInteger(split.shareMinor) || split.shareMinor <= 0) {
        throw new FinanceError(
          "INVALID_SHARE_AMOUNT",
          `Expense "${expense.id}" has invalid shareMinor for "${split.memberId}".`,
          { expenseId: expense.id, memberId: split.memberId }
        );
      }
      consumedByMember.set(
        split.memberId,
        (consumedByMember.get(split.memberId) ?? 0) + split.shareMinor
      );
      splitSum += split.shareMinor;
    }

    if (splitSum !== expense.amountMinor) {
      throw new FinanceError(
        "UNBALANCED_LEDGER",
        `Expense "${expense.id}" split sum (${splitSum}) does not equal amountMinor (${expense.amountMinor}).`,
        {
          expenseId: expense.id,
          expectedMinor: expense.amountMinor,
          actualMinor: splitSum,
        }
      );
    }
  }

  const balances: MemberBalance[] = members.map((member) => {
    const paidMinor = paidByMember.get(member.id) ?? 0;
    const consumedMinor = consumedByMember.get(member.id) ?? 0;
    return {
      memberId: member.id,
      name: member.name,
      paidMinor,
      consumedMinor,
      netMinor: paidMinor - consumedMinor,
    };
  });

  balances.sort((a, b) =>
    b.netMinor !== a.netMinor
      ? b.netMinor - a.netMinor
      : compareStringsAsc(a.memberId, b.memberId)
  );

  return balances;
}

interface HeapEntry {
  memberId: string;
  remaining: number;
}

function isHigherPriority(a: HeapEntry, b: HeapEntry): boolean {
  return (
    a.remaining > b.remaining ||
    (a.remaining === b.remaining && a.memberId < b.memberId)
  );
}

function siftDown(heap: HeapEntry[], startIdx: number): void {
  const len = heap.length;
  let idx = startIdx;
  while (true) {
    const left = idx * 2 + 1;
    if (left >= len) break;
    const right = left + 1;
    let best = left;
    if (right < len && isHigherPriority(heap[right], heap[left])) {
      best = right;
    }
    if (!isHigherPriority(heap[best], heap[idx])) break;
    const tmp = heap[idx];
    heap[idx] = heap[best];
    heap[best] = tmp;
    idx = best;
  }
}

function buildMaxHeap(entries: HeapEntry[]): HeapEntry[] {
  for (let i = Math.floor(entries.length / 2) - 1; i >= 0; i--) {
    siftDown(entries, i);
  }
  return entries;
}

function popMax(heap: HeapEntry[]): HeapEntry {
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    heap[0] = last;
    siftDown(heap, 0);
  }
  return top;
}

function settleSubsetGreedy(
  subset: Array<{ memberId: string; netMinor: number }>
): SettlementTransfer[] {
  const debtorEntries: HeapEntry[] = [];
  const creditorEntries: HeapEntry[] = [];

  for (const b of subset) {
    if (b.netMinor < 0) {
      debtorEntries.push({ memberId: b.memberId, remaining: -b.netMinor });
    } else if (b.netMinor > 0) {
      creditorEntries.push({ memberId: b.memberId, remaining: b.netMinor });
    }
  }

  const debtors = buildMaxHeap(debtorEntries);
  const creditors = buildMaxHeap(creditorEntries);
  const transfers: SettlementTransfer[] = [];

  while (debtors.length > 0 && creditors.length > 0) {
    const debtor = debtors[0];
    const creditor = creditors[0];
    const amountMinor = Math.min(debtor.remaining, creditor.remaining);

    transfers.push({
      fromMemberId: debtor.memberId,
      toMemberId: creditor.memberId,
      amountMinor,
    });

    debtor.remaining -= amountMinor;
    creditor.remaining -= amountMinor;

    if (debtor.remaining === 0) {
      popMax(debtors);
    } else {
      siftDown(debtors, 0);
    }

    if (creditor.remaining === 0) {
      popMax(creditors);
    } else {
      siftDown(creditors, 0);
    }
  }

  return transfers;
}

/**
 * Computes a deterministic debt simplification plan by pre-eliminating zero balances and
 * exact opposite pairs (+x / -x), then using exact zero-sum subset DP for R <= 14 unmatched
 * active members and O(R log R) heap greedy settlement for larger groups.
 * @complexity Time: O(M log M + 3^R) for R <= 14 unmatched active members, else O(M log M). Space: O(2^R) typed arrays for R <= 14, else O(M).
 */
export function simplifyDebts(
  balances: Array<{ memberId: string; netMinor: number }>
): SettlementTransfer[] {
  const seen = new Set<string>();
  let totalNet = 0;

  for (const entry of balances) {
    if (seen.has(entry.memberId)) {
      throw new FinanceError(
        "DUPLICATE_PARTICIPANT",
        `Duplicate member "${entry.memberId}" in balances.`,
        { memberId: entry.memberId }
      );
    }
    seen.add(entry.memberId);
    totalNet += entry.netMinor;
  }

  if (totalNet !== 0) {
    throw new FinanceError(
      "UNBALANCED_LEDGER",
      `Balances sum to ${totalNet} instead of 0.`,
      { totalNet }
    );
  }

  const active = balances
    .filter((b) => b.netMinor !== 0)
    .sort((a, b) => compareStringsAsc(a.memberId, b.memberId));

  if (active.length === 0) {
    return [];
  }

  // Pre-eliminate exact opposite (+x / -x) pairs in deterministic memberId order.
  const positiveQueues = new Map<number, number[]>();
  for (let i = 0; i < active.length; i++) {
    const val = active[i].netMinor;
    if (val > 0) {
      const queue = positiveQueues.get(val);
      if (queue) {
        queue.push(i);
      } else {
        positiveQueues.set(val, [i]);
      }
    }
  }

  const matched = new Uint8Array(active.length);
  const transfers: SettlementTransfer[] = [];

  for (let i = 0; i < active.length; i++) {
    const val = active[i].netMinor;
    if (val >= 0) continue;
    const queue = positiveQueues.get(-val);
    if (queue && queue.length > 0) {
      const credIdx = queue.shift()!;
      matched[i] = 1;
      matched[credIdx] = 1;
      transfers.push({
        fromMemberId: active[i].memberId,
        toMemberId: active[credIdx].memberId,
        amountMinor: -val,
      });
    }
  }

  const remaining: Array<{ memberId: string; netMinor: number }> = [];
  for (let i = 0; i < active.length; i++) {
    if (matched[i] === 0) {
      remaining.push(active[i]);
    }
  }

  const r = remaining.length;
  if (r > 0) {
    if (r <= EXACT_DP_MAX_ACTIVE) {
      const totalMasks = 1 << r;
      // Float64Array preserves exact integer precision up to 2^53 - 1 minor units.
      const subsetSum = new Float64Array(totalMasks);
      const dp = new Uint8Array(totalMasks);
      const choice = new Int32Array(totalMasks);

      for (let mask = 1; mask < totalMasks; mask++) {
        const lsb = mask & -mask;
        const bit = 31 - Math.clz32(lsb);
        subsetSum[mask] = subsetSum[mask ^ lsb] + remaining[bit].netMinor;
      }

      for (let mask = 1; mask < totalMasks; mask++) {
        if (subsetSum[mask] !== 0) continue;

        dp[mask] = 1;
        choice[mask] = mask;

        const lsb = mask & -mask;
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
          if ((sub & lsb) === 0 || subsetSum[sub] !== 0) continue;
          const rest = mask ^ sub;
          const cand = dp[sub] + dp[rest];
          if (cand > dp[mask] || (cand === dp[mask] && sub < choice[mask])) {
            dp[mask] = cand;
            choice[mask] = sub;
          }
        }
      }

      const emitFromMask = (mask: number): void => {
        const chosen = choice[mask];
        if (chosen === mask) {
          const subset: Array<{ memberId: string; netMinor: number }> = [];
          for (let i = 0; i < r; i++) {
            if ((mask & (1 << i)) !== 0) {
              subset.push(remaining[i]);
            }
          }
          transfers.push(...settleSubsetGreedy(subset));
          return;
        }
        emitFromMask(chosen);
        emitFromMask(mask ^ chosen);
      };

      emitFromMask(totalMasks - 1);
    } else {
      transfers.push(...settleSubsetGreedy(remaining));
    }
  }

  transfers.sort((a, b) => {
    const fromCmp = compareStringsAsc(a.fromMemberId, b.fromMemberId);
    if (fromCmp !== 0) return fromCmp;
    const toCmp = compareStringsAsc(a.toMemberId, b.toMemberId);
    if (toCmp !== 0) return toCmp;
    return b.amountMinor - a.amountMinor;
  });

  return transfers;
}

function formatDateInTimeZone(date: Date, timeZone: string): string {
  const parts = getYmdFormatter(timeZone).formatToParts(date);
  let year = "";
  let month = "";
  let day = "";
  for (const part of parts) {
    if (part.type === "year") year = part.value;
    else if (part.type === "month") month = part.value;
    else if (part.type === "day") day = part.value;
  }
  return `${year}-${month}-${day}`;
}

function enumerateCalendarDates(startYmd: string, endYmd: string): string[] {
  const [sy, sm, sd] = startYmd.split("-").map(Number);
  const [ey, em, ed] = endYmd.split("-").map(Number);

  let cursorMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  const dates: string[] = [];

  while (cursorMs <= endMs) {
    const d = new Date(cursorMs);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    dates.push(`${yyyy}-${mm}-${dd}`);
    cursorMs += 86_400_000;
  }

  return dates;
}

/**
 * Computes the complete deterministic trip analytics and settlement summary.
 * @complexity Time: O(E * P_avg + D + M log M + 3^R) (single-pass O(E + M + D) aggregation plus debt minimization). Space: O(M + D + 2^R).
 */
export function computeTripSummary(params: {
  members: MemberInput[];
  expenses: ExpenseInput[];
  startDate: string;
  endDate: string;
  timezone: string;
}): TripSummary {
  const { members, expenses, startDate, endDate, timezone } = params;

  const balances = computeBalances(members, expenses);
  const totalCostMinor = expenses.reduce((acc, e) => acc + e.amountMinor, 0);
  const averagePerMemberMinor =
    members.length === 0 ? 0 : Math.round(totalCostMinor / members.length);

  const paidVsConsumed = [...balances].sort((a, b) =>
    compareStringsAsc(a.memberId, b.memberId)
  );
  const settlements = simplifyDebts(balances);

  const categoryTotals = new Map<
    ExpenseCategory,
    { totalMinor: number; count: number }
  >();
  for (const cat of ALL_CATEGORIES) {
    categoryTotals.set(cat, { totalMinor: 0, count: 0 });
  }

  const dailyTotals = new Map<
    string,
    { totalMinor: number; onTripMinor: number; count: number }
  >();
  let minDate = startDate;
  let maxDate = endDate;

  for (const expense of expenses) {
    const catEntry = categoryTotals.get(expense.category);
    if (catEntry) {
      catEntry.totalMinor += expense.amountMinor;
      catEntry.count += 1;
    }

    const localDate = formatDateInTimeZone(expense.expenseAt, timezone);
    if (localDate < minDate) minDate = localDate;
    if (localDate > maxDate) maxDate = localDate;

    const existing = dailyTotals.get(localDate) ?? {
      totalMinor: 0,
      onTripMinor: 0,
      count: 0,
    };
    existing.totalMinor += expense.amountMinor;
    if (!expense.isUpfront) {
      existing.onTripMinor += expense.amountMinor;
    }
    existing.count += 1;
    dailyTotals.set(localDate, existing);
  }

  const categoryBreakdown: CategoryTotal[] = ALL_CATEGORIES.map((category) => {
    const entry = categoryTotals.get(category)!;
    const percentage =
      totalCostMinor === 0
        ? 0
        : Number(((entry.totalMinor / totalCostMinor) * 100).toFixed(2));
    return {
      category,
      totalMinor: entry.totalMinor,
      count: entry.count,
      percentage,
    };
  }).sort((a, b) =>
    b.totalMinor !== a.totalMinor
      ? b.totalMinor - a.totalMinor
      : compareStringsAsc(a.category, b.category)
  );

  const dailyTrend: DailySpendPoint[] = enumerateCalendarDates(
    minDate,
    maxDate
  ).map((date) => {
    const entry = dailyTotals.get(date);
    return {
      date,
      totalMinor: entry?.totalMinor ?? 0,
      onTripMinor: entry?.onTripMinor ?? 0,
      count: entry?.count ?? 0,
    };
  });

  return {
    totalCostMinor,
    averagePerMemberMinor,
    balances,
    categoryBreakdown,
    dailyTrend,
    paidVsConsumed,
    settlements,
  };
}
