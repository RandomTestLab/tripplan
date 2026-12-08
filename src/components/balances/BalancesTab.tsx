"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, Scale, Smartphone } from "lucide-react";
import { SettlementCards } from "@/components/summary/SettlementCards";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type {
  MemberRecord,
  TripRecord,
  TripSummary,
} from "@/lib/client/types";
import {
  getTripUpiMap,
  isValidUpiId,
  setMemberUpiId,
} from "@/lib/client/upi";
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
  const memberById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const [upiMap, setUpiMap] = useState<Record<string, string>>({});
  const [myUpiInput, setMyUpiInput] = useState("");
  const [myUpiError, setMyUpiError] = useState("");
  const [myUpiSaved, setMyUpiSaved] = useState(false);

  useEffect(() => {
    const loaded = getTripUpiMap(trip.id);
    setUpiMap(loaded);
    setMyUpiInput(loaded[currentMember.id] ?? "");
    setMyUpiError("");
    setMyUpiSaved(false);
  }, [trip.id, currentMember.id]);

  const handleSaveMemberUpi = useCallback(
    (memberId: string, rawUpi: string) => {
      const next = setMemberUpiId(trip.id, memberId, rawUpi);
      setUpiMap(next);
      if (memberId === currentMember.id) {
        setMyUpiInput(next[memberId] ?? "");
      }
      return next;
    },
    [currentMember.id, trip.id]
  );

  const handleSubmitMyUpi = useCallback(
    (event: FormEvent) => {
      event.preventDefault();
      const trimmed = myUpiInput.trim();
      if (trimmed && !isValidUpiId(trimmed)) {
        setMyUpiError("Enter a valid UPI ID (e.g. aarav@okaxis).");
        setMyUpiSaved(false);
        return;
      }
      setMyUpiError("");
      const next = handleSaveMemberUpi(currentMember.id, trimmed);
      setMyUpiSaved(Boolean(next[currentMember.id]));
      onToast(
        "success",
        next[currentMember.id]
          ? `Saved ${currentMember.name}'s UPI ID.`
          : `Cleared ${currentMember.name}'s UPI ID.`
      );
    },
    [currentMember.id, currentMember.name, handleSaveMemberUpi, myUpiInput, onToast]
  );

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

      {currency === "INR" ? (
        <form
          onSubmit={handleSubmitMyUpi}
          className="no-print min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Smartphone className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900">
                  My UPI Payment Details
                </h3>
                <p className="text-xs text-slate-500">
                  Saved on this device as a copyable reference for{" "}
                  {currentMember.name}.
                </p>
              </div>
            </div>
            {myUpiSaved || upiMap[currentMember.id] ? (
              <Badge tone="emerald">
                <Check className="h-3 w-3" />
                Saved
              </Badge>
            ) : null}
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              aria-label="My UPI ID"
              placeholder="e.g. aarav@okaxis"
              value={myUpiInput}
              onChange={(e) => {
                setMyUpiInput(e.target.value);
                if (myUpiError) setMyUpiError("");
                if (myUpiSaved) setMyUpiSaved(false);
              }}
              className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
            />
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              className="w-full shrink-0 sm:w-auto"
            >
              Save UPI ID
            </Button>
          </div>

          {myUpiError ? (
            <p className="mt-2 text-xs font-medium text-rose-600">
              {myUpiError}
            </p>
          ) : null}
        </form>
      ) : null}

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
        upiMap={upiMap}
        onSaveUpi={handleSaveMemberUpi}
        onToast={onToast}
      />
    </section>
  );
}
