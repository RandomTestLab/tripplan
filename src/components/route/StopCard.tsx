"use client";

import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Clock,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import {
  formatDurationMinutes,
  formatStopDateTime,
} from "@/lib/client/datetime";
import type { StopRecord } from "@/lib/client/types";

interface StopCardProps {
  stop: StopRecord;
  index: number;
  totalStops: number;
  timezone: string;
  canEdit: boolean;
  busy: boolean;
  hasOverlapWarning: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function StopCard({
  stop,
  index,
  totalStops,
  timezone,
  canEdit,
  busy,
  hasOverlapWarning,
  onMoveUp,
  onMoveDown,
  onEdit,
  onDelete,
}: StopCardProps) {
  const isOrigin = index === 0;
  const isDestination = index === totalStops - 1;
  const badgeLabel = isOrigin
    ? "Origin"
    : isDestination
      ? "Destination"
      : `Stop #${index}`;

  const arrivalText = formatStopDateTime(stop.plannedArrival, timezone);
  const departureText = formatStopDateTime(stop.plannedDeparture, timezone);
  const durationText = formatDurationMinutes(stop.durationMinutes);
  const deleteDisabled = !canEdit || busy || totalStops <= 2;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                isOrigin || isDestination
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {isOrigin ? (
                <MapPin className="h-3.5 w-3.5" />
              ) : (
                index + 1
              )}
            </span>
            <h3 className="truncate text-base font-bold text-slate-900">
              {stop.name}
            </h3>
            <Badge tone={isOrigin || isDestination ? "indigo" : "neutral"}>
              {badgeLabel}
            </Badge>
            {hasOverlapWarning ? (
              <Badge tone="amber">
                <AlertTriangle className="h-3 w-3" />
                Overlapping times
              </Badge>
            ) : null}
          </div>

          {arrivalText || departureText || durationText ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
              {arrivalText ? (
                <span>
                  <strong className="font-semibold text-slate-700">Arr:</strong>{" "}
                  <span className="font-mono tabular-nums">{arrivalText}</span>
                </span>
              ) : null}
              {departureText ? (
                <span>
                  <strong className="font-semibold text-slate-700">Dep:</strong>{" "}
                  <span className="font-mono tabular-nums">
                    {departureText}
                  </span>
                </span>
              ) : null}
              {durationText ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                  <Clock className="h-3 w-3 text-slate-500" />
                  {durationText}
                </span>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-400">
              No planned times set yet
            </p>
          )}

          {stop.notes ? (
            <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
              {stop.notes}
            </p>
          ) : null}
        </div>

        {canEdit ? (
          <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
            <button
              type="button"
              disabled={busy || index === 0}
              onClick={onMoveUp}
              aria-label={`Move ${stop.name} up`}
              title="Move up"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={busy || index === totalStops - 1}
              onClick={onMoveDown}
              aria-label={`Move ${stop.name} down`}
              title="Move down"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onEdit}
              aria-label={`Edit ${stop.name}`}
              title="Edit stop"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={deleteDisabled}
              onClick={onDelete}
              aria-label={`Delete ${stop.name}`}
              title={
                totalStops <= 2
                  ? "At least 2 stops are required"
                  : "Delete stop"
              }
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:border-slate-200 disabled:hover:bg-white"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
