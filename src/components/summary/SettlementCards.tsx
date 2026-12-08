"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, CheckCircle2, Copy } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useCopyFeedback } from "@/hooks/useCopyFeedback";
import type { MemberRecord, TripRecord } from "@/lib/client/types";
import {
  getTripUpiMap,
  isValidUpiId,
  setMemberUpiId,
} from "@/lib/client/upi";
import { formatWhatsAppSettlement } from "@/lib/export";
import type { SettlementTransfer } from "@/lib/finance/types";
import { SettlementTransferRow } from "./SettlementTransferRow";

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
  const { copiedKey, copyText } = useCopyFeedback<string>();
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
  const memberById = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );
  const currency = trip.baseCurrency;
  const copiedSummary = copiedKey === "summary";

  const persistRecipientUpi = useCallback(
    (memberId: string, rawUpi: string) => {
      if (onSaveUpi) {
        return onSaveUpi(memberId, rawUpi);
      }
      const updated = setMemberUpiId(trip.id, memberId, rawUpi);
      setLocalUpiMap(updated);
      return updated;
    },
    [onSaveUpi, trip.id]
  );

  const startInlineUpiEdit = useCallback(
    (rowKey: string, existingUpi: string) => {
      setEditingRowKey(rowKey);
      setDraftUpi(existingUpi);
      setUpiError("");
    },
    []
  );

  const cancelInlineUpiEdit = useCallback(() => {
    setEditingRowKey(null);
    setUpiError("");
  }, []);

  const handleDraftUpiChange = useCallback(
    (value: string) => {
      setDraftUpi(value);
      if (upiError) setUpiError("");
    },
    [upiError]
  );

  const handleSaveRecipientUpi = useCallback(
    (event: FormEvent, tx: SettlementTransfer, toName: string) => {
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
    },
    [draftUpi, onToast, persistRecipientUpi]
  );

  const handleCopyText = useCallback(
    async (key: string, text: string, successToast: string) => {
      const ok = await copyText(key, text);
      if (ok) {
        onToast?.("success", successToast);
      } else {
        onToast?.("error", "Clipboard access unavailable.");
      }
    },
    [copyText, onToast]
  );

  const handleCopySummary = useCallback(async () => {
    const text = formatWhatsAppSettlement({
      trip,
      totalCostMinor,
      settlements,
      members,
      upiIds: effectiveUpiMap,
    });
    const ok = await copyText("summary", text);
    if (ok) {
      onToast?.(
        "success",
        "WhatsApp settlement summary copied to clipboard."
      );
    } else {
      onToast?.("error", "Clipboard access unavailable.");
    }
  }, [copyText, effectiveUpiMap, members, onToast, settlements, totalCostMinor, trip]);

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
            const rowKey = `${tx.fromMemberId}->${tx.toMemberId}`;
            const savedUpi =
              currency === "INR" ? (effectiveUpiMap[tx.toMemberId] ?? "") : "";

            return (
              <SettlementTransferRow
                key={rowKey}
                transfer={tx}
                fromMember={memberById.get(tx.fromMemberId)}
                toMember={memberById.get(tx.toMemberId)}
                currency={currency}
                tripName={trip.name}
                savedUpi={savedUpi}
                isEditing={editingRowKey === rowKey}
                draftUpi={draftUpi}
                upiError={upiError}
                copiedKey={copiedKey}
                onDraftUpiChange={handleDraftUpiChange}
                onStartEdit={startInlineUpiEdit}
                onCancelEdit={cancelInlineUpiEdit}
                onSaveUpi={handleSaveRecipientUpi}
                onCopyText={(key, text, msg) =>
                  void handleCopyText(key, text, msg)
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
