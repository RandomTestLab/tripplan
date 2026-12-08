"use client";

import { Download, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import type { CurrencyCode } from "@/lib/finance/types";

interface BalanceSummaryCardProps {
  netMinor: number;
  paidMinor: number;
  totalCostMinor: number;
  currency: CurrencyCode;
  hasExpenses: boolean;
  canCreate: boolean;
  onExportCsv: () => void;
  onCreateExpense: () => void;
}

export function BalanceSummaryCard({
  netMinor,
  paidMinor,
  totalCostMinor,
  currency,
  hasExpenses,
  canCreate,
  onExportCsv,
  onCreateExpense,
}: BalanceSummaryCardProps) {
  const netPrefix = netMinor > 0 ? "+" : "";
  const netToneClass =
    netMinor > 0
      ? "text-emerald-600"
      : netMinor < 0
        ? "text-rose-600"
        : "text-slate-800";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      {/* Mobile stacked card (<768px) */}
      <div className="md:hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Your Net Balance
          </span>
          <span
            className={`shrink-0 whitespace-nowrap font-mono text-xl font-bold tabular-nums ${netToneClass}`}
          >
            {netPrefix}
            {formatMinorToDisplay(netMinor, currency)}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl bg-slate-50 px-3.5 py-2.5 sm:block sm:px-3 sm:py-2">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              You Paid
            </p>
            <p className="shrink-0 font-mono text-sm font-semibold whitespace-nowrap text-slate-900 tabular-nums sm:mt-0.5 sm:text-base">
              {formatMinorToDisplay(paidMinor, currency)}
            </p>
          </div>
          <div className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl bg-slate-50 px-3.5 py-2.5 sm:block sm:px-3 sm:py-2">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              Total Trip Spend
            </p>
            <p className="shrink-0 font-mono text-sm font-semibold whitespace-nowrap text-slate-900 tabular-nums sm:mt-0.5 sm:text-base">
              {formatMinorToDisplay(totalCostMinor, currency)}
            </p>
          </div>
        </div>
      </div>

      {/* Desktop balance strip (>=768px) */}
      <div className="hidden md:flex md:items-center md:justify-between md:gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Your Net Balance
          </p>
          <p
            className={`mt-0.5 whitespace-nowrap font-mono text-xl font-bold tabular-nums ${netToneClass}`}
          >
            {netPrefix}
            {formatMinorToDisplay(netMinor, currency)}
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Total Trip Spend
            </p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-lg font-bold text-slate-900 tabular-nums">
              {formatMinorToDisplay(totalCostMinor, currency)}
            </p>
          </div>
          {hasExpenses ? (
            <Button variant="secondary" size="sm" onClick={onExportCsv}>
              <Download className="h-4 w-4" />
              CSV
            </Button>
          ) : null}
          {canCreate ? (
            <Button variant="primary" size="sm" onClick={onCreateExpense}>
              <Plus className="h-4 w-4" />
              Add Expense
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
