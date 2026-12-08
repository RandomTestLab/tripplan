"use client";

import { useMemo, useState } from "react";
import { Download, Lock, Plus, Receipt } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  ClientApiError,
  createExpense,
  deleteExpense,
  updateExpense,
} from "@/lib/client/api";
import type {
  ExpenseRecord,
  MemberRecord,
  TripRecord,
  TripSummary,
} from "@/lib/client/types";
import { downloadExpensesCsv } from "@/lib/export";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import { buildMemberNameMap, ExpenseCard } from "./ExpenseCard";
import {
  ExpenseFilters,
  type ExpenseFilterState,
} from "./ExpenseFilters";
import {
  ExpenseSheet,
  type ExpenseSheetSubmitPayload,
} from "./ExpenseSheet";

const DEFAULT_FILTERS: ExpenseFilterState = {
  query: "",
  category: "all",
  memberId: "all",
  overridesOnly: false,
  upfrontOnly: false,
};

interface ExpensesTabProps {
  trip: TripRecord;
  currentMember: MemberRecord;
  members: MemberRecord[];
  expenses: ExpenseRecord[];
  summary: TripSummary;
  onRefresh: () => Promise<void>;
  onToast: (
    tone: "success" | "error" | "info" | "warning",
    text: string
  ) => void;
}

