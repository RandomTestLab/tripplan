"use client";

import { memo, useState } from "react";
import {
  BedDouble,
  Car,
  ChevronDown,
  ChevronUp,
  Compass,
  Package,
  Pencil,
  ShoppingBag,
  Trash2,
  Utensils,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { formatStopDateTime } from "@/lib/client/datetime";
import type { ExpenseRecord, MemberRecord } from "@/lib/client/types";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import type { CurrencyCode, ExpenseCategory } from "@/lib/finance/types";

export const CATEGORY_META: Record<
  ExpenseCategory,
  { label: string; icon: typeof Utensils; colorClass: string }
> = {
  stay: {
    label: "Stay",
    icon: BedDouble,
    colorClass: "bg-indigo-50 text-indigo-600 border-indigo-200",
  },
  food: {
    label: "Food",
    icon: Utensils,
    colorClass: "bg-amber-50 text-amber-600 border-amber-200",
  },
  transport: {
    label: "Transport",
    icon: Car,
    colorClass: "bg-sky-50 text-sky-600 border-sky-200",
  },
  activities: {
    label: "Activities",
    icon: Compass,
    colorClass: "bg-emerald-50 text-emerald-600 border-emerald-200",
  },
  shopping: {
    label: "Shopping",
    icon: ShoppingBag,
    colorClass: "bg-pink-50 text-pink-600 border-pink-200",
  },
  other: {
    label: "Other",
    icon: Package,
    colorClass: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

interface ExpenseCardProps {
  expense: ExpenseRecord;
  currency: CurrencyCode;
  timezone: string;
  memberNameById: Map<string, string>;
  canMutate: boolean;
  busy: boolean;
  onEdit: (expense: ExpenseRecord) => void;
  onDelete: (expense: ExpenseRecord) => void;
}

export const ExpenseCard = memo(function ExpenseCard({
  expense,
  currency,
  timezone,
  memberNameById,
  canMutate,
  busy,
  onEdit,
  onDelete,
}: ExpenseCardProps) {
  const [expanded, setExpanded] = useState(false);

  const cat = CATEGORY_META[expense.category] ?? CATEGORY_META.other;
  const Icon = cat.icon;
  const hasOverride = expense.splits.some((s) => s.isOverride);
  const payerName = memberNameById.get(expense.paidByMemberId) ?? "Member";
  const timeText = formatStopDateTime(expense.expenseAt, timezone);
  const hasManySplits = expense.splits.length > 3;
  const showSplits = !hasManySplits || expanded;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      {/* Row 1: Category Icon + Title left, Amount right */}
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${cat.colorClass}`}
        >
          <Icon className="h-4 w-4" />
        </div>
        <h3 className="min-w-0 flex-1 text-sm leading-snug font-medium break-words text-slate-900">
          {expense.title}
        </h3>
        <span className="shrink-0 text-right font-mono text-base font-semibold whitespace-nowrap text-slate-900 tabular-nums">
          {formatMinorToDisplay(expense.amountMinor, currency)}
        </span>
      </div>

      {/* Row 2: Metadata line */}
      <p className="mt-1.5 text-xs text-slate-500">
        Paid by <strong className="font-semibold text-slate-700">{payerName}</strong> •{" "}
        {timeText}
      </p>

      {/* Row 3: Dedicated Badges row */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge tone="neutral">{cat.label}</Badge>
        <Badge tone="neutral">
          {expense.splitType === "EQUAL" ? "Equal" : "Exact"} ({expense.splits.length})
        </Badge>
        {expense.isUpfront ? <Badge tone="indigo">Upfront</Badge> : null}
        {hasOverride ? <Badge tone="amber">Override</Badge> : null}
      </div>

      {/* Row 4: Split Breakdown & Actions */}
      <div className="mt-3 border-t border-slate-100 pt-2.5">
        {showSplits ? (
          <div className="space-y-2">
            {expense.notes ? (
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs break-words text-slate-600">
                {expense.notes}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-1.5">
              {expense.splits.map((split) => (
                <div
                  key={split.memberId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-1 text-xs"
                >
                  <span className="font-medium text-slate-700">
                    {memberNameById.get(split.memberId) ?? split.memberId}
                  </span>
                  {split.isOverride ? (
                    <Badge tone="amber">Override</Badge>
                  ) : null}
                  <span className="font-mono font-semibold whitespace-nowrap text-slate-900 tabular-nums">
                    {formatMinorToDisplay(split.shareMinor, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {hasManySplits || canMutate ? (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 ${
              showSplits ? "mt-2.5" : ""
            }`}
          >
            {hasManySplits ? (
              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 hover:text-indigo-800"
              >
                {expanded ? (
                  <>
                    Hide splits <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    View splits ({expense.splits.length}){" "}
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            ) : (
              <span />
            )}

            {canMutate ? (
              <div className="ml-auto flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onEdit(expense)}
                  aria-label={`Edit ${expense.title}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-40"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onDelete(expense)}
                  aria-label={`Delete ${expense.title}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-rose-600 hover:border-rose-300 hover:bg-rose-50 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
});

export function buildMemberNameMap(
  members: MemberRecord[]
): Map<string, string> {
  return new Map(members.map((m) => [m.id, m.name]));
}
