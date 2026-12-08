"use client";

import Link from "next/link";
import { ArrowLeft, RefreshCw, Share2 } from "lucide-react";
import type { MemberRecord, TripRecord } from "@/lib/client/types";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

interface TripHeaderProps {
  trip: TripRecord;
  currentMember: MemberRecord;
  refreshing: boolean;
  lastSyncedAt: Date | null;
  syncWarning: string | null;
  onRefresh: () => void;
  onOpenInvite: () => void;
}

function formatSyncTime(date: Date | null): string {
  if (!date) return "Syncing...";
  return `Synced ${date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })}`;
}

export function TripHeader({
  trip,
  currentMember,
  refreshing,
  lastSyncedAt,
  syncWarning,
  onRefresh,
  onOpenInvite,
}: TripHeaderProps) {
  return (
    <header className="relative z-10 border-b border-slate-200 bg-white/95 backdrop-blur-sm md:sticky md:top-0">
      <div className="mx-auto max-w-[1120px] px-3 py-2.5 sm:px-4 sm:py-3">
        {/* Row 1: Single-line action bar */}
        <div className="flex items-center gap-2">
          <Link
            href="/"
            aria-label="Back to WayLedger Home"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 sm:h-10 sm:w-10"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>

          <h1 className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
            {trip.name}
          </h1>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh trip data"
              title={syncWarning ?? formatSyncTime(lastSyncedAt)}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:h-10 sm:px-3"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  syncWarning
                    ? "bg-amber-500"
                    : refreshing
                      ? "animate-pulse bg-indigo-500"
                      : "bg-emerald-500"
                }`}
              />
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden whitespace-nowrap sm:inline">
                {syncWarning
                  ? "Retry Sync"
                  : refreshing
                    ? "Syncing..."
                    : formatSyncTime(lastSyncedAt)}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenInvite}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium whitespace-nowrap text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 active:bg-slate-100 sm:h-10 sm:px-3 sm:text-sm"
            >
              <Share2 className="h-3.5 w-3.5 text-indigo-600 sm:h-4 sm:w-4" />
              <span>Invite</span>
            </button>
          </div>
        </div>

        {/* Row 2: Full-width metadata & identity below Row 1 */}
        <div className="mt-1.5 w-full">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span>
              {trip.origin} → {trip.destination}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              •
            </span>
            <span className="whitespace-nowrap">
              {trip.startDate} to {trip.endDate}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              •
            </span>
            <span className="font-medium text-slate-600">
              {trip.baseCurrency}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              •
            </span>
            <span className="font-mono text-[11px] whitespace-nowrap text-slate-500">
              Code: {trip.joinCode}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge tone={trip.status === "OPEN" ? "emerald" : "neutral"}>
              {trip.status}
            </Badge>
            {trip.isDemo ? <Badge tone="indigo">Demo</Badge> : null}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-600">
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: currentMember.avatarColor }}
              />
              <span>
                Signed in as{" "}
                <strong className="font-semibold text-slate-800">
                  {currentMember.name}
                </strong>{" "}
                · {currentMember.role}
              </span>
            </span>
            {currentMember.leftAt ? (
              <Badge tone="amber">Left</Badge>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