export function ExpensesTab({
  trip,
  currentMember,
  members,
  expenses,
  summary,
  onRefresh,
  onToast,
}: ExpensesTabProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [filters, setFilters] = useState<ExpenseFilterState>(DEFAULT_FILTERS);

  const isClosed = trip.status === "CLOSED";
  const isLeftNonAdmin =
    currentMember.role !== "ADMIN" && currentMember.leftAt !== null;
  const canCreate = !isClosed && !isLeftNonAdmin;

  const memberNameById = useMemo(() => buildMemberNameMap(members), [members]);
  const myBalance = summary.balances.find(
    (b) => b.memberId === currentMember.id
  );
  const netMinor = myBalance?.netMinor ?? 0;
  const paidMinor = myBalance?.paidMinor ?? 0;
  const netPrefix = netMinor > 0 ? "+" : "";
  const netToneClass =
    netMinor > 0
      ? "text-emerald-600"
      : netMinor < 0
        ? "text-rose-600"
        : "text-slate-800";
  const currency = trip.baseCurrency;

  const filteredExpenses = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (filters.category !== "all" && exp.category !== filters.category) {
        return false;
      }
      if (
        filters.overridesOnly &&
        !exp.splits.some((split) => split.isOverride)
      ) {
        return false;
      }
      if (filters.upfrontOnly && !exp.isUpfront) {
        return false;
      }
      if (filters.memberId !== "all") {
        const involved =
          exp.paidByMemberId === filters.memberId ||
          exp.splits.some((split) => split.memberId === filters.memberId);
        if (!involved) return false;
      }
      if (q) {
        const payerName = (
          memberNameById.get(exp.paidByMemberId) ?? ""
        ).toLowerCase();
        const matches =
          exp.title.toLowerCase().includes(q) ||
          exp.notes.toLowerCase().includes(q) ||
          payerName.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [expenses, filters, memberNameById]);

  function openCreateSheet() {
    setEditingExpense(null);
    setSheetError(null);
    setSheetOpen(true);
  }

  function openEditSheet(expense: ExpenseRecord) {
    setEditingExpense(expense);
    setSheetError(null);
    setSheetOpen(true);
  }

  async function handleSubmit(payload: ExpenseSheetSubmitPayload) {
    setBusy(true);
    setSheetError(null);
    try {
      if (editingExpense) {
        await updateExpense(trip.id, editingExpense.id, {
          ...payload,
          expectedVersion: payload.expectedVersion ?? editingExpense.version,
        });
        await onRefresh();
        setSheetOpen(false);
        onToast("success", `Updated "${payload.title}".`);
      } else {
        await createExpense(trip.id, payload);
        await onRefresh();
        setSheetOpen(false);
        onToast("success", `Added "${payload.title}".`);
      }
    } catch (err) {
      if (
        editingExpense &&
        err instanceof ClientApiError &&
        err.code === "VERSION_CONFLICT"
      ) {
        onToast(
          "warning",
          "Updated by another member — showing latest version"
        );
        const currentRecord = err.details?.currentRecord as
          | ExpenseRecord
          | undefined;
        if (currentRecord) {
          setEditingExpense(currentRecord);
        }
        setSheetError(
          "Updated by another member — latest expense values loaded above."
        );
        await onRefresh();
      } else {
        setSheetError(
          err instanceof Error ? err.message : "Failed to save expense."
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(expense: ExpenseRecord) {
    setBusy(true);
    try {
      await deleteExpense(trip.id, expense.id);
      await onRefresh();
      onToast("success", `Deleted "${expense.title}".`);
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Failed to delete expense."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 pb-36 md:pb-0">
      {/* Persistent Top Balance Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        {/* Mobile stacked card (<768px) */}
        <div className="md:hidden">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Your Net Balance
            </span>
            <span
              className={`shrink-0 whitespace-nowrap font-mono text-xl font-bold tabular-nums ${netToneClass}`}
            >
              {netPrefix}
              {formatMinorToDisplay(netMinor, currency)}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl bg-slate-50 px-3.5 py-2.5 sm:block sm:px-3 sm:py-2">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                You Paid
              </p>
              <p className="shrink-0 font-mono text-sm font-semibold whitespace-nowrap text-slate-900 tabular-nums sm:mt-0.5 sm:text-base">
                {formatMinorToDisplay(paidMinor, currency)}
              </p>
            </div>
            <div className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl bg-slate-50 px-3.5 py-2.5 sm:block sm:px-3 sm:py-2">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Total Trip Spend
              </p>
              <p className="shrink-0 font-mono text-sm font-semibold whitespace-nowrap text-slate-900 tabular-nums sm:mt-0.5 sm:text-base">
                {formatMinorToDisplay(summary.totalCostMinor, currency)}
              </p>
            </div>
          </div>
        </div>

        {/* Desktop balance strip (>=768px) */}
        <div className="hidden md:flex md:items-center md:justify-between md:gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Your Net Balance
            </p>
            <p
              className={`mt-0.5 whitespace-nowrap font-mono text-xl font-bold tabular-nums ${netToneClass}`}
            >
              {netPrefix}
              {formatMinorToDisplay(netMinor, currency)}
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Total Trip Spend
              </p>
              <p className="mt-0.5 whitespace-nowrap font-mono text-lg font-bold text-slate-900 tabular-nums">
                {formatMinorToDisplay(summary.totalCostMinor, currency)}
              </p>
            </div>
            {expenses.length > 0 ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  downloadExpensesCsv({ trip, expenses, members });
                  onToast("success", "Exported expenses CSV.");
                }}
              >
                <Download className="h-4 w-4" />
                CSV
              </Button>
            ) : null}
            {canCreate ? (
              <Button variant="primary" size="sm" onClick={openCreateSheet}>
                <Plus className="h-4 w-4" />
                Add Expense
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {!canCreate ? (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          <Lock className="h-4 w-4 shrink-0" />
          {isClosed
            ? "Expenses are locked because this trip is closed."
            : "Read-only: Left members cannot log or modify expenses."}
        </div>
      ) : null}

      {expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Receipt className="mx-auto h-9 w-9 text-slate-400" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            No expenses logged yet
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Log a stay, meal, or ride — equal or exact splits update balances
            instantly.
          </p>
          {canCreate ? (
            <Button
              variant="primary"
              size="md"
              onClick={openCreateSheet}
              className="mt-4"
            >
              <Plus className="h-4 w-4" />
              Add First Expense
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <ExpenseFilters
            filters={filters}
            members={members}
            totalCount={expenses.length}
            filteredCount={filteredExpenses.length}
            onChange={setFilters}
            onReset={() => setFilters(DEFAULT_FILTERS)}
          />

          {filteredExpenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
              <p className="text-sm font-semibold text-slate-700">
                No expenses match your current filters.
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3"
                onClick={() => setFilters(DEFAULT_FILTERS)}
              >
                Reset Filters
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredExpenses.map((expense) => {
                const canMutate =
                  canCreate &&
                  (currentMember.role === "ADMIN" ||
                    expense.createdByMemberId === currentMember.id);

                return (
                  <ExpenseCard
                    key={expense.id}
                    expense={expense}
                    currency={currency}
                    timezone={trip.timezone}
                    memberNameById={memberNameById}
                    canMutate={canMutate}
                    busy={busy}
                    onEdit={() => openEditSheet(expense)}
                    onDelete={() => void handleDelete(expense)}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Persistent Floating Action Button for 4-tap entry */}
      {canCreate ? (
        <button
          type="button"
          onClick={openCreateSheet}
          aria-label="Add Expense"
          className="fixed right-4 bottom-20 z-30 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg transition-transform hover:bg-indigo-700 active:scale-95 md:right-8 md:bottom-8"
        >
          <Plus className="h-5 w-5" />
          <span>Add Expense</span>
        </button>
      ) : null}

      <ExpenseSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        currency={currency}
        timezone={trip.timezone}
        members={members}
        currentMember={currentMember}
        editingExpense={editingExpense}
        submitting={busy}
        serverError={sheetError}
        onSubmit={handleSubmit}
      />
    </section>
  );
}
