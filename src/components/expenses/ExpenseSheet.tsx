"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  formatStopDateTime,
  isoToZonedDateAndTime,
  zonedDateAndTimeToIso,
} from "@/lib/client/datetime";
import type { ExpenseRecord, MemberRecord } from "@/lib/client/types";
import {
  calculateEqualSplit,
  formatMinorToDisplay,
  isMemberTimeEligible,
  parseMajorToMinor,
} from "@/lib/finance/engine";
import {
  CURRENCY_META,
  type CurrencyCode,
  type ExpenseCategory,
  type MemberInput,
  type SplitType,
} from "@/lib/finance/types";
import { CATEGORY_META } from "./ExpenseCard";

const CATEGORY_ORDER: ExpenseCategory[] = [
  "food",
  "stay",
  "transport",
  "activities",
  "shopping",
  "other",
];

function minorToEditableInput(minor: number, currency: CurrencyCode): string {
  const { decimals } = CURRENCY_META[currency];
  if (decimals === 0) return String(minor);
  const divisor = 10 ** decimals;
  const intPart = Math.floor(minor / divisor);
  const fracPart = String(minor - intPart * divisor).padStart(decimals, "0");
  return `${intPart}.${fracPart}`;
}

export interface ExpenseSheetSubmitPayload {
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseAt: string;
  paidByMemberId: string;
  splitType: SplitType;
  isUpfront: boolean;
  notes: string;
  participantIds?: string[];
  exactSplits?: Array<{ memberId: string; shareMinor: number }>;
  expectedVersion?: number;
}

interface ExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  timezone: string;
  members: MemberRecord[];
  currentMember: MemberRecord;
  editingExpense: ExpenseRecord | null;
  submitting: boolean;
  serverError: string | null;
  onSubmit: (payload: ExpenseSheetSubmitPayload) => Promise<void>;
}

