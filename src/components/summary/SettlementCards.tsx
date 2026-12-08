"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Pencil,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { MemberRecord, TripRecord } from "@/lib/client/types";
import {
  getTripUpiMap,
  isValidUpiId,
  setMemberUpiId,
} from "@/lib/client/upi";
import {
  formatSingleSettlementCopy,
  formatWhatsAppSettlement,
} from "@/lib/export";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import type { SettlementTransfer } from "@/lib/finance/types";

interface SettlementCardsProps {
  trip: TripRecord;
  totalCostMinor: number;
  settlements: SettlementTransfer[];
  members: MemberRecord[];
  upiMap?: Record<string, string>;
  onSaveUpi?: (memberId: string, upiId: string) => Record<string, string>;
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
  upiMap,
  onSaveUpi,
  onToast,
}: SettlementCardsProps) {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localUpiMap, setLocalUpiMap] = useState<Record<string, string>>({});
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);
  const [draftUpi, setDraftUpi] = useState("");
  const [upiError, setUpiError] = useState("");

  useEffect(() => {
    if (upiMap === undefined) {
      setLocalUpiMap(getTripUpiMap(trip.id));
    }
  }, [trip.id, upiMap]);

  const effectiveUpiMap = upiMap ?? localUpiMap;
  const memberById = new Map(members.map((m) => [m.id, m]));
  const currency = trip.baseCurrency;

  function persistRecipientUpi(memberId: string, rawUpi: string) {
    if (onSaveUpi) {
      return onSaveUpi(memberId, rawUpi);
    }
    const updated = setMemberUpiId(trip.id, memberId, rawUpi);
    setLocalUpiMap(updated);
    return updated;
  }

  function startInlineUpiEdit(rowKey: string, existingUpi: string) {
    setEditingRowKey(rowKey);
    setDraftUpi(existingUpi);
    setUpiError("");
  }

  function handleSaveRecipientUpi(
    event: FormEvent,
    tx: SettlementTransfer,
    toName: string
  ) {
    event.preventDefault();
    const trimmed = draftUpi.trim();
    if (trimmed && !isValidUpiId(trimmed)) {
      setUpiError("Enter a valid UPI ID (e.g. name@okaxis).");
      return;
    }
    setUpiError("");
    persistRecipientUpi(tx.toMemberId, trimmed);
    setEditingRowKey(null);
    onToast?.(
      "success",
      trimmed
        ? `Saved ${toName}'s UPI ID.`
        : `Cleared ${toName}'s UPI ID.`
    );
  }

  async function handleCopyText(key: string, text: string, successToast: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast?.("success", successToast);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      onToast?.("error", "Clipboard access unavailable.");
    }
  }

  async function handleCopySummary() {
    const text = formatWhatsAppSettlement({
      trip,
      totalCostMinor,
      settlements,
      members,
      upiIds: effectiveUpiMap,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      onToast?.(
        "success",
        "WhatsApp settlement summary copied to clipboard."
      );
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      onToast?.("error", "Clipboard access unavailable.");
    }
  }

  return (
    <div className="print-avoid-break min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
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
            className="no-print shrink-0"
          >
            {copiedSummary ? (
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
            const fromName = fromMember?.name ?? tx.fromMemberId;
            const toName = toMember?.name ?? tx.toMemberId;
            const rowKey = `${tx.fromMemberId}->${tx.toMemberId}`;
            const savedUpi =
              currency === "INR" ? (effectiveUpiMap[tx.toMemberId] ?? "") : "";
            const isEditing = editingRowKey === rowKey;
            const settlementCopyText = formatSingleSettlementCopy({
              fromName,
              toName,
              amountMinor: tx.amountMinor,
              currency,
              tripName: trip.name,
              upiId: savedUpi || undefined,
            });
            const settlementCopied = copiedKey === `settlement:${rowKey}`;
            const upiCopied = copiedKey === `upi:${rowKey}`;

            return (
              <div
                key={rowKey}
                className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 sm:px-4"
              >
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900 sm:gap-2">
                    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: fromMember?.avatarColor ?? "#64748B",
                        }}
                      />
                      <span className="truncate">{fromName}</span>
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

                  <span className="shrink-0 rounded-xl bg-indigo-50 px-2.5 py-1 font-mono text-xs font-bold whitespace-nowrap text-indigo-700 tabular-nums sm:px-3 sm:text-sm">
                    {formatMinorToDisplay(tx.amountMinor, currency)}
                  </span>
                </div>

                <div className="no-print mt-2.5 space-y-2 border-t border-slate-200/80 pt-2.5">
                  {currency === "INR" && isEditing ? (
                    <form
                      onSubmit={(e) => handleSaveRecipientUpi(e, tx, toName)}
                      className="w-full min-w-0 space-y-2"
                    >
                      <label className="block text-xs font-semibold text-slate-700">
                        {toName}&apos;s UPI ID (copyable reference)
                      </label>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          aria-label={`${toName}'s UPI ID`}
                          placeholder="e.g. name@okaxis"
                          value={draftUpi}
                          onChange={(e) => {
                            setDraftUpi(e.target.value);
                            if (upiError) setUpiError("");
                          }}
                          autoFocus
                          className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
                        />
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="submit"
                            className="min-h-[44px] flex-1 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold whitespace-nowrap text-white hover:bg-indigo-700 sm:flex-initial"
                          >
                            Save UPI ID
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRowKey(null);
                              setUpiError("");
                            }}
                            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                      {upiError ? (
                        <p className="text-xs font-medium text-rose-600">
                          {upiError}
                        </p>
                      ) : null}
                    </form>
                  ) : null}

                  {currency === "INR" && !isEditing && savedUpi ? (
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span className="min-w-0 font-mono break-words text-slate-700">
                        UPI: {savedUpi}
                      </span>
                      <button
                        type="button"
                        onClick={() => startInlineUpiEdit(rowKey, savedUpi)}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                    </div>
                  ) : null}

                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          `settlement:${rowKey}`,
                          settlementCopyText,
                          `Copied settlement for ${fromName} → ${toName}.`
                        )
                      }
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                        settlementCopied
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {settlementCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Settlement
                        </>
                      )}
                    </button>

                    {currency === "INR" && savedUpi ? (
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(
                            `upi:${rowKey}`,
                            savedUpi,
                            `Copied ${toName}'s UPI ID (${savedUpi}).`
                          )
                        }
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap transition-colors ${
                          upiCopied
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-indigo-200 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100/70"
                        }`}
                      >
                        {upiCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy UPI ID
                          </>
                        )}
                      </button>
                    ) : null}

                    {currency === "INR" && !savedUpi && !isEditing ? (
                      <button
                        type="button"
                        onClick={() => startInlineUpiEdit(rowKey, "")}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold whitespace-nowrap text-slate-600 hover:bg-slate-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add {toName}&apos;s UPI ID
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
