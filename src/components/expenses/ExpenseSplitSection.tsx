"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { SPLIT_TYPES } from "@/lib/constants";
import { formatStopDateTime } from "@/lib/client/datetime";
import type { MemberRecord } from "@/lib/client/types";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import type { CurrencyCode, SplitType } from "@/lib/finance/types";

interface ExpenseSplitSectionProps {
  currency: CurrencyCode;
  currencySymbol: string;
  timezone: string;
  isAdmin: boolean;
  isUpfront: boolean;
  splitType: SplitType;
  onSplitTypeChange: (type: SplitType) => void;
  eligibleMembers: MemberRecord[];
  ineligibleMembers: MemberRecord[];
  memberById: Map<string, MemberRecord>;
  selectedIdSet: Set<string>;
  overriddenIds: string[];
  overriddenIdSet: Set<string>;
  exactInputs: Record<string, string>;
  equalPreviewMap: Map<string, number>;
  exactComputation: {
    remainingMinor: number;
    isBalanced: boolean;
  };
  expenseAtDate: Date;
  outsideExpanded: boolean;
  onToggleOutsideExpanded: () => void;
  onToggleEligibleMember: (memberId: string) => void;
  onToggleOverrideMember: (memberId: string) => void;
  onExactInputChange: (memberId: string, value: string) => void;
}

export function ExpenseSplitSection({
  currency,
  currencySymbol,
  timezone,
  isAdmin,
  isUpfront,
  splitType,
  onSplitTypeChange,
  eligibleMembers,
  ineligibleMembers,
  memberById,
  selectedIdSet,
  overriddenIds,
  overriddenIdSet,
  exactInputs,
  equalPreviewMap,
  exactComputation,
  expenseAtDate,
  outsideExpanded,
  onToggleOutsideExpanded,
  onToggleEligibleMember,
  onToggleOverrideMember,
  onExactInputChange,
}: ExpenseSplitSectionProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-slate-700">
          Split Among
        </span>
        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
          {SPLIT_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onSplitTypeChange(type)}
              className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] ${
                splitType === type
                  ? "bg-white text-indigo-700 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {type === "EQUAL" ? "Equal" : "Exact"}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        {eligibleMembers.map((m) => {
          const checked = selectedIdSet.has(m.id);
          const previewMinor = equalPreviewMap.get(m.id);

          if (splitType === "EQUAL") {
            return (
              <label
                key={m.id}
                className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2 transition-colors ${
                  checked
                    ? "border-indigo-200 bg-indigo-50/40"
                    : "border-slate-200 bg-white"
                }`}
              >
                <span className="flex min-w-0 flex-1 items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleEligibleMember(m.id)}
                    className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="truncate">{m.name}</span>
                </span>
                <span className="shrink-0 font-mono text-xs font-semibold whitespace-nowrap text-slate-700 tabular-nums">
                  {checked && previewMinor !== undefined
                    ? formatMinorToDisplay(previewMinor, currency)
                    : "—"}
                </span>
              </label>
            );
          }

          return (
            <div
              key={m.id}
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5"
            >
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">
                {m.name}
              </span>
              <div className="relative w-28 shrink-0 sm:w-32">
                <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono text-xs text-slate-400">
                  {currencySymbol}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={exactInputs[m.id] ?? ""}
                  onChange={(e) => onExactInputChange(m.id, e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50 py-1 pr-2.5 pl-7 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Overridden members included in Exact mode */}
      {!isUpfront && splitType === "EXACT" && overriddenIds.length > 0 ? (
        <div className="space-y-1.5">
          {overriddenIds.map((ovId) => {
            const m = memberById.get(ovId);
            if (!m) return null;
            return (
              <div
                key={m.id}
                className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 px-3.5 py-1.5"
              >
                <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm font-medium text-slate-800">
                  <span className="truncate">{m.name}</span>
                  <Badge tone="amber">Override</Badge>
                </span>
                <div className="relative w-28 shrink-0 sm:w-32">
                  <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono text-xs text-slate-400">
                    {currencySymbol}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={exactInputs[m.id] ?? ""}
                    onChange={(e) => onExactInputChange(m.id, e.target.value)}
                    className="min-h-[36px] w-full rounded-lg border border-amber-300 bg-white py-1 pr-2.5 pl-7 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {splitType === "EXACT" ? (
        <div
          className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            exactComputation.isBalanced
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span>Exact Split Balance</span>
          <span className="font-mono tabular-nums">
            Remaining:{" "}
            {formatMinorToDisplay(exactComputation.remainingMinor, currency)}
          </span>
        </div>
      ) : null}

      {/* Collapsed Outside Trip Dates Section */}
      {!isUpfront && ineligibleMembers.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/80">
          <button
            type="button"
            onClick={onToggleOutsideExpanded}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {outsideExpanded ? (
                <ChevronDown className="h-4 w-4 shrink-0" />
              ) : (
                <ChevronRight className="h-4 w-4 shrink-0" />
              )}
              <span>
                Outside trip dates at this time ({ineligibleMembers.length})
              </span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-[11px] font-normal text-slate-500">
              {isAdmin ? "Admin override" : "Excluded"}
            </span>
          </button>

          {outsideExpanded ? (
            <div className="space-y-1.5 border-t border-slate-200 p-2.5">
              {ineligibleMembers.map((m) => {
                const isOverridden = overriddenIdSet.has(m.id);
                const joinedBeforeExpense =
                  expenseAtDate.getTime() < new Date(m.joinedAt).getTime();
                const reasonLabel = joinedBeforeExpense
                  ? `Joined ${formatStopDateTime(m.joinedAt, timezone)}`
                  : `Left ${formatStopDateTime(m.leftAt, timezone)}`;
                const previewMinor = equalPreviewMap.get(m.id);

                return (
                  <div
                    key={m.id}
                    className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-800">
                          {m.name}
                        </span>
                        <Badge tone="neutral">{reasonLabel}</Badge>
                        {isOverridden ? (
                          <Badge tone="amber">Override</Badge>
                        ) : null}
                      </div>
                      {isOverridden &&
                      splitType === "EQUAL" &&
                      previewMinor !== undefined ? (
                        <p className="mt-0.5 font-mono text-[11px] font-semibold whitespace-nowrap text-amber-700 tabular-nums">
                          Share: {formatMinorToDisplay(previewMinor, currency)}
                        </p>
                      ) : null}
                    </div>

                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => onToggleOverrideMember(m.id)}
                        className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-colors sm:min-h-[36px] ${
                          isOverridden
                            ? "border-amber-300 bg-amber-50 text-amber-800"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        {isOverridden
                          ? "Included (Override)"
                          : "Override & Include"}
                      </button>
                    ) : (
                      <span
                        title="Only Trip Admins can include members outside their trip dates"
                        className="text-[11px] font-medium text-slate-400"
                      >
                        Admin only
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
