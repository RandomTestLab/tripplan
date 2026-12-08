"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  useExpenseForm,
  type ExpenseSheetSubmitPayload,
} from "@/hooks/useExpenseForm";
import type { ExpenseRecord, MemberRecord } from "@/lib/client/types";
import {
  CURRENCY_META,
  type CurrencyCode,
  type ExpenseCategory,
} from "@/lib/finance/types";
import { CATEGORY_META } from "./ExpenseCard";
import { ExpenseSplitSection } from "./ExpenseSplitSection";

export type { ExpenseSheetSubmitPayload };

const CATEGORY_ORDER: ExpenseCategory[] = [
  "food",
  "stay",
  "transport",
  "activities",
  "shopping",
  "other",
];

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
  const currencySymbol = CURRENCY_META[currency].symbol.trim();
  const form = useExpenseForm({
    open,
    currency,
    timezone,
    members,
    currentMember,
    editingExpense,
    submitting,
    onSubmit,
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExpense ? "Edit Expense" : "Add Expense"}
      subtitle={`Currency: ${currency} • Timezone: ${timezone}`}
      maxWidthClass="sm:max-w-xl"
    >
      <form onSubmit={form.handleSubmit} className="flex flex-col gap-4">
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
                value={form.amountInput}
                onChange={(e) => form.setAmountInput(e.target.value)}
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
              value={form.title}
              onChange={(e) => form.setTitle(e.target.value)}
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
              const active = form.category === catKey;
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => form.setCategory(catKey)}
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
              onClick={() => form.setShowDateRow((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-1 text-left text-xs font-semibold text-indigo-700 hover:text-indigo-900 sm:min-h-[36px]"
            >
              {form.showDateRow ? (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                Date &amp; Time:{" "}
                <span className="font-mono whitespace-nowrap">
                  {form.dateStr} {form.timeStr}
                </span>
              </span>
            </button>

            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-semibold whitespace-nowrap text-slate-700 sm:min-h-[36px]">
              <input
                type="checkbox"
                checked={form.isUpfront}
                onChange={(e) => form.setIsUpfront(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Upfront / Fixed Booking
            </label>
          </div>

          {form.showDateRow ? (
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 border-t border-slate-200 pt-2.5 sm:grid-cols-2">
              <Input
                label="Date"
                type="date"
                value={form.dateStr}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  const nextTime =
                    !editingExpense && !form.timeEditedManually
                      ? "12:00"
                      : form.timeStr;
                  form.handleDateOrTimeChange(nextDate, nextTime, false);
                }}
              />
              <Input
                label="Time (trip timezone)"
                type="time"
                value={form.timeStr}
                onChange={(e) =>
                  form.handleDateOrTimeChange(
                    form.dateStr,
                    e.target.value,
                    true
                  )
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
            value={form.paidByMemberId}
            onChange={(e) => form.setPaidByMemberId(e.target.value)}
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
        <ExpenseSplitSection
          currency={currency}
          currencySymbol={currencySymbol}
          timezone={timezone}
          isAdmin={form.isAdmin}
          isUpfront={form.isUpfront}
          splitType={form.splitType}
          onSplitTypeChange={form.setSplitType}
          eligibleMembers={form.eligibleMembers}
          ineligibleMembers={form.ineligibleMembers}
          memberById={form.memberById}
          selectedIdSet={form.selectedIdSet}
          overriddenIds={form.overriddenIds}
          overriddenIdSet={form.overriddenIdSet}
          exactInputs={form.exactInputs}
          equalPreviewMap={form.equalPreviewMap}
          exactComputation={form.exactComputation}
          expenseAtDate={form.expenseAtDate}
          outsideExpanded={form.outsideExpanded}
          onToggleOutsideExpanded={() =>
            form.setOutsideExpanded((prev) => !prev)
          }
          onToggleEligibleMember={form.toggleEligibleMember}
          onToggleOverrideMember={form.toggleOverrideMember}
          onExactInputChange={form.handleExactInputChange}
        />

        <Input
          label="Notes (optional)"
          placeholder="Receipt ref, table split note..."
          value={form.notes}
          onChange={(e) => form.setNotes(e.target.value)}
          maxLength={500}
        />

        {form.localError || serverError ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {form.localError ?? serverError}
          </p>
        ) : null}

        <div className="mt-1 flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={form.submitDisabled}>
            {submitting ? "Saving..." : "Save Expense"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
