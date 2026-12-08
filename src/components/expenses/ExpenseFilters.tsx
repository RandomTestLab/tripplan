"use client";

import { Search, X } from "lucide-react";
import type { MemberRecord } from "@/lib/client/types";
import type { ExpenseCategory } from "@/lib/finance/types";
import { CATEGORY_META } from "./ExpenseCard";

export interface ExpenseFilterState {
  query: string;
  category: ExpenseCategory | "all";
  memberId: string;
  overridesOnly: boolean;
  upfrontOnly: boolean;
}

const CATEGORIES: ExpenseCategory[] = [
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
];

export function ExpenseFilters({
  filters,
  members,
  totalCount,
  filteredCount,
  onChange,
  onReset,
}: {
  filters: ExpenseFilterState;
  members: MemberRecord[];
  totalCount: number;
  filteredCount: number;
  onChange: (next: ExpenseFilterState) => void;
  onReset: () => void;
}) {
  const isFiltered =
    filters.query.trim() !== "" ||
    filters.category !== "all" ||
    filters.memberId !== "all" ||
    filters.overridesOnly ||
    filters.upfrontOnly;

  return (
    <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        <div className="relative w-full md:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Search expenses"
            placeholder="Search by title, payer, or notes..."
            value={filters.query}
            onChange={(e) =>
              onChange({ ...filters, query: e.target.value })
            }
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by member"
          value={filters.memberId}
          onChange={(e) =>
            onChange({ ...filters, memberId: e.target.value })
          }
          className="hidden min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none md:block"
        >
          <option value="all">All Members</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>

      <div className="-mx-1 flex flex-nowrap items-center gap-2 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0 md:pb-0">
        <select
          aria-label="Filter by member"
          value={filters.memberId}
          onChange={(e) =>
            onChange({ ...filters, memberId: e.target.value })
          }
          className="min-h-[44px] shrink-0 whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none md:hidden"
        >
          <option value="all">All Members</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => onChange({ ...filters, category: "all" })}
          className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors md:min-h-[36px] md:px-3 ${
            filters.category === "all"
              ? "border-indigo-600 bg-indigo-600 text-white"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
          }`}
        >
          All
        </button>

        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() =>
              onChange({
                ...filters,
                category: filters.category === cat ? "all" : cat,
              })
            }
            className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors md:min-h-[36px] md:px-3 ${
              filters.category === cat
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {CATEGORY_META[cat].label}
          </button>
        ))}

        <button
          type="button"
          onClick={() =>
            onChange({ ...filters, overridesOnly: !filters.overridesOnly })
          }
          className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors md:min-h-[36px] md:px-3 ${
            filters.overridesOnly
              ? "border-amber-500 bg-amber-100 text-amber-900"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
          }`}
        >
          Overrides only
        </button>

        <button
          type="button"
          onClick={() =>
            onChange({ ...filters, upfrontOnly: !filters.upfrontOnly })
          }
          className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-3.5 text-xs font-semibold transition-colors md:min-h-[36px] md:px-3 ${
            filters.upfrontOnly
              ? "border-indigo-500 bg-indigo-100 text-indigo-900"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
          }`}
        >
          Upfront only
        </button>

        {isFiltered ? (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-1 rounded-full px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 md:min-h-[36px] md:px-2.5"
          >
            <X className="h-3.5 w-3.5" />
            Clear ({filteredCount}/{totalCount})
          </button>
        ) : null}
      </div>
    </div>
  );
}
