"use client";

import { useCallback, useMemo, useState } from "react";
import { Check, Copy, Lock, Pencil, UserMinus, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useCopyFeedback } from "@/hooks/useCopyFeedback";
import {
  ClientApiError,
  getStoredMemberToken,
  updateMember,
} from "@/lib/client/api";
import { formatStopDateTime } from "@/lib/client/datetime";
import type {
  MemberRecord,
  TripRecord,
  TripSummary,
} from "@/lib/client/types";
import { formatMinorToDisplay } from "@/lib/finance/engine";
import {
  MemberEditModal,
  type MemberEditSubmitPayload,
} from "./MemberEditModal";

interface GroupTabProps {
  trip: TripRecord;
  currentMember: MemberRecord;
  members: MemberRecord[];
  summary: TripSummary;
  onRefresh: () => Promise<void>;
  onToast: (
    tone: "success" | "error" | "info" | "warning",
    text: string
  ) => void;
}

export function GroupTab({
  trip,
  currentMember,
  members,
  summary,
  onRefresh,
  onToast,
}: GroupTabProps) {
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);
  const [prefillLeftNow, setPrefillLeftNow] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const { copiedKey, copyText } = useCopyFeedback<"reconnect">();
  const copiedReconnect = copiedKey === "reconnect";

  const isAdmin = currentMember.role === "ADMIN";
  const isClosed = trip.status === "CLOSED";
  const canManage = isAdmin && !isClosed;

  const balanceByMemberId = useMemo(
    () => new Map(summary.balances.map((b) => [b.memberId, b.netMinor])),
    [summary.balances]
  );

  const openMemberModal = useCallback(
    (member: MemberRecord, leftNow: boolean) => {
      setEditingMember(member);
      setPrefillLeftNow(leftNow);
      setModalError(null);
      setModalOpen(true);
    },
    []
  );

  const handleCopyMyReconnect = useCallback(async () => {
    const token = getStoredMemberToken(trip.id);
    if (!token || typeof window === "undefined") {
      onToast(
        "info",
        "Reconnect token is stored in an HttpOnly cookie; use Invite link or reopen via your saved link."
      );
      return;
    }
    const url = `${window.location.origin}/t/${trip.id}?token=${encodeURIComponent(token)}`;
    const ok = await copyText("reconnect", url);
    if (ok) {
      onToast("success", "Personal reconnect link copied.");
    } else {
      onToast("error", "Clipboard access unavailable.");
    }
  }, [copyText, onToast, trip.id]);

  async function handleSaveMember(payload: MemberEditSubmitPayload) {
    if (!editingMember) return;
    setBusy(true);
    setModalError(null);
    try {
      const res = await updateMember(trip.id, editingMember.id, payload);
      await onRefresh();
      setModalOpen(false);

      if (res.recalculatedExpenseIds.length > 0) {
        onToast(
          "info",
          `Updated ${res.member.name} and recalculated ${res.recalculatedExpenseIds.length} equal expense(s).`
        );
      } else if (res.warnings.length > 0) {
        onToast("warning", res.warnings[0]);
      } else {
        onToast("success", `Updated ${res.member.name}.`);
      }
    } catch (err) {
      if (err instanceof ClientApiError && err.code === "VERSION_CONFLICT") {
        onToast(
          "warning",
          "Updated by another member — showing latest version"
        );
        const currentRecord = err.details?.currentRecord as
          | MemberRecord
          | undefined;
        if (currentRecord) {
          setEditingMember(currentRecord);
        }
        setModalError(
          "Updated by another member — latest details loaded above."
        );
        await onRefresh();
      } else {
        setModalError(
          err instanceof Error ? err.message : "Failed to update member."
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              Trip Group
            </h2>
            <Badge tone="neutral">
              <Users className="h-3 w-3" />
              {members.length}
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            Membership windows determine automatic inclusion on non-upfront
            expenses.
          </p>
        </div>
      </div>

      {isClosed ? (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          <Lock className="h-4 w-4 shrink-0" />
          Member roles and timestamps are locked while this trip is closed.
        </div>
      ) : null}

      <div className="space-y-2.5">
        {members.map((member) => {
          const isMe = member.id === currentMember.id;
          const netMinor = balanceByMemberId.get(member.id) ?? 0;
          const joinedText = formatStopDateTime(member.joinedAt, trip.timezone);
          const leftText = member.leftAt
            ? formatStopDateTime(member.leftAt, trip.timezone)
            : null;

          return (
            <div
              key={member.id}
              className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: member.avatarColor }}
                  />
                  <span className="truncate text-sm font-bold text-slate-900">
                    {member.name}
                    {isMe ? " (You)" : ""}
                  </span>
                  <Badge
                    tone={member.role === "ADMIN" ? "indigo" : "neutral"}
                  >
                    {member.role}
                  </Badge>
                  {member.leftAt ? (
                    <Badge tone="amber">
                      Left
                      {netMinor !== 0 ? (
                        <span className="font-mono tabular-nums">
                          • {netMinor < 0 ? "Owes" : "Owed"}{" "}
                          {formatMinorToDisplay(
                            Math.abs(netMinor),
                            trip.baseCurrency
                          )}
                        </span>
                      ) : null}
                    </Badge>
                  ) : (
                    <Badge tone="emerald">Active</Badge>
                  )}
                </div>

                <p className="text-xs text-slate-500">
                  Joined:{" "}
                  <span className="font-mono text-slate-700">{joinedText}</span>
                  {leftText ? (
                    <>
                      {" "}
                      • Left:{" "}
                      <span className="font-mono text-slate-700">
                        {leftText}
                      </span>
                    </>
                  ) : null}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                {isMe ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCopyMyReconnect()}
                  >
                    {copiedReconnect ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied Link
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Reconnect Link
                      </>
                    )}
                  </Button>
                ) : null}

                {canManage ? (
                  <>
                    {!member.leftAt ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => openMemberModal(member, true)}
                      >
                        <UserMinus className="h-3.5 w-3.5 text-amber-600" />
                        Mark Left
                      </Button>
                    ) : null}
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => openMemberModal(member, false)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <MemberEditModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        member={editingMember}
        prefillLeftNow={prefillLeftNow}
        timezone={trip.timezone}
        submitting={busy}
        serverError={modalError}
        onSubmit={handleSaveMember}
      />
    </section>
  );
}
