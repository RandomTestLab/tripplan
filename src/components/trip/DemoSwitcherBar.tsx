"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { impersonateDemoMember } from "@/lib/client/api";
import type { MemberRecord, TripRecord } from "@/lib/client/types";

interface DemoSwitcherBarProps {
  trip: TripRecord;
  currentMember: MemberRecord;
  members: MemberRecord[];
  onSwitched: () => Promise<void>;
  onToast: (
    tone: "success" | "error" | "info" | "warning",
    text: string
  ) => void;
}

function getMemberTag(member: MemberRecord, tripStartDate: string): string {
  if (member.role === "ADMIN") return " (Admin)";
  if (member.leftAt) return " (Left)";
  const startMs = Date.parse(`${tripStartDate}T00:00:00Z`);
  const joinedMs = Date.parse(member.joinedAt);
  if (
    !Number.isNaN(startMs) &&
    !Number.isNaN(joinedMs) &&
    joinedMs - startMs > 24 * 60 * 60 * 1000
  ) {
    const dayNum = Math.floor((joinedMs - startMs) / (24 * 60 * 60 * 1000)) + 1;
    return ` (Joined Day ${dayNum})`;
  }
  return "";
}

export function DemoSwitcherBar({
  trip,
  currentMember,
  members,
  onSwitched,
  onToast,
}: DemoSwitcherBarProps) {
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  if (!trip.isDemo) return null;

  async function handleSwitch(member: MemberRecord) {
    if (member.id === currentMember.id || switchingId) return;
    setSwitchingId(member.id);
    try {
      await impersonateDemoMember(trip.id, member.id);
      await onSwitched();
      onToast(
        "info",
        `Viewing demo as ${member.name} (${member.role === "ADMIN" ? "Admin" : "Member"}).`
      );
    } catch (err) {
      onToast(
        "error",
        err instanceof Error ? err.message : "Failed to switch demo member."
      );
    } finally {
      setSwitchingId(null);
    }
  }

  return (
    <div className="no-print border-b border-indigo-200 bg-indigo-50/85">
      <div className="mx-auto flex max-w-[1120px] flex-nowrap items-center gap-2 overflow-x-auto px-4 py-2 sm:flex-wrap sm:overflow-visible">
        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-bold text-indigo-800">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          <span className="sm:hidden">View as:</span>
          <span className="hidden sm:inline">Evaluator Mode — View as:</span>
        </span>
        <div className="flex flex-nowrap items-center gap-1.5 sm:flex-wrap">
          {members.map((member) => {
            const active = member.id === currentMember.id;
            const busy = switchingId === member.id;
            return (
              <button
                key={member.id}
                type="button"
                disabled={Boolean(switchingId)}
                onClick={() => void handleSwitch(member)}
                className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-2xs"
                    : "border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-100/70"
                } disabled:opacity-60`}
              >
                {busy
                  ? "Switching..."
                  : `${member.name}${getMemberTag(member, trip.startDate)}`}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
