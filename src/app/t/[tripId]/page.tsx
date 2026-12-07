"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, MapPin, Receipt, Scale, Users } from "lucide-react";
import { WorkspaceNav, type WorkspaceTab } from "@/components/trip/BottomNav";
import { InviteModal } from "@/components/trip/InviteModal";
import { TripHeader } from "@/components/trip/TripHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { ToastStack, type ToastMessage } from "@/components/ui/Toast";
import {
  ClientApiError,
  setStoredMemberToken,
} from "@/lib/client/api";
import { useTripSync } from "@/lib/client/useTripSync";
import { formatMinorToDisplay } from "@/lib/finance/engine";

export default function TripWorkspacePage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = use(params);
  const [tokenReady, setTokenReady] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("expenses");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Capture personal reconnect token (?token=...) before initial fetch.
  useEffect(() => {
    const search = new URLSearchParams(window.location.search);
    const reconnectToken = search.get("token");
    if (reconnectToken) {
      setStoredMemberToken(tripId, reconnectToken);
      search.delete("token");
      const nextSearch = search.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`;
      window.history.replaceState({}, "", nextUrl);
    }
    setTokenReady(true);
  }, [tripId]);

  if (!tokenReady) {
    return (
      <div className="mx-auto max-w-[1120px] px-4 py-8">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="mt-4 h-48 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <TripWorkspaceInner
      tripId={tripId}
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      inviteOpen={inviteOpen}
      setInviteOpen={setInviteOpen}
      toasts={toasts}
      setToasts={setToasts}
    />
  );
}

function TripWorkspaceInner({
  tripId,
  activeTab,
  setActiveTab,
  inviteOpen,
  setInviteOpen,
  toasts,
  setToasts,
}: {
  tripId: string;
  activeTab: WorkspaceTab;
  setActiveTab: (tab: WorkspaceTab) => void;
  inviteOpen: boolean;
  setInviteOpen: (open: boolean) => void;
  toasts: ToastMessage[];
  setToasts: React.Dispatch<React.SetStateAction<ToastMessage[]>>;
}) {
  const {
    snapshot,
    summary,
    loading,
    refreshing,
    error,
    syncWarning,
    lastSyncedAt,
    refreshNow,
  } = useTripSync(tripId);

  if (loading && !snapshot) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="border-b border-slate-200 bg-white px-4 py-4">
          <div className="mx-auto max-w-[1120px]">
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
        <div className="mx-auto max-w-[1120px] space-y-4 px-4 py-6">
          <Skeleton className="h-12 w-72" />
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !snapshot || !summary) {
    const isAuthError =
      error instanceof ClientApiError &&
      (error.status === 401 || error.status === 403);
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
        <div className="w-full rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">
            {isAuthError ? "Session Required" : "Unable to Load Trip"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {error?.message ??
              "Please join this trip with its invite code or open your personal reconnect link."}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Button variant="primary" onClick={() => void refreshNow()}>
              Retry
            </Button>
            <Link href="/">
              <Button variant="secondary" fullWidth>
                Back to Home
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { trip, currentMember, members, stops, legs, expenses } = snapshot;
  const currency = trip.baseCurrency;
  const myBalance = summary.balances.find(
    (b) => b.memberId === currentMember.id
  );
  const memberNameById = new Map(members.map((m) => [m.id, m.name]));

  return (
    <div className="min-h-screen bg-slate-50 pb-24 md:pb-12">
      <TripHeader
        trip={trip}
        currentMember={currentMember}
        refreshing={refreshing}
        lastSyncedAt={lastSyncedAt}
        syncWarning={syncWarning}
        onRefresh={() => void refreshNow()}
        onOpenInvite={() => setInviteOpen(true)}
      />

      <WorkspaceNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="mx-auto max-w-[1120px] px-4 pt-4">
        {activeTab === "expenses" ? (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div>
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Your Net Balance
                </p>
                <p
                  className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
                    (myBalance?.netMinor ?? 0) > 0
                      ? "text-emerald-600"
                      : (myBalance?.netMinor ?? 0) < 0
                        ? "text-rose-600"
                        : "text-slate-800"
                  }`}
                >
                  {(myBalance?.netMinor ?? 0) > 0 ? "+" : ""}
                  {formatMinorToDisplay(myBalance?.netMinor ?? 0, currency)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Total Trip Spend
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {formatMinorToDisplay(summary.totalCostMinor, currency)}
                </p>
              </div>
            </div>

            {expenses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <Receipt className="mx-auto h-8 w-8 text-slate-400" />
                <h2 className="mt-3 text-base font-bold text-slate-900">
                  No expenses logged yet
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Quick expense entry sheet will appear here in M09.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {exp.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Paid by{" "}
                        {memberNameById.get(exp.paidByMemberId) ?? "Member"} •{" "}
                        {exp.category} • {exp.splits.length} split
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatMinorToDisplay(exp.amountMinor, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {activeTab === "route" ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Route Timeline ({stops.length} stops • {legs.length} legs)
              </h2>
              <Badge tone="neutral">v{trip.routeVersion}</Badge>
            </div>
            <div className="space-y-2">
              {stops.map((stop, idx) => {
                const nextLeg = legs.find((l) => l.fromStopId === stop.id);
                return (
                  <div key={stop.id} className="space-y-2">
                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                      <div className="flex items-center gap-3">
                        <MapPin className="h-4 w-4 text-indigo-600" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-slate-900">
                              {stop.name}
                            </span>
                            <Badge
                              tone={
                                idx === 0 || idx === stops.length - 1
                                  ? "indigo"
                                  : "neutral"
                              }
                            >
                              {idx === 0
                                ? "Origin"
                                : idx === stops.length - 1
                                  ? "Destination"
                                  : `Stop #${idx}`}
                            </Badge>
                          </div>
                          {stop.notes ? (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {stop.notes}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    {nextLeg ? (
                      <div className="pl-6">
                        <Badge tone="neutral">{nextLeg.travelMode}</Badge>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        {activeTab === "balances" ? (
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Live Member Balances
            </h2>
            <div className="space-y-2.5">
              {summary.balances.map((b) => (
                <div
                  key={b.memberId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">{b.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                      Paid {formatMinorToDisplay(b.paidMinor, currency)} •
                      Share {formatMinorToDisplay(b.consumedMinor, currency)}
                    </p>
                  </div>
                  <Badge
                    tone={
                      b.netMinor > 0
                        ? "emerald"
                        : b.netMinor < 0
                          ? "rose"
                          : "neutral"
                    }
                  >
                    <span className="font-mono tabular-nums">
                      {b.netMinor > 0 ? "+" : ""}
                      {formatMinorToDisplay(b.netMinor, currency)}
                    </span>
                  </Badge>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {activeTab === "summary" ? (
          <section className="space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  {trip.status === "CLOSED"
                    ? "Final Trip Settlement Report"
                    : "Live Preview (Trip Open)"}
                </h2>
                <Scale className="h-4 w-4 text-indigo-600" />
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {formatMinorToDisplay(summary.totalCostMinor, currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {summary.settlements.length} simplified transfer(s) • Full
                charts &amp; close controls arrive in M10.
              </p>
            </div>
          </section>
        ) : null}

        {activeTab === "group" ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Trip Group ({members.length})
              </h2>
              <Users className="h-4 w-4 text-slate-500" />
            </div>
            <div className="space-y-2.5">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: m.avatarColor }}
                    />
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {m.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        Joined {new Date(m.joinedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone={m.role === "ADMIN" ? "indigo" : "neutral"}>
                      {m.role}
                    </Badge>
                    {m.leftAt ? <Badge tone="amber">Left</Badge> : null}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <InviteModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        tripId={trip.id}
        tripName={trip.name}
        joinCode={trip.joinCode}
        memberName={currentMember.name}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((item) => item.id !== id))
        }
      />
    </div>
  );
}
