"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  formatDurationMinutes,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from "@/lib/client/datetime";
import type { StopRecord } from "@/lib/client/types";

export interface StopEditorSaveInput {
  name: string;
  plannedArrival: string | null;
  plannedDeparture: string | null;
  durationMinutes: number | null;
  notes: string;
  expectedVersion?: number;
}

interface StopEditorModalProps {
  open: boolean;
  onClose: () => void;
  timezone: string;
  editingStop: StopRecord | null;
  insertContextLabel?: string;
  submitting: boolean;
  errorMessage: string | null;
  onSave: (payload: StopEditorSaveInput) => Promise<void>;
}

export function StopEditorModal({
  open,
  onClose,
  timezone,
  editingStop,
  insertContextLabel,
  submitting,
  errorMessage,
  onSave,
}: StopEditorModalProps) {
  const [name, setName] = useState("");
  const [arrivalInput, setArrivalInput] = useState("");
  const [departureInput, setDepartureInput] = useState("");
  const [durationInput, setDurationInput] = useState("");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  // Sync form fields whenever modal opens or editingStop updates (e.g. after 409 reload).
  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    if (editingStop) {
      setName(editingStop.name);
      setArrivalInput(
        isoToLocalDateTimeInput(editingStop.plannedArrival, timezone)
      );
      setDepartureInput(
        isoToLocalDateTimeInput(editingStop.plannedDeparture, timezone)
      );
      setDurationInput(
        editingStop.durationMinutes !== null
          ? String(editingStop.durationMinutes)
          : ""
      );
      setNotes(editingStop.notes);
    } else {
      setName("");
      setArrivalInput("");
      setDepartureInput("");
      setDurationInput("");
      setNotes("");
    }
  }, [open, editingStop, timezone]);

  const computedStay = useMemo(() => {
    const arrIso = localDateTimeInputToIso(arrivalInput, timezone);
    const depIso = localDateTimeInputToIso(departureInput, timezone);
    if (arrIso && depIso) {
      const diffMins = Math.round(
        (new Date(depIso).getTime() - new Date(arrIso).getTime()) / 60000
      );
      return {
        isValid: diffMins >= 0,
        minutes: diffMins,
        label: diffMins >= 0 ? formatDurationMinutes(diffMins) : "Invalid",
      };
    }
    return null;
  }, [arrivalInput, departureInput, timezone]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLocalError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError("Stop name is required.");
      return;
    }

    const plannedArrival = arrivalInput.trim()
      ? localDateTimeInputToIso(arrivalInput, timezone)
      : null;
    if (arrivalInput.trim() && !plannedArrival) {
      setLocalError("Invalid arrival date/time.");
      return;
    }

    const plannedDeparture = departureInput.trim()
      ? localDateTimeInputToIso(departureInput, timezone)
      : null;
    if (departureInput.trim() && !plannedDeparture) {
      setLocalError("Invalid departure date/time.");
      return;
    }

    if (
      plannedArrival &&
      plannedDeparture &&
      new Date(plannedDeparture).getTime() < new Date(plannedArrival).getTime()
    ) {
      setLocalError("Departure must be on or after arrival.");
      return;
    }

    let durationMinutes: number | null = null;
    if (computedStay && computedStay.isValid) {
      durationMinutes = computedStay.minutes;
    } else if (durationInput.trim() !== "") {
      const parsed = Number(durationInput.trim());
      if (!Number.isInteger(parsed) || parsed < 0) {
        setLocalError("Duration must be a non-negative whole number of minutes.");
        return;
      }
      durationMinutes = parsed;
    }

    await onSave({
      name: trimmedName,
      plannedArrival,
      plannedDeparture,
      durationMinutes,
      notes,
      expectedVersion: editingStop?.version,
    });
  }

  const title = editingStop ? `Edit ${editingStop.name}` : "Add Route Stop";
  const subtitle = editingStop
    ? `Times shown in ${timezone} (v${editingStop.version})`
    : insertContextLabel ?? `Times shown in ${timezone}`;

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <Input
          label="Stop Name"
          placeholder="e.g. Mysuru"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={140}
          autoFocus
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Planned Arrival"
            type="datetime-local"
            value={arrivalInput}
            onChange={(e) => setArrivalInput(e.target.value)}
          />
          <Input
            label="Planned Departure"
            type="datetime-local"
            value={departureInput}
            onChange={(e) => setDepartureInput(e.target.value)}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Input
            label="Duration of Stay (minutes)"
            type="number"
            min={0}
            step={1}
            placeholder="e.g. 180"
            value={
              computedStay && computedStay.isValid
                ? String(computedStay.minutes)
                : durationInput
            }
            disabled={Boolean(computedStay && computedStay.isValid)}
            onChange={(e) => setDurationInput(e.target.value)}
            hint={
              computedStay && computedStay.isValid
                ? `Auto-calculated from arrival & departure: ${computedStay.label}`
                : "Leave departure blank and enter arrival + duration to auto-calculate departure."
            }
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="stop-notes"
            className="text-xs font-semibold tracking-wide text-slate-700"
          >
            Notes
          </label>
          <textarea
            id="stop-notes"
            rows={3}
            maxLength={1000}
            placeholder="Pickup point, station, hotel check-in notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          />
        </div>

        {localError || errorMessage ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {localError ?? errorMessage}
          </p>
        ) : null}

        <div className="mt-1 flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting
              ? "Saving..."
              : editingStop
                ? "Save Changes"
                : "Add Stop"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
