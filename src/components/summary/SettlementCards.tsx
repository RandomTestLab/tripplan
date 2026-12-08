"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { MemberRecord, TripRecord } from "@/lib/client/types";
import { buildUpiDeepLink, formatWhatsAppSettlement } from "@/lib/export";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import type { SettlementTransfer } from "@/lib/finance/types";

interface SettlementCardsProps {
  trip: TripRecord;
  totalCostMinor: number;
  settlements: SettlementTransfer[];
  members: MemberRecord[];
  onToast?: (
    tone: "success" | "error" | "info" | "warning",
    text: string
  ) => void;
}

export function SettlementCards({
  trip,
  totalCostMinor,
  settlements,
  members,
  onToast,
}: SettlementCardsProps) {
  const [copied, setCopied] = useState(false);
  const memberById = new Map(members.map((m) => [m.id, m]));
  const currency = trip.baseCurrency;

  async function handleCopySummary() {
    const text = formatWhatsAppSettlement({
      trip,
      totalCostMinor,
      settlements,
      members,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onToast?.(
        "success",
        "WhatsApp settlement summary copied to clipboard."
      );
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast?.("error", "Clipboard access unavailable.");
    }
  }

  return (
    <div className="print-avoid-break min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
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
            onClick={() => void handleCopySummary()}
            className="no-print"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied Summary
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Settlement Summary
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
            const toName = toMember?.name ?? tx.toMemberId;
            const upiUrl =
              currency === "INR"
                ? buildUpiDeepLink({
                    payeeName: toName,
                    amountMinor: tx.amountMinor,
                    tripName: trip.name,
                  })
                : null;

            return (
              <div
                key={`${tx.fromMemberId}->${tx.toMemberId}`}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 sm:gap-3 sm:px-4"
              >
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900 sm:gap-2">
                  <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: fromMember?.avatarColor ?? "#64748B",
                      }}
                    />
                    <span className="truncate">
                      {fromMember?.name ?? tx.fromMemberId}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-indigo-600" />
                  <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: toMember?.avatarColor ?? "#64748B",
                      }}
                    />
                    <span className="truncate">{toName}</span>
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {upiUrl ? (
                    <a
                      href={upiUrl}
                      className="no-print inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold whitespace-nowrap text-emerald-700 hover:bg-emerald-100"
                    >
                      UPI
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                  <span className="rounded-xl bg-indigo-50 px-2.5 py-1 font-mono text-xs font-bold whitespace-nowrap text-indigo-700 tabular-nums sm:px-3 sm:text-sm">
                    {formatMinorToDisplay(tx.amountMinor, currency)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
