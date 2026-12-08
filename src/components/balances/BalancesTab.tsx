"use client";

import { Scale } from "lucide-react";
import { SettlementCards } from "@/components/summary/SettlementCards";
import { Badge } from "@/components/ui/Badge";
import type {
  MemberRecord,
  TripRecord,
  TripSummary,
} from "@/lib/client/types";
import { formatMinorToDisplay } from "@/lib/finance/engine";

interface BalancesTabProps {
  trip: TripRecord;
  currentMember: MemberRecord;
  members: MemberRecord[];
  summary: TripSummary;
  expenseCount: number;
  onToast: (
    tone: "success" | "error" | "info" | "warning",
    text: string
  ) => void;
}

export function BalancesTab({
  trip,
  currentMember,
  members,
  summary,
  expenseCount,
  onToast,
}: BalancesTabProps) {
  const currency = trip.baseCurrency;
  const memberById = new Map(members.map((m) => [m.id, m]));

  if (expenseCount === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <Scale className="mx-auto h-9 w-9 text-slate-400" />
        <h2 className="mt-3 text-base font-bold text-slate-900">
          Balances appear once the first expense is added
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Add an expense in the Expenses tab to track who owes whom in real
          time.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            Live Member Balances
          </h2>
          <p className="text-xs text-slate-500">
            Net = Paid − Consumed. Positive is owed back; negative owes the
            group.
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
            Total Spend
          </p>
          <p className="font-mono text-base font-bold whitespace-nowrap text-slate-900 tabular-nums sm:text-lg">
            {formatMinorToDisplay(summary.totalCostMinor, currency)}
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {summary.balances.map((balance) => {
          const member = memberById.get(balance.memberId);
          const isMe = balance.memberId === currentMember.id;
          return (
            <div
              key={balance.memberId}
              className="flex min-w-0 flex-col gap-2 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{
                      backgroundColor: member?.avatarColor ?? "#64748B",
                    }}
                  />
                  <span className="truncate text-sm font-bold text-slate-900">
                    {balance.name}
                    {isMe ? " (You)" : ""}
                  </span>
                  {member?.leftAt ? <Badge tone="amber">Left</Badge> : null}
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs text-slate-500 tabular-nums">
                  <span className="whitespace-nowrap">
                    Paid {formatMinorToDisplay(balance.paidMinor, currency)}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="whitespace-nowrap">
                    Consumed{" "}
                    {formatMinorToDisplay(balance.consumedMinor, currency)}
                  </span>
                </p>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2">
                <Badge
                  tone={
                    balance.netMinor > 0
                      ? "emerald"
                      : balance.netMinor < 0
                        ? "rose"
                        : "neutral"
                  }
                >
                  <span className="font-mono text-sm font-bold whitespace-nowrap tabular-nums sm:text-base">
                    {balance.netMinor > 0 ? "+" : ""}
                    {formatMinorToDisplay(balance.netMinor, currency)}
                  </span>
                </Badge>
              </div>
            </div>
          );
        })}
      </div>

      <SettlementCards
        trip={trip}
        totalCostMinor={summary.totalCostMinor}
        settlements={summary.settlements}
        members={members}
        onToast={onToast}
      />
    </section>
  );
}
