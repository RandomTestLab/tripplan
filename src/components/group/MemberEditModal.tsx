"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import {
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from "@/lib/client/datetime";
import type { MemberRecord } from "@/lib/client/types";
import type { MemberRole } from "@/lib/finance/types";

export interface MemberEditSubmitPayload {
  role: MemberRole;
  joinedAt: string;
  leftAt: string | null;
  recalculateExistingSplits: boolean;
  expectedVersion: number;
}

interface MemberEditModalProps {
  open: boolean;
  onClose: () => void;
  member: MemberRecord | null;
  prefillLeftNow: boolean;
  timezone: string;
  submitting: boolean;
  serverError: string | null;
  onSubmit: (payload: MemberEditSubmitPayload) => Promise<void>;
}

export function MemberEditModal({
  open,
  onClose,
  member,
  prefillLeftNow,
  timezone,
  submitting,
  serverError,
  onSubmit,
}: MemberEditModalProps) {
  const [role, setRole] = useState<MemberRole>("MEMBER");
  const [joinedInput, setJoinedInput] = useState("");
  const [leftInput, setLeftInput] = useState("");
  const [recalculate, setRecalculate] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !member) return;
    setLocalError(null);
    setRole(member.role);
    setJoinedInput(isoToLocalDateTimeInput(member.joinedAt, timezone));
    if (member.leftAt) {
      setLeftInput(isoToLocalDateTimeInput(member.leftAt, timezone));
    } else if (prefillLeftNow) {
      setLeftInput(
        isoToLocalDateTimeInput(new Date().toISOString(), timezone)
      );
    } else {
      setLeftInput("");
    }
    setRecalculate(true);
  }, [open, member, prefillLeftNow, timezone]);

  if (!member) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!member) return;
    setLocalError(null);

    const joinedIso = localDateTimeInputToIso(joinedInput, timezone);
    if (!joinedIso) {
      setLocalError("Valid join date & time is required.");
      return;
    }

    const leftIso = leftInput.trim()
      ? localDateTimeInputToIso(leftInput, timezone)
      : null;
    if (leftInput.trim() && !leftIso) {
      setLocalError("Invalid exit date & time.");
      return;
    }

    if (leftIso && new Date(leftIso).getTime() < new Date(joinedIso).getTime()) {
      setLocalError("Exit time must be on or after join time.");
      return;
    }

    await onSubmit({
      role,
      joinedAt: joinedIso,
      leftAt: leftIso,
      recalculateExistingSplits: recalculate,
      expectedVersion: member.version,
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Manage ${member.name}`}
      subtitle={`Membership timestamps in ${timezone} (v${member.version})`}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-700">
            Role
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(["MEMBER", "ADMIN"] as MemberRole[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setRole(option)}
                className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                  role === option
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {option === "ADMIN" ? "Trip Admin" : "Member"}
              </button>
            ))}
          </div>
        </div>

        <Input
          label="Joined At"
          type="datetime-local"
          value={joinedInput}
          onChange={(e) => setJoinedInput(e.target.value)}
          required
        />

        <div className="space-y-2">
          <Input
            label="Left At (leave blank while active)"
            type="datetime-local"
            value={leftInput}
            onChange={(e) => setLeftInput(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setLeftInput(
                  isoToLocalDateTimeInput(new Date().toISOString(), timezone)
                )
              }
              className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Set Exit to Now
            </button>
            {leftInput ? (
              <button
                type="button"
                onClick={() => setLeftInput("")}
                className="min-h-[36px] rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                Reactivate (Clear Exit)
              </button>
            ) : null}
          </div>
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={recalculate}
            onChange={(e) => setRecalculate(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>
            <strong>Recalculate existing equal splits</strong> — automatically
            remove this member from non-override, non-upfront equal expenses
            outside their updated dates.
          </span>
        </label>

        {localError || serverError ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {localError ?? serverError}
          </p>
        ) : null}

        <div className="mt-1 flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? "Saving..." : "Save Member"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
