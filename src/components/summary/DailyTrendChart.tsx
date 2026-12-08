"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  CURRENCY_META,
  type CurrencyCode,
  type DailySpendPoint,
} from "@/lib/finance/types";
import { ChartTooltip } from "./ChartTooltip";

const UTC_SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function formatYmdShort(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const date = new Date(Date.UTC(y, m - 1, d));
  return UTC_SHORT_DATE_FORMATTER.format(date);
}

function formatAxisMinor(minor: number, currency: CurrencyCode): string {
  const { symbol, decimals } = CURRENCY_META[currency];
  const majorInt = Math.round(minor / 10 ** decimals);
  if (majorInt >= 1000) {
    return `${symbol.trim()}${(majorInt / 1000).toFixed(1)}k`;
  }
  return `${symbol.trim()}${majorInt}`;
}

export function DailyTrendChart({
  dailyTrend,
  currency,
  timezone,
}: {
  dailyTrend: DailySpendPoint[];
  currency: CurrencyCode;
  timezone: string;
}) {
  const [mounted, setMounted] = useState(false);
  const [includeUpfront, setIncludeUpfront] = useState(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  const chartData = dailyTrend.map((point) => ({
    ...point,
    label: formatYmdShort(point.date),
  }));

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-900">
            Day-wise Spending Trend
          </h3>
          <p className="text-xs text-slate-500">
            Grouped by calendar date in {timezone}.
          </p>
        </div>

        <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={includeUpfront}
            onChange={(e) => setIncludeUpfront(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          Include upfront bookings
        </label>
      </div>

      <div className="mt-4 h-[260px] w-full min-w-0">
        {!mounted ? (
          <Skeleton className="h-[260px] w-full rounded-2xl" />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(val) => formatAxisMinor(Number(val), currency)}
                tick={{ fontSize: 11, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                allowEscapeViewBox={{ x: false, y: false }}
                wrapperStyle={{
                  zIndex: 20,
                  maxWidth: "185px",
                  pointerEvents: "none",
                }}
                content={
                  <ChartTooltip
                    currency={currency}
                    formatName={() =>
                      includeUpfront ? "Total Spend" : "On-Trip Spend"
                    }
                  />
                }
              />
              <Bar
                dataKey={includeUpfront ? "totalMinor" : "onTripMinor"}
                fill="#4F46E5"
                radius={[8, 8, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
