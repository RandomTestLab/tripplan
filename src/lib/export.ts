import { formatStopDateTime } from "@/lib/client/datetime";
import type {
  ExpenseRecord,
  MemberRecord,
  TripRecord,
} from "@/lib/client/types";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import {
  CURRENCY_META,
  type CurrencyCode,
  type SettlementTransfer,
} from "@/lib/finance/types";

/**
 * Converts integer minor units to a plain decimal string (no currency symbol or commas)
 * for CSV cells using exact integer arithmetic.
 */
export function formatMinorPlain(
  minor: number,
  currency: CurrencyCode
): string {
  const { decimals } = CURRENCY_META[currency];
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  if (decimals === 0) return `${sign}${abs}`;
  const divisor = 10 ** decimals;
  const intPart = Math.floor(abs / divisor);
  const fracPart = String(abs - intPart * divisor).padStart(decimals, "0");
  return `${sign}${intPart}.${fracPart}`;
}

/**
 * Formats a single settlement transfer for one-tap clipboard sharing,
 * appending an optional saved UPI ID reference when provided.
 */
export function formatSingleSettlementCopy(params: {
  fromName: string;
  toName: string;
  amountMinor: number;
  currency: CurrencyCode;
  tripName: string;
  upiId?: string;
}): string {
  const amt = formatMinorToDisplay(params.amountMinor, params.currency);
  const base = `${params.fromName} pays ${params.toName} ${amt} for ${params.tripName}`;
  const cleanUpi = params.upiId?.trim();
  return cleanUpi ? `${base} (UPI: ${cleanUpi})` : base;
}

/**
 * Formats a WhatsApp-ready settlement summary with optional copyable UPI ID references.
 */
export function formatWhatsAppSettlement(params: {
  trip: TripRecord;
  totalCostMinor: number;
  settlements: SettlementTransfer[];
  members: MemberRecord[];
  upiIds?: Record<string, string>;
}): string {
  const { trip, totalCostMinor, settlements, members, upiIds } = params;
  const memberName = new Map(members.map((m) => [m.id, m.name]));
  const totalStr = formatMinorToDisplay(totalCostMinor, trip.baseCurrency);

  const lines: string[] = [
    `*${trip.name}* (${trip.origin} → ${trip.destination})`,
    `Total Trip Spend: *${totalStr}*`,
    "",
  ];

  if (settlements.length === 0) {
    lines.push("All balances are settled — 0 transfers needed.");
    return lines.join("\n");
  }

  lines.push("*Minimized Settlement Plan:*");
  settlements.forEach((tx, idx) => {
    const from = memberName.get(tx.fromMemberId) ?? tx.fromMemberId;
    const to = memberName.get(tx.toMemberId) ?? tx.toMemberId;
    const amt = formatMinorToDisplay(tx.amountMinor, trip.baseCurrency);
    const recipientUpi =
      trip.baseCurrency === "INR" ? upiIds?.[tx.toMemberId]?.trim() : "";
    const upiSuffix = recipientUpi ? ` (UPI: ${recipientUpi})` : "";
    lines.push(`${idx + 1}. *${from}* → *${to}*: ${amt}${upiSuffix}`);
  });

  return lines.join("\n");
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Generates an RFC-4180 CSV string containing the trip's full expense ledger and per-person shares.
 */
export function buildExpensesCsv(params: {
  trip: TripRecord;
  expenses: ExpenseRecord[];
  members: MemberRecord[];
}): string {
  const { trip, expenses, members } = params;
  const memberName = new Map(members.map((m) => [m.id, m.name]));

  const header = [
    "Date (Trip TZ)",
    "Title",
    "Category",
    "Upfront",
    "Paid By",
    "Split Type",
    `Amount (${trip.baseCurrency})`,
    "Has Override",
    "Shares Breakdown",
    "Notes",
  ];

  const rows = expenses.map((exp) => {
    const dateLabel =
      formatStopDateTime(exp.expenseAt, trip.timezone) ?? exp.expenseAt;
    const payer = memberName.get(exp.paidByMemberId) ?? exp.paidByMemberId;
    const hasOverride = exp.splits.some((s) => s.isOverride) ? "Yes" : "No";
    const sharesText = exp.splits
      .map((s) => {
        const name = memberName.get(s.memberId) ?? s.memberId;
        const amt = formatMinorPlain(s.shareMinor, trip.baseCurrency);
        return `${name}: ${amt}${s.isOverride ? " [Override]" : ""}`;
      })
      .join("; ");

    return [
      dateLabel,
      exp.title,
      exp.category,
      exp.isUpfront ? "Yes" : "No",
      payer,
      exp.splitType,
      formatMinorPlain(exp.amountMinor, trip.baseCurrency),
      hasOverride,
      sharesText,
      exp.notes,
    ].map(escapeCsvCell);
  });

  return "\uFEFF" + [header.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n");
}

export function downloadExpensesCsv(params: {
  trip: TripRecord;
  expenses: ExpenseRecord[];
  members: MemberRecord[];
}): void {
  const csv = buildExpensesCsv(params);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${params.trip.joinCode.toLowerCase()}-expenses.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
