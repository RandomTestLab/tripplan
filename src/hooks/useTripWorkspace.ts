"use client";

import { useEffect, useState } from "react";
import type { WorkspaceTab } from "@/components/trip/BottomNav";
import { useToastQueue } from "@/hooks/useToastQueue";
import { setStoredMemberToken } from "@/lib/client/api";
import { useTripSync } from "@/lib/client/useTripSync";

/**
 * Coordinates trip workspace token bootstrap, background sync, active tab, and toasts.
 */
export function useTripWorkspace(tripId: string) {
  const [tokenReady, setTokenReady] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("expenses");
  const [inviteOpen, setInviteOpen] = useState(false);
  const { toasts, pushToast, dismissToast } = useToastQueue();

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

  const sync = useTripSync(tripId, tokenReady);

  return {
    tokenReady,
    activeTab,
    setActiveTab,
    inviteOpen,
    setInviteOpen,
    toasts,
    pushToast,
    dismissToast,
    ...sync,
  };
}
