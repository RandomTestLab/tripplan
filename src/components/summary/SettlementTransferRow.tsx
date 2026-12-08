"use client";

import type { FormEvent } from "react";
import { ArrowRight, Check, Copy, Pencil, Plus } from "lucide-react";
import type { MemberRecord } from "@/lib/client/types";
import { formatSingleSettlementCopy } from "@/lib/export";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import type { CurrencyCode, SettlementTransfer } from "@/lib/finance/types";

interface SettlementTransferRowProps {
  transfer: SettlementTransfer;
  fromMember?: MemberRecord;
  toMember?: MemberRecord;
  currency: CurrencyCode;
  tripName: string;
  savedUpi: string;
  isEditing: boolean;
  draftUpi: string;
  upiError: string;
  copiedKey: string | null;
  onDraftUpiChange: (value: string) => void;
  onStartEdit: (rowKey: string, existingUpi: string) => void;
  onCancelEdit: () => void;
  onSaveUpi: (
    event: FormEvent,
    tx: SettlementTransfer,
    toName: string
  ) => void;
  onCopyText: (key: string, text: string, successToast: string) => void;
}

export function SettlementTransferRow({
  transfer,
  fromMember,
  toMember,
  currency,
  tripName,
  savedUpi,
  isEditing,
  draftUpi,
  upiError,
  copiedKey,
  onDraftUpiChange,
  onStartEdit,
  onCancelEdit,
  onSaveUpi,
  onCopyText,
}: SettlementTransferRowProps) {
  const fromName = fromMember?.name ?? transfer.fromMemberId;
  const toName = toMember?.name ?? transfer.toMemberId;
  const rowKey = `${transfer.fromMemberId}->${transfer.toMemberId}`;
  const settlementCopyText = formatSingleSettlementCopy({
    fromName,
    toName,
    amountMinor: transfer.amountMinor,
    currency,
    tripName,
    upiId: savedUpi || undefined,
  });
  const settlementCopied = copiedKey === `settlement:${rowKey}`;
  const upiCopied = copiedKey === `upi:${rowKey}`;

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 sm:px-4">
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
          {formatMinorToDisplay(transfer.amountMinor, currency)}
        </span>
      </div>

      <div className="no-print mt-2.5 space-y-2 border-t border-slate-200/80 pt-2.5">
        {currency === "INR" && isEditing ? (
          <form
            onSubmit={(e) => onSaveUpi(e, transfer, toName)}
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
                onChange={(e) => onDraftUpiChange(e.target.value)}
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
                  onClick={onCancelEdit}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
            {upiError ? (
              <p className="text-xs font-medium text-rose-600">{upiError}</p>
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
              onClick={() => onStartEdit(rowKey, savedUpi)}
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
              onCopyText(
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
                onCopyText(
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
              onClick={() => onStartEdit(rowKey, "")}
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
}
