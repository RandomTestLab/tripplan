"use client";

import { useState } from "react";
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
  onEdit: () => void;
  onDelete: () => void;
}

export function ExpenseCard({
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

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${cat.colorClass}`}
          >
            <Icon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="truncate text-sm font-bold text-slate-900">
                {expense.title}
              </h3>
              {expense.isUpfront ? (
                <Badge tone="indigo">Upfront</Badge>
              ) : null}
              {hasOverride ? <Badge tone="amber">Override</Badge> : null}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Paid by <strong className="text-slate-700">{payerName}</strong> •{" "}
              {timeText} • {expense.splitType === "EQUAL" ? "Equal" : "Exact"} (
              {expense.splits.length})
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
            {formatMinorToDisplay(expense.amountMinor, currency)}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-[32px] items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800"
          >
            {expanded ? (
              <>
                Hide splits <ChevronUp className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                View splits <ChevronDown className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
          {expense.notes ? (
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {expense.notes}
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {expense.splits.map((split) => (
              <div
                key={split.memberId}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-1.5 text-xs"
              >
                <span className="flex items-center gap-1.5 font-medium text-slate-700">
                  {memberNameById.get(split.memberId) ?? split.memberId}
                  {split.isOverride ? (
                    <Badge tone="amber">Override</Badge>
                  ) : null}
                </span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatMinorToDisplay(split.shareMinor, currency)}
                </span>
              </div>
            ))}
          </div>

          {canMutate ? (
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={onEdit}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-40"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onDelete}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-rose-600 hover:border-rose-300 hover:bg-rose-50 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function buildMemberNameMap(
  members: MemberRecord[]
): Map<string, string> {
  return new Map(members.map((m) => [m.id, m.name]));
}
