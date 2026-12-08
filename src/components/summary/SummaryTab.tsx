"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import {
  BarChart3,
  CheckCircle2,
  Download,
  Lock,
  Printer,
  Unlock,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { ClientApiError, closeTrip, reopenTrip } from "@/lib/client/api";
import { formatStopDateTime } from "@/lib/client/datetime";
import type {
  ExpenseRecord,
  MemberRecord,
  TripRecord,
  TripSummary,
} from "@/lib/client/types";
import { downloadExpensesCsv } from "@/lib/export";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import { SettlementCards } from "./SettlementCards";

const CategoryChart = dynamic(
  () => import("./CategoryChart").then((m) => m.CategoryChart),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-2xl" /> }
);

const DailyTrendChart = dynamic(
  () => import("./DailyTrendChart").then((m) => m.DailyTrendChart),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-2xl" /> }
);

const PaidVsConsumedChart = dynamic(
  () => import("./PaidVsConsumedChart").then((m) => m.PaidVsConsumedChart),
  { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-2xl" /> }
);

interface SummaryTabProps {
  trip: TripRecord;
  currentMember: MemberRecord;
  members: MemberRecord[];
  expenses: ExpenseRecord[];
  summary: TripSummary;
  onRefresh: () => Promise<void>;
  onToast: (
    tone: "success" | "error" | "info" | "warning",
    text: string
  ) => void;
}

export function SummaryTab({
  trip,
  currentMember,
  members,
  expenses,
  summary,
  onRefresh,
  onToast,
}: SummaryTabProps) {
  const [busy, setBusy] = useState(false);
  const isAdmin = currentMember.role === "ADMIN";
  const isClosed = trip.status === "CLOSED";
  const currency = trip.baseCurrency;
  const expenseCount = expenses.length;

  const handleCloseTrip = useCallback(async () => {
    setBusy(true);
    try {
      await closeTrip(trip.id, trip.version);
      await onRefresh();
      onToast("success", "Trip closed! Final settlement report locked.");
    } catch (err) {
      if (err instanceof ClientApiError && err.code === "VERSION_CONFLICT") {
        onToast(
          "warning",
          "Updated by another member — showing latest version"
        );
        await onRefresh();
      } else {
        onToast(
          "error",
          err instanceof Error ? err.message : "Failed to close trip."
        );
      }
    } finally {
      setBusy(false);
    }
  }, [onRefresh, onToast, trip.id, trip.version]);

  const handleReopenTrip = useCallback(async () => {
    setBusy(true);
    try {
      await reopenTrip(trip.id, trip.version);
      await onRefresh();
      onToast("info", "Trip reopened for edits.");
    } catch (err) {
      if (err instanceof ClientApiError && err.code === "VERSION_CONFLICT") {
        onToast(
          "warning",
          "Updated by another member — showing latest version"
        );
        await onRefresh();
      } else {
        onToast(
          "error",
          err instanceof Error ? err.message : "Failed to reopen trip."
        );
      }
    } finally {
      setBusy(false);
    }
  }, [onRefresh, onToast, trip.id, trip.version]);

  return (
    <section className="space-y-4">
      <div className="hidden border-b border-slate-300 pb-3 print:block">
        <h1 className="text-xl font-bold text-slate-900">
          {trip.name} — Settlement &amp; Expense Report
        </h1>
        <p className="text-xs text-slate-600">
          {trip.origin} → {trip.destination} • {trip.startDate} to{" "}
          {trip.endDate} • Currency: {trip.baseCurrency} • Status: {trip.status}
        </p>
      </div>

      {/* Status Banner + Export / Print / Admin Close Controls */}
      <div
        className={`flex flex-col gap-3 rounded-2xl border p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between ${
          isClosed
            ? "border-emerald-200 bg-emerald-50/70"
            : "border-indigo-200 bg-indigo-50/60"
        }`}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {isClosed ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <BarChart3 className="h-5 w-5 text-indigo-600" />
            )}
            <h2 className="text-base font-bold text-slate-900">
              {isClosed
                ? "Final Trip Settlement Report"
                : "Live Preview (Trip Open)"}
            </h2>
            <Badge tone={isClosed ? "emerald" : "indigo"}>
              {isClosed ? "FINALIZED" : "OPEN"}
            </Badge>
          </div>
          <p className="text-xs text-slate-600">
            {isClosed
              ? `Closed ${trip.closedAt ? formatStopDateTime(trip.closedAt, trip.timezone) : ""}. All expense, route, and member edits are locked.`
              : "Expenses and route stops can still be added. Close the trip when ready to lock the final settlement."}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {expenseCount > 0 ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  downloadExpensesCsv({ trip, expenses, members });
                  onToast("success", "Exported expenses CSV.");
                }}
              >
                <Download className="h-4 w-4" />
                Export Expenses CSV
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                Print / Save PDF Report
              </Button>
            </>
          ) : null}

          {isAdmin ? (
            isClosed ? (
              <Button
                variant="secondary"
                size="sm"
                disabled={busy}
                onClick={() => void handleReopenTrip()}
              >
                <Unlock className="h-4 w-4" />
                {busy ? "Reopening..." : "Reopen Trip"}
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                disabled={busy}
                onClick={() => void handleCloseTrip()}
              >
                <Lock className="h-4 w-4" />
                {busy ? "Closing..." : "Close Trip"}
              </Button>
            )
          ) : null}
        </div>
      </div>

      {expenseCount === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <BarChart3 className="mx-auto h-9 w-9 text-slate-400" />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            Log at least one expense to generate analytics &amp; settlement
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Once expenses are logged, category breakdown, daily trend, paid vs.
            consumed, and simplified settlement transfers appear here.
          </p>
        </div>
      ) : (
        <>
          {/* KPI Row */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="col-span-2 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:col-span-1">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Total Trip Cost
              </p>
              <p className="mt-1 font-mono text-xl font-bold break-all text-slate-900 tabular-nums sm:text-2xl sm:break-normal">
                {formatMinorToDisplay(summary.totalCostMinor, currency)}
              </p>
            </div>
            <div className="col-span-2 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:col-span-1">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Per-Member Avg
              </p>
              <p className="mt-1 font-mono text-xl font-bold break-all text-slate-900 tabular-nums sm:text-2xl sm:break-normal">
                {formatMinorToDisplay(summary.averagePerMemberMinor, currency)}
              </p>
            </div>
            <div className="col-span-1 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Expenses Logged
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums sm:text-2xl">
                {expenseCount}
              </p>
            </div>
            <div className="col-span-1 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Transfers Needed
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-indigo-700 tabular-nums sm:text-2xl">
                {summary.settlements.length}
              </p>
            </div>
          </div>

          <SettlementCards
            trip={trip}
            totalCostMinor={summary.totalCostMinor}
            settlements={summary.settlements}
            members={members}
            onToast={onToast}
          />

          <CategoryChart
            categories={summary.categoryBreakdown}
            currency={currency}
          />

          <DailyTrendChart
            dailyTrend={summary.dailyTrend}
            currency={currency}
            timezone={trip.timezone}
          />

          <PaidVsConsumedChart
            paidVsConsumed={summary.paidVsConsumed}
            currency={currency}
          />
        </>
      )}
    </section>
  );
}
