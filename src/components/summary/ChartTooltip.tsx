"use client";

import { formatMinorToDisplay } from "@/lib/finance/engine";
import type { CurrencyCode } from "@/lib/finance/types";

interface TooltipEntry {
  name?: string | number;
  value?: number | string;
  color?: string;
  fill?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
  currency: CurrencyCode;
  formatName?: (rawName: string) => string;
}

/**
 * Compact viewport-safe tooltip shared across Recharts summary charts.
 */
export function ChartTooltip({
  active,
  payload,
  label,
  currency,
  formatName,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const heading =
    label !== undefined && label !== null && String(label).trim() !== ""
      ? String(label)
      : payload[0]?.name !== undefined
        ? String(payload[0].name)
        : "";

  return (
    <div className="max-w-[180px] rounded-xl border border-slate-200 bg-white/95 px-2.5 py-2 text-xs text-slate-800 shadow-md whitespace-normal break-words">
      {heading ? (
        <p className="mb-1 font-semibold text-slate-900">{heading}</p>
      ) : null}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const rawName = String(entry.name ?? "");
          const displayName = formatName ? formatName(rawName) : rawName;
          const displayVal =
            typeof entry.value === "number"
              ? formatMinorToDisplay(entry.value, currency)
              : String(entry.value ?? "");
          const dotColor = entry.color ?? entry.fill ?? "#4F46E5";

          return (
            <div
              key={`${rawName}-${idx}`}
              className="flex items-center justify-between gap-2"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 text-slate-600">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: dotColor }}
                />
                <span className="truncate">{displayName}</span>
              </span>
              <span className="shrink-0 font-mono font-bold whitespace-nowrap text-slate-900 tabular-nums">
                {displayVal}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