export function ExpenseSheet({
  open,
  onClose,
  currency,
  timezone,
  members,
  currentMember,
  editingExpense,
  submitting,
  serverError,
  onSubmit,
}: ExpenseSheetProps) {
  const isAdmin = currentMember.role === "ADMIN";
  const currencySymbol = CURRENCY_META[currency].symbol.trim();

  const [amountInput, setAmountInput] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [dateStr, setDateStr] = useState("");
  const [timeStr, setTimeStr] = useState("");
  const [timeEditedManually, setTimeEditedManually] = useState(false);
  const [showDateRow, setShowDateRow] = useState(false);
  const [isUpfront, setIsUpfront] = useState(false);
  const [paidByMemberId, setPaidByMemberId] = useState(currentMember.id);
  const [splitType, setSplitType] = useState<SplitType>("EQUAL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [overriddenIds, setOverriddenIds] = useState<string[]>([]);
  const [exactInputs, setExactInputs] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [outsideExpanded, setOutsideExpanded] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const memberInputs: MemberInput[] = useMemo(
    () =>
      members.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        joinedAt: new Date(m.joinedAt),
        leftAt: m.leftAt ? new Date(m.leftAt) : null,
      })),
    [members]
  );

  // Initialize form when modal opens or editingExpense updates (e.g. after 409 refresh).
  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    setOutsideExpanded(false);

    if (editingExpense) {
      const zoned = isoToZonedDateAndTime(editingExpense.expenseAt, timezone);
      setAmountInput(
        minorToEditableInput(editingExpense.amountMinor, currency)
      );
      setTitle(editingExpense.title);
      setCategory(editingExpense.category);
      setDateStr(zoned.date);
      setTimeStr(zoned.time);
      setTimeEditedManually(true);
      setShowDateRow(true);
      setIsUpfront(editingExpense.isUpfront);
      setPaidByMemberId(editingExpense.paidByMemberId);
      setSplitType(editingExpense.splitType);
      setNotes(editingExpense.notes);

      const splitIds = editingExpense.splits.map((s) => s.memberId);
      const ovIds = editingExpense.splits
        .filter((s) => s.isOverride)
        .map((s) => s.memberId);
      setSelectedIds(splitIds);
      setOverriddenIds(ovIds);
      if (ovIds.length > 0) setOutsideExpanded(true);

      const nextExact: Record<string, string> = {};
      for (const s of editingExpense.splits) {
        nextExact[s.memberId] = minorToEditableInput(s.shareMinor, currency);
      }
      setExactInputs(nextExact);
    } else {
      const now = new Date();
      const zoned = isoToZonedDateAndTime(now, timezone);
      const initialEligible = memberInputs
        .filter((m) => isMemberTimeEligible(m, now))
        .map((m) => m.id);

      setAmountInput("");
      setTitle("");
      setCategory("food");
      setDateStr(zoned.date);
      setTimeStr(zoned.time);
      setTimeEditedManually(false);
      setShowDateRow(false);
      setIsUpfront(false);
      setPaidByMemberId(
        initialEligible.includes(currentMember.id)
          ? currentMember.id
          : (initialEligible[0] ?? currentMember.id)
      );
      setSplitType("EQUAL");
      setSelectedIds(initialEligible);
      setOverriddenIds([]);
      setExactInputs({});
      setNotes("");
    }
  }, [open, editingExpense, currency, timezone, currentMember.id, memberInputs]);

  const expenseAtIso = useMemo(() => {
    return (
      zonedDateAndTimeToIso(dateStr, timeStr, timezone) ??
      new Date().toISOString()
    );
  }, [dateStr, timeStr, timezone]);

  const expenseAtDate = useMemo(() => new Date(expenseAtIso), [expenseAtIso]);

  const { eligibleMembers, ineligibleMembers } = useMemo(() => {
    if (isUpfront) {
      return {
        eligibleMembers: members,
        ineligibleMembers: [] as MemberRecord[],
      };
    }
    const eligible: MemberRecord[] = [];
    const ineligible: MemberRecord[] = [];
    for (let i = 0; i < members.length; i++) {
      if (isMemberTimeEligible(memberInputs[i], expenseAtDate)) {
        eligible.push(members[i]);
      } else {
        ineligible.push(members[i]);
      }
    }
    return { eligibleMembers: eligible, ineligibleMembers: ineligible };
  }, [isUpfront, members, memberInputs, expenseAtDate]);

  // Keep selectedIds synced with eligibility changes when date/time or upfront switches.
  function handleDateOrTimeChange(nextDate: string, nextTime: string, manualTime: boolean) {
    setDateStr(nextDate);
    setTimeStr(nextTime);
    if (manualTime) setTimeEditedManually(true);

    const nextIso = zonedDateAndTimeToIso(nextDate, nextTime, timezone);
    if (!nextIso || isUpfront) return;
    const nextAt = new Date(nextIso);
    const nextEligibleSet = new Set(
      memberInputs
        .filter((m) => isMemberTimeEligible(m, nextAt))
        .map((m) => m.id)
    );
    const overrideSet = new Set(overriddenIds);

    setSelectedIds((prev) => {
      const kept = prev.filter(
        (id) => nextEligibleSet.has(id) || overrideSet.has(id)
      );
      if (!editingExpense) {
        // Auto-include newly eligible members when sketching a new expense.
        for (const id of nextEligibleSet) {
          if (!kept.includes(id)) kept.push(id);
        }
      }
      return kept;
    });
    setOverriddenIds((prev) => prev.filter((id) => !nextEligibleSet.has(id)));
  }

  const parsedAmountMinor = useMemo(() => {
    if (!amountInput.trim()) return null;
    try {
      return parseMajorToMinor(amountInput, currency);
    } catch {
      return null;
    }
  }, [amountInput, currency]);

  const activeParticipantIds = useMemo(() => {
    const eligibleIdSet = new Set(eligibleMembers.map((m) => m.id));
    const overrideIdSet = new Set(overriddenIds);
    return selectedIds.filter(
      (id) => eligibleIdSet.has(id) || (!isUpfront && overrideIdSet.has(id))
    );
  }, [eligibleMembers, isUpfront, overriddenIds, selectedIds]);

  const equalPreviewMap = useMemo(() => {
    const map = new Map<string, number>();
    if (
      splitType !== "EQUAL" ||
      parsedAmountMinor === null ||
      activeParticipantIds.length === 0 ||
      parsedAmountMinor < activeParticipantIds.length
    ) {
      return map;
    }
    try {
      const shares = calculateEqualSplit(
        parsedAmountMinor,
        activeParticipantIds
      );
      for (const s of shares) {
        map.set(s.memberId, s.shareMinor);
      }
    } catch {
      // Preview ignored when partial input is invalid.
    }
    return map;
  }, [splitType, parsedAmountMinor, activeParticipantIds]);

  const exactComputation = useMemo(() => {
    const visibleMemberIds = [
      ...eligibleMembers.map((m) => m.id),
      ...(!isUpfront ? overriddenIds : []),
    ];
    const items: Array<{ memberId: string; shareMinor: number }> = [];
    let hasInputError = false;
    let allocated = 0;

    for (const id of visibleMemberIds) {
      const raw = (exactInputs[id] ?? "").trim();
      if (!raw || raw === "0" || raw === "0.0" || raw === "0.00") continue;
      try {
        const minor = parseMajorToMinor(raw, currency);
        items.push({ memberId: id, shareMinor: minor });
        allocated += minor;
      } catch {
        hasInputError = true;
      }
    }

    const expected = parsedAmountMinor ?? 0;
    const remainingMinor = expected - allocated;
    return {
      items,
      allocated,
      remainingMinor,
      hasInputError,
      isBalanced:
        !hasInputError &&
        parsedAmountMinor !== null &&
        items.length > 0 &&
        remainingMinor === 0,
    };
  }, [
    currency,
    eligibleMembers,
    exactInputs,
    isUpfront,
    overriddenIds,
    parsedAmountMinor,
  ]);

  function toggleEligibleMember(memberId: string) {
    setSelectedIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  }

  function toggleOverrideMember(memberId: string) {
    if (!isAdmin) return;
    setOverriddenIds((prev) => {
      const exists = prev.includes(memberId);
      if (exists) {
        setSelectedIds((s) => s.filter((id) => id !== memberId));
        return prev.filter((id) => id !== memberId);
      }
      setSelectedIds((s) => (s.includes(memberId) ? s : [...s, memberId]));
      return [...prev, memberId];
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);

    let amountMinor: number;
    try {
      amountMinor = parseMajorToMinor(amountInput, currency);
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Enter a valid expense amount."
      );
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setLocalError("Expense title is required.");
      return;
    }

    if (splitType === "EQUAL") {
      if (activeParticipantIds.length === 0) {
        setLocalError("Select at least one participant.");
        return;
      }
      if (amountMinor < activeParticipantIds.length) {
        setLocalError(
          "Amount is too small to split across the selected members."
        );
        return;
      }
      await onSubmit({
        title: trimmedTitle,
        amountMinor,
        category,
        expenseAt: expenseAtIso,
        paidByMemberId,
        splitType: "EQUAL",
        isUpfront,
        notes,
        participantIds: activeParticipantIds,
        expectedVersion: editingExpense?.version,
      });
    } else {
      if (!exactComputation.isBalanced) {
        setLocalError("Exact shares must sum to the expense total.");
        return;
      }
      await onSubmit({
        title: trimmedTitle,
        amountMinor,
        category,
        expenseAt: expenseAtIso,
        paidByMemberId,
        splitType: "EXACT",
        isUpfront,
        notes,
        exactSplits: exactComputation.items,
        expectedVersion: editingExpense?.version,
      });
    }
  }

  const submitDisabled =
    submitting ||
    parsedAmountMinor === null ||
    !title.trim() ||
    (splitType === "EQUAL"
      ? activeParticipantIds.length === 0 ||
        parsedAmountMinor < activeParticipantIds.length
      : !exactComputation.isBalanced);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExpense ? "Edit Expense" : "Add Expense"}
      subtitle={`Currency: ${currency} • Timezone: ${timezone}`}
      maxWidthClass="sm:max-w-xl"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* 1. Large Amount + Title */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label
              htmlFor="expense-amount"
              className="text-xs font-semibold tracking-wide text-slate-700"
            >
              Amount ({currency})
            </label>
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-3.5 font-mono text-base font-bold text-slate-500">
                {currencySymbol}
              </span>
              <input
                id="expense-amount"
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                autoFocus
                required
                className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-10 font-mono text-lg font-bold text-slate-900 tabular-nums placeholder:text-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="sm:col-span-3">
            <Input
              label="What was it for?"
              placeholder="e.g. Coastal Lunch"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              required
              className="min-h-[48px]"
            />
          </div>
        </div>

        {/* 2. Category Chips */}
        <div>
          <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-700">
            Category
          </p>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {CATEGORY_ORDER.map((catKey) => {
              const meta = CATEGORY_META[catKey];
              const Icon = meta.icon;
              const active = category === catKey;
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => setCategory(catKey)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Date/Time & Upfront Toggle */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowDateRow((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-1 text-left text-xs font-semibold text-indigo-700 hover:text-indigo-900 sm:min-h-[36px]"
            >
              {showDateRow ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                Date &amp; Time:{" "}
                <span className="font-mono whitespace-nowrap">
                  {dateStr} {timeStr}
                </span>
              </span>
            </button>

            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-semibold whitespace-nowrap text-slate-700 sm:min-h-[36px]">
              <input
                type="checkbox"
                checked={isUpfront}
                onChange={(e) => setIsUpfront(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Upfront / Fixed Booking
            </label>
          </div>

          {showDateRow ? (
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-2.5 sm:grid-cols-2">
              <Input
                label="Date"
                type="date"
                value={dateStr}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  const nextTime =
                    !editingExpense && !timeEditedManually
                      ? "12:00"
                      : timeStr;
                  handleDateOrTimeChange(nextDate, nextTime, false);
                }}
              />
              <Input
                label="Time (trip timezone)"
                type="time"
                value={timeStr}
                onChange={(e) =>
                  handleDateOrTimeChange(dateStr, e.target.value, true)
                }
              />
            </div>
          ) : null}
        </div>

        {/* 4. Paid By */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="expense-paid-by"
            className="text-xs font-semibold tracking-wide text-slate-700"
          >
            Paid By
          </label>
          <select
            id="expense-paid-by"
            value={paidByMemberId}
            onChange={(e) => setPaidByMemberId(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.leftAt ? " (Left)" : ""}
              </option>
            ))}
          </select>
        </div>

        {/* 5. Split Among */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wide text-slate-700">
              Split Among
            </span>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
              {(["EQUAL", "EXACT"] as SplitType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setSplitType(type)}
                  className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] ${
                    splitType === type
                      ? "bg-white text-indigo-700 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {type === "EQUAL" ? "Equal" : "Exact"}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            {eligibleMembers.map((m) => {
              const checked = selectedIds.includes(m.id);
              const previewMinor = equalPreviewMap.get(m.id);

              if (splitType === "EQUAL") {
                return (
                  <label
                    key={m.id}
                    className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2 transition-colors ${
                      checked
                        ? "border-indigo-200 bg-indigo-50/40"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2.5 text-sm font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEligibleMember(m.id)}
                        className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="truncate">{m.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-xs font-semibold whitespace-nowrap text-slate-700 tabular-nums">
                      {checked && previewMinor !== undefined
                        ? formatMinorToDisplay(previewMinor, currency)
                        : "—"}
                    </span>
                  </label>
                );
              }

              return (
                <div
                  key={m.id}
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5"
                >
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800">
                    {m.name}
                  </span>
                  <div className="relative w-28 shrink-0 sm:w-32">
                    <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono text-xs text-slate-400">
                      {currencySymbol}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={exactInputs[m.id] ?? ""}
                      onChange={(e) =>
                        setExactInputs((prev) => ({
                          ...prev,
                          [m.id]: e.target.value,
                        }))
                      }
                      className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50 py-1 pr-2.5 pl-7 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Overridden members included in Exact mode */}
          {!isUpfront && splitType === "EXACT" && overriddenIds.length > 0 ? (
            <div className="space-y-1.5">
              {overriddenIds.map((ovId) => {
                const m = members.find((mem) => mem.id === ovId);
                if (!m) return null;
                return (
                  <div
                    key={m.id}
                    className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 px-3.5 py-1.5"
                  >
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-sm font-medium text-slate-800">
                      <span className="truncate">{m.name}</span>
                      <Badge tone="amber">Override</Badge>
                    </span>
                    <div className="relative w-28 shrink-0 sm:w-32">
                      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono text-xs text-slate-400">
                        {currencySymbol}
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={exactInputs[m.id] ?? ""}
                        onChange={(e) =>
                          setExactInputs((prev) => ({
                            ...prev,
                            [m.id]: e.target.value,
                          }))
                        }
                        className="min-h-[36px] w-full rounded-lg border border-amber-300 bg-white py-1 pr-2.5 pl-7 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}

          {splitType === "EXACT" ? (
            <div
              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                exactComputation.isBalanced
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              <span>Exact Split Balance</span>
              <span className="font-mono tabular-nums">
                Remaining:{" "}
                {formatMinorToDisplay(
                  exactComputation.remainingMinor,
                  currency
                )}
              </span>
            </div>
          ) : null}

          {/* Collapsed Outside Trip Dates Section */}
          {!isUpfront && ineligibleMembers.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80">
              <button
                type="button"
                onClick={() => setOutsideExpanded((prev) => !prev)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {outsideExpanded ? (
                    <ChevronDown className="h-4 w-4 shrink-0" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    Outside trip dates at this time ({ineligibleMembers.length})
                  </span>
                </span>
                <span className="shrink-0 whitespace-nowrap text-[11px] font-normal text-slate-500">
                  {isAdmin ? "Admin override" : "Excluded"}
                </span>
              </button>

              {outsideExpanded ? (
                <div className="space-y-1.5 border-t border-slate-200 p-2.5">
                  {ineligibleMembers.map((m) => {
                    const isOverridden = overriddenIds.includes(m.id);
                    const joinedBeforeExpense =
                      expenseAtDate.getTime() < new Date(m.joinedAt).getTime();
                    const reasonLabel = joinedBeforeExpense
                      ? `Joined ${formatStopDateTime(m.joinedAt, timezone)}`
                      : `Left ${formatStopDateTime(m.leftAt, timezone)}`;
                    const previewMinor = equalPreviewMap.get(m.id);

                    return (
                      <div
                        key={m.id}
                        className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-800">
                              {m.name}
                            </span>
                            <Badge tone="neutral">{reasonLabel}</Badge>
                            {isOverridden ? (
                              <Badge tone="amber">Override</Badge>
                            ) : null}
                          </div>
                          {isOverridden &&
                          splitType === "EQUAL" &&
                          previewMinor !== undefined ? (
                            <p className="mt-0.5 font-mono text-[11px] font-semibold whitespace-nowrap text-amber-700 tabular-nums">
                              Share: {formatMinorToDisplay(previewMinor, currency)}
                            </p>
                          ) : null}
                        </div>

                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() => toggleOverrideMember(m.id)}
                            className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-colors sm:min-h-[36px] ${
                              isOverridden
                                ? "border-amber-300 bg-amber-50 text-amber-800"
                                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                            }`}
                          >
                            {isOverridden
                              ? "Included (Override)"
                              : "Override & Include"}
                          </button>
                        ) : (
                          <span
                            title="Only Trip Admins can include members outside their trip dates"
                            className="text-[11px] font-medium text-slate-400"
                          >
                            Admin only
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <Input
          label="Notes (optional)"
          placeholder="Receipt ref, table split note..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
        />

        {localError || serverError ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {localError ?? serverError}
          </p>
        ) : null}

        <div className="mt-1 flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitDisabled}>
            {submitting
              ? "Saving..."
              : editingExpense
                ? "Save Expense"
                : "Save Expense"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
