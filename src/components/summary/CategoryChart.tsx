"use client";

import { useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import type {
  CategoryTotal,
  CurrencyCode,
  ExpenseCategory,
} from "@/lib/finance/types";
import { ChartTooltip } from "./ChartTooltip";

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  stay: "#4F46E5",
  food: "#F59E0B",
  transport: "#0EA5E9",
  activities: "#10B981",
  shopping: "#EC4899",
  other: "#64748B",
};

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  stay: "Stay",
  food: "Food",
  transport: "Transport",
  activities: "Activities",
  shopping: "Shopping",
  other: "Other",
};

export function CategoryChart({
  categories,
  currency,
}: {
  categories: CategoryTotal[];
  currency: CurrencyCode;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const nonZero = categories.filter((c) => c.totalMinor > 0);
  const chartData = nonZero.map((c) => ({
    name: CATEGORY_LABELS[c.category],
    category: c.category,
    value: c.totalMinor,
    percentage: c.percentage,
  }));

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      <h3 className="text-base font-bold text-slate-900">
        Category Breakdown
      </h3>
      <p className="text-xs text-slate-500">
        Share of total spend across the 6 expense categories.
      </p>

      <div className="mt-4 grid grid-cols-1 items-center gap-4 lg:grid-cols-2">
        <div className="h-[240px] w-full min-w-0">
          {!mounted ? (
            <Skeleton className="h-[240px] w-full rounded-2xl" />
          ) : nonZero.length === 0 ? (
            <div className="flex h-[240px] items-center justify-center rounded-2xl border border-dashed border-slate-200 text-xs text-slate-400">
              No category spend yet
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={2}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.category}
                      fill={CATEGORY_COLORS[entry.category]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  allowEscapeViewBox={{ x: false, y: false }}
                  wrapperStyle={{
                    zIndex: 20,
                    maxWidth: "185px",
                    pointerEvents: "none",
                  }}
                  content={<ChartTooltip currency={currency} />}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="space-y-2">
          {categories.map((cat) => (
            <div
              key={cat.category}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: CATEGORY_COLORS[cat.category] }}
                />
                <span className="font-semibold text-slate-800">
                  {CATEGORY_LABELS[cat.category]}
                </span>
                <span className="text-slate-400">({cat.count})</span>
              </div>
              <div className="flex items-center gap-2.5 font-mono tabular-nums">
                <span className="text-slate-500">
                  {cat.percentage.toFixed(2)}%
                </span>
                <span className="font-bold text-slate-900">
                  {formatMinorToDisplay(cat.totalMinor, currency)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
