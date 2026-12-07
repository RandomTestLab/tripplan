"use client";

import { useState } from "react";
import { ArrowRight, Check, CheckCircle2, Copy } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { MemberRecord } from "@/lib/client/types";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import type { CurrencyCode, SettlementTransfer } from "@/lib/finance/types";

interface SettlementCardsProps {
  tripName: string;
  currency: CurrencyCode;
  settlements: SettlementTransfer[];
  members: MemberRecord[];
  onToast?: (
    tone: "success" | "error" | "info" | "warning",
    text: string
  ) => void;
}

export function SettlementCards({
  tripName,
  currency,
  settlements,
  members,
  onToast,
}: SettlementCardsProps) {
  const [copied, setCopied] = useState(false);
  const memberById = new Map(members.map((m) => [m.id, m]));

  async function handleCopyText() {
    const lines = [
      `${tripName} — Settlement Plan`,
      ...settlements.map((tx, idx) => {
        const fromName = memberById.get(tx.fromMemberId)?.name ?? tx.fromMemberId;
        const toName = memberById.get(tx.toMemberId)?.name ?? tx.toMemberId;
        return `${idx + 1}. ${fromName} → ${toName}: ${formatMinorToDisplay(tx.amountMinor, currency)}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      onToast?.("success", "Settlement plan copied to clipboard.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.("error", "Clipboard access unavailable.");
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Minimized Settlement Plan
          </h3>
          <p className="text-xs text-slate-500">
            {settlements.length === 0
              ? "Everyone is completely even."
              : `${settlements.length} transfer${settlements.length === 1 ? "" : "s"} settle all group balances to zero.`}
          </p>
        </div>

        {settlements.length > 0 ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleCopyText()}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Settlement Text
              </>
            )}
          </Button>
        ) : null}
      </div>

      {settlements.length === 0 ? (
        <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          All balances are settled — 0 transfers needed.
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {settlements.map((tx) => {
            const fromMember = memberById.get(tx.fromMemberId);
            const toMember = memberById.get(tx.toMemberId);
            return (
              <div
                key={`${tx.fromMemberId}->${tx.toMemberId}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-900">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: fromMember?.avatarColor ?? "#64748B",
                      }}
                    />
                    {fromMember?.name ?? tx.fromMemberId}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-indigo-600" />
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: toMember?.avatarColor ?? "#64748B",
                      }}
                    />
                    {toMember?.name ?? tx.toMemberId}
                  </span>
                </div>

                <span className="rounded-xl bg-indigo-50 px-3 py-1 font-mono text-sm font-bold text-indigo-700 tabular-nums">
                  {formatMinorToDisplay(tx.amountMinor, currency)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
