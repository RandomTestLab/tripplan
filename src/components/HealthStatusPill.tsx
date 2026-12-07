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
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then(async (res) => {
        const body = (await res.json()) as {
          ok?: boolean;
          db?: string;
          ts?: string;
          error?: { message?: string };
        };
        if (!active) return;
        if (res.ok && body.ok && body.db === "up") {
          setHealth({ status: "up", ts: body.ts ?? new Date().toISOString() });
        } else {
          setHealth({
            status: "down",
            message: body.error?.message ?? "Database unavailable",
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setHealth({ status: "down", message: "Health endpoint unreachable" });
      });

    return () => {
      active = false;
    };
  }, []);

  if (health.status === "loading") {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-xs">
        <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400" />
        Checking database health...
      </div>
    );
  }

  if (health.status === "up") {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-medium text-emerald-700">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        Database Online • {health.ts}
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-medium text-rose-700">
      <span className="h-2 w-2 rounded-full bg-rose-500" />
      {health.message}
    </div>
  );
}
