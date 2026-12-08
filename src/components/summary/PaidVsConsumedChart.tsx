"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Skeleton } from "@/components/ui/Skeleton";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import {
  CURRENCY_META,
  type CurrencyCode,
  type MemberBalance,
} from "@/lib/finance/types";
import { ChartTooltip } from "./ChartTooltip";

function formatAxisMinor(minor: number, currency: CurrencyCode): string {
  const { symbol, decimals } = CURRENCY_META[currency];
  const majorInt = Math.round(minor / 10 ** decimals);
  if (majorInt >= 1000) {
    return `${symbol.trim()}${(majorInt / 1000).toFixed(1)}k`;
  }
  return `${symbol.trim()}${majorInt}`;
}

export function PaidVsConsumedChart({
  paidVsConsumed,
  currency,
}: {
  paidVsConsumed: MemberBalance[];
  currency: CurrencyCode;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
      <h3 className="text-base font-bold text-slate-900">
        Paid vs. Consumed per Person
      </h3>
      <p className="text-xs text-slate-500">
        Compare what each traveler paid upfront/on-trip against their share.
      </p>

      <div className="mt-4 h-[260px] w-full min-w-0">
        {!mounted ? (
          <Skeleton className="h-[260px] w-full rounded-2xl" />
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart
              data={paidVsConsumed}
              margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                dataKey="name"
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
                    formatName={(rawName) =>
                      rawName === "paidMinor" ? "Paid" : "Consumed"
                    }
                  />
                }
              />
              <Legend
                formatter={(val) =>
                  val === "paidMinor" ? "Paid" : "Consumed"
                }
              />
              <Bar
                dataKey="paidMinor"
                name="paidMinor"
                fill="#4F46E5"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="consumedMinor"
                name="consumedMinor"
                fill="#0EA5E9"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3 font-semibold">Member</th>
              <th className="py-2 pr-3 text-right font-semibold">Paid</th>
              <th className="py-2 pr-3 text-right font-semibold">Consumed</th>
              <th className="py-2 text-right font-semibold">Net</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {paidVsConsumed.map((row) => (
              <tr key={row.memberId}>
                <td className="py-2 pr-3 font-semibold text-slate-800">
                  {row.name}
                </td>
                <td className="py-2 pr-3 text-right font-mono text-slate-700 tabular-nums">
                  {formatMinorToDisplay(row.paidMinor, currency)}
                </td>
                <td className="py-2 pr-3 text-right font-mono text-slate-700 tabular-nums">
                  {formatMinorToDisplay(row.consumedMinor, currency)}
                </td>
                <td
                  className={`py-2 text-right font-mono font-bold tabular-nums ${
                    row.netMinor > 0
                      ? "text-emerald-600"
                      : row.netMinor < 0
                        ? "text-rose-600"
                        : "text-slate-600"
                  }`}
                >
                  {row.netMinor > 0 ? "+" : ""}
                  {formatMinorToDisplay(row.netMinor, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
