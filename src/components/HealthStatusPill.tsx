"use client";

import { useEffect, useState } from "react";

type HealthState =
  | { status: "loading" }
  | { status: "up"; ts: string }
  | { status: "down"; message: string };

/**
 * Displays live connectivity status from GET /api/health on the landing scaffold.
 */
export function HealthStatusPill() {
  const [health, setHealth] = useState<HealthState>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json()) as {
          ok?: boolean;
          db?: string;
          ts?: string;
          error?: { message?: string };
        };
        if (controller.signal.aborted) return;
        if (res.ok && body.ok && body.db === "up") {
          setHealth({ status: "up", ts: body.ts ?? new Date().toISOString() });
        } else {
          setHealth({
            status: "down",
            message: body.error?.message ?? "Database unavailable",
          });
        }
      })
      .catch((err: unknown) => {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setHealth({ status: "down", message: "Health endpoint unreachable" });
      });

    return () => {
      controller.abort();
    };
  }, []);

  if (health.status === "loading") {
    return (
      <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium whitespace-nowrap text-slate-600 shadow-xs sm:px-3.5 sm:py-1.5">
        <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-slate-400" />
        <span className="sm:hidden">Checking DB...</span>
        <span className="hidden sm:inline">Checking database health...</span>
      </div>
    );
  }

  if (health.status === "up") {
    return (
      <div
        title={`Database Online • ${health.ts}`}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium whitespace-nowrap text-emerald-700 sm:px-3.5 sm:py-1.5"
      >
        <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
        <span className="sm:hidden">DB Online</span>
        <span className="hidden sm:inline md:hidden">Database Online</span>
        <span className="hidden md:inline">Database Online • {health.ts}</span>
      </div>
    );
  }

  return (
    <div
      title={health.message}
      className="inline-flex max-w-[170px] shrink-0 items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 sm:max-w-none sm:px-3.5 sm:py-1.5"
    >
      <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500" />
      <span className="truncate">{health.message}</span>
    </div>
  );
}
