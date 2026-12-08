"use client";

import { use } from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { BalancesTab } from "@/components/balances/BalancesTab";
import { ExpensesTab } from "@/components/expenses/ExpensesTab";
import { GroupTab } from "@/components/group/GroupTab";
import { RouteTab } from "@/components/route/RouteTab";
import { SummaryTab } from "@/components/summary/SummaryTab";
import { WorkspaceNav } from "@/components/trip/BottomNav";
import { DemoSwitcherBar } from "@/components/trip/DemoSwitcherBar";
import { InviteModal } from "@/components/trip/InviteModal";
import { TripHeader } from "@/components/trip/TripHeader";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { ToastStack } from "@/components/ui/Toast";
import { useTripWorkspace } from "@/hooks/useTripWorkspace";
import { ClientApiError } from "@/lib/client/api";

export default function TripWorkspacePage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = use(params);
  const {
    tokenReady,
    activeTab,
    setActiveTab,
    inviteOpen,
    setInviteOpen,
    toasts,
    pushToast,
    dismissToast,
    snapshot,
    summary,
    loading,
    refreshing,
    error,
    syncWarning,
    lastSyncedAt,
    refreshNow,
  } = useTripWorkspace(tripId);

  if (!tokenReady || (loading && !snapshot)) {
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

  return (
    <div className="min-h-screen bg-slate-50 pb-32 md:pb-12">
      <TripHeader
        trip={trip}
        currentMember={currentMember}
        refreshing={refreshing}
        lastSyncedAt={lastSyncedAt}
        syncWarning={syncWarning}
        onRefresh={() => void refreshNow()}
        onOpenInvite={() => setInviteOpen(true)}
      />

      <DemoSwitcherBar
        trip={trip}
        currentMember={currentMember}
        members={members}
        onSwitched={refreshNow}
        onToast={pushToast}
      />

      <WorkspaceNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="mx-auto max-w-[1120px] px-4 pt-4">
        {activeTab === "expenses" ? (
          <ExpensesTab
            trip={trip}
            currentMember={currentMember}
            members={members}
            expenses={expenses}
            summary={summary}
            onRefresh={refreshNow}
            onToast={pushToast}
          />
        ) : null}

        {activeTab === "route" ? (
          <RouteTab
            trip={trip}
            currentMember={currentMember}
            stops={stops}
            legs={legs}
            onRefresh={refreshNow}
            onToast={pushToast}
          />
        ) : null}

        {activeTab === "balances" ? (
          <BalancesTab
            trip={trip}
            currentMember={currentMember}
            members={members}
            summary={summary}
            expenseCount={expenses.length}
            onToast={pushToast}
          />
        ) : null}

        {activeTab === "summary" ? (
          <SummaryTab
            trip={trip}
            currentMember={currentMember}
            members={members}
            expenses={expenses}
            summary={summary}
            onRefresh={refreshNow}
            onToast={pushToast}
          />
        ) : null}

        {activeTab === "group" ? (
          <GroupTab
            trip={trip}
            currentMember={currentMember}
            members={members}
            summary={summary}
            onRefresh={refreshNow}
            onToast={pushToast}
          />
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

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
