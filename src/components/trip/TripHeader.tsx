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
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-2 px-4 py-2.5 sm:gap-2.5 sm:py-3">
        <div className="flex items-start justify-between gap-2 sm:items-center">
          <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
            <Link
              href="/"
              aria-label="Back to WayLedger Home"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h1 className="text-base leading-snug font-bold tracking-tight text-slate-900 sm:truncate sm:text-lg">
                  {trip.name}
                </h1>
                <Badge tone={trip.status === "OPEN" ? "emerald" : "neutral"}>
                  {trip.status}
                </Badge>
                {trip.isDemo ? <Badge tone="indigo">Demo</Badge> : null}
              </div>
              <p className="mt-0.5 text-xs leading-snug text-slate-500 sm:truncate">
                {trip.origin} → {trip.destination} • {trip.startDate} to{" "}
                {trip.endDate} • {trip.baseCurrency}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh trip data"
              title={syncWarning ?? formatSyncTime(lastSyncedAt)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 sm:w-auto sm:px-3"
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

            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenInvite}
              className="shrink-0 whitespace-nowrap"
            >
              <Share2 className="h-4 w-4 text-indigo-600" />
              <span>Invite</span>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: currentMember.avatarColor }}
            />
            <span className="truncate">
              Signed in as{" "}
              <strong className="font-semibold text-slate-800">
                {currentMember.name}
              </strong>
            </span>
            <Badge
              tone={currentMember.role === "ADMIN" ? "indigo" : "neutral"}
            >
              {currentMember.role}
            </Badge>
            {currentMember.leftAt ? (
              <Badge tone="amber">Left</Badge>
            ) : null}
          </div>
          <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-slate-400">
            Code: {trip.joinCode}
          </span>
        </div>
      </div>
    </header>
  );
}
