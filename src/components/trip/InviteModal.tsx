"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, Link2 } from "lucide-react";
import { getStoredMemberToken } from "@/lib/client/api";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

interface InviteModalProps {
  open: boolean;
  onClose: () => void;
  tripId: string;
  tripName: string;
  joinCode: string;
  memberName: string;
}

export function InviteModal({
  open,
  onClose,
  tripId,
  tripName,
  joinCode,
  memberName,
}: InviteModalProps) {
  const [copiedField, setCopiedField] = useState<
    "code" | "link" | "reconnect" | null
  >(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  const joinUrl = `${origin}/join/${joinCode}`;
  const rawToken = getStoredMemberToken(tripId);
  const reconnectUrl = rawToken
    ? `${origin}/t/${tripId}?token=${encodeURIComponent(rawToken)}`
    : null;

  async function copyText(
    value: string,
    field: "code" | "link" | "reconnect"
  ) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts; value remains selectable.
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Invite to ${tripName}`}
      subtitle="Share the join code or link so others can join without a password."
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4">
          <p className="text-xs font-semibold tracking-wide text-indigo-700 uppercase">
            Trip Join Code
          </p>
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="font-mono text-2xl font-bold tracking-widest text-indigo-950 select-all">
              {joinCode}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void copyText(joinCode, "code")}
            >
              {copiedField === "code" ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Code
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Link2 className="h-3.5 w-3.5 text-indigo-600" />
            Shareable Invite Link
          </div>
          <p className="mt-1.5 truncate rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-700 select-all">
            {joinUrl}
          </p>
          <div className="mt-2.5 flex justify-end">
            <Button
              variant="primary"
              size="sm"
              onClick={() => void copyText(joinUrl, "link")}
            >
              {copiedField === "link" ? (
                <>
                  <Check className="h-4 w-4" />
                  Link Copied
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Copy Invite Link
                </>
              )}
            </Button>
          </div>
        </div>

        {reconnectUrl ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <KeyRound className="h-3.5 w-3.5 text-amber-600" />
              Personal Reconnect Link ({memberName})
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Open this link on another device to resume as {memberName}. Keep
              it private.
            </p>
            <div className="mt-2.5 flex justify-end">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void copyText(reconnectUrl, "reconnect")}
              >
                {copiedField === "reconnect" ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy Reconnect URL
                  </>
                )}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
