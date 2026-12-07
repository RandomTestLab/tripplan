"use client";

import { useState } from "react";
import {
  Bike,
  Bus,
  Car,
  ChevronDown,
  Footprints,
  Plane,
  Plus,
  TrainFront,
} from "lucide-react";
import type { LegRecord, TravelMode } from "@/lib/client/types";

export const TRAVEL_MODE_OPTIONS: Array<{
  mode: TravelMode;
  label: string;
  icon: typeof Car;
}> = [
  { mode: "car", label: "Car / Cab", icon: Car },
  { mode: "bus", label: "Bus", icon: Bus },
  { mode: "train", label: "Train", icon: TrainFront },
  { mode: "flight", label: "Flight", icon: Plane },
  { mode: "bike", label: "Bike / Two-Wheeler", icon: Bike },
  { mode: "walking", label: "Walking", icon: Footprints },
];

export function getTravelModeMeta(mode: TravelMode) {
  return (
    TRAVEL_MODE_OPTIONS.find((item) => item.mode === mode) ??
    TRAVEL_MODE_OPTIONS[0]
  );
}

interface LegConnectorProps {
  leg: LegRecord;
  canEdit: boolean;
  busy: boolean;
  onChangeMode: (leg: LegRecord, mode: TravelMode) => Promise<void>;
  onInsertBetween: () => void;
}

export function LegConnector({
  leg,
  canEdit,
  busy,
  onChangeMode,
  onInsertBetween,
}: LegConnectorProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const current = getTravelModeMeta(leg.travelMode);
  const CurrentIcon = current.icon;

  return (
    <div className="relative pl-5 sm:pl-7">
      <div
        aria-hidden="true"
        className="absolute top-0 bottom-0 left-[23px] w-0.5 bg-slate-200 sm:left-[31px]"
      />

      <div className="relative flex flex-wrap items-center gap-2 py-2.5 pl-6">
        <button
          type="button"
          disabled={!canEdit || busy}
          onClick={() => setPickerOpen((prev) => !prev)}
          aria-expanded={pickerOpen}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            canEdit
              ? "border-slate-200 bg-white text-slate-800 shadow-2xs hover:border-indigo-300 hover:bg-indigo-50/40"
              : "border-slate-200 bg-slate-100 text-slate-600"
          } disabled:cursor-not-allowed`}
        >
          <CurrentIcon className="h-4 w-4 text-indigo-600" />
          <span>{current.label}</span>
          {canEdit ? (
            <ChevronDown
              className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                pickerOpen ? "rotate-180" : ""
              }`}
            />
          ) : null}
        </button>

        {canEdit ? (
          <button
            type="button"
            disabled={busy}
            onClick={onInsertBetween}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-dashed border-slate-300 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Stop
          </button>
        ) : null}
      </div>

      {pickerOpen && canEdit ? (
        <div className="mb-2 ml-6 grid max-w-md grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-md sm:grid-cols-3">
          {TRAVEL_MODE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = option.mode === leg.travelMode;
            return (
              <button
                key={option.mode}
                type="button"
                disabled={busy}
                onClick={async () => {
                  setPickerOpen(false);
                  if (option.mode !== leg.travelMode) {
                    await onChangeMode(leg, option.mode);
                  }
                }}
                className={`flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                  selected
                    ? "bg-indigo-600 text-white"
                    : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{option.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
