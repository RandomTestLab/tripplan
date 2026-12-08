"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { POLL_INTERVAL_MS } from "@/lib/constants";
import {
  ClientApiError,
  getTripSnapshot,
  getTripSummary,
  saveRecentTrip,
  syncTrip,
} from "./api";
import type { TripSnapshot, TripSummary } from "./types";

export interface UseTripSyncResult {
  snapshot: TripSnapshot | null;
  summary: TripSummary | null;
  loading: boolean;
  refreshing: boolean;
  error: ClientApiError | Error | null;
  syncWarning: string | null;
  lastSyncedAt: Date | null;
  refreshNow: () => Promise<void>;
  applySnapshot: (next: TripSnapshot) => void;
  applySummary: (next: TripSummary) => void;
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

/**
 * Loads trip snapshot & summary, skips redundant re-renders when trip versions match,
 * aborts stale requests on unmount/trip change, and polls /sync only while visible.
 */
export function useTripSync(
  tripId: string,
  enabled = true
): UseTripSyncResult {
  const [snapshot, setSnapshot] = useState<TripSnapshot | null>(null);
  const [summary, setSummary] = useState<TripSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<ClientApiError | Error | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const snapshotRef = useRef<TripSnapshot | null>(null);
  const dataVersionRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const commitVersionRefs = useCallback((next: TripSnapshot) => {
    snapshotRef.current = next;
    dataVersionRef.current = next.trip.dataVersion;
  }, []);

  const fetchFullData = useCallback(
    async (isInitial = false) => {
      if (inFlightRef.current && !isInitial) return;
      if (isInitial) {
        abortRef.current?.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      inFlightRef.current = true;

      if (isInitial) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const [nextSnapshot, nextSummary] = await Promise.all([
          getTripSnapshot(tripId, controller.signal),
          getTripSummary(tripId, controller.signal),
        ]);
        if (controller.signal.aborted) return;

        const prevSnap = snapshotRef.current;
        const versionsMatch =
          !isInitial &&
          prevSnap !== null &&
          prevSnap.trip.version === nextSnapshot.trip.version &&
          prevSnap.trip.dataVersion === nextSnapshot.trip.dataVersion &&
          prevSnap.trip.routeVersion === nextSnapshot.trip.routeVersion &&
          prevSnap.currentMember.id === nextSnapshot.currentMember.id;

        if (!versionsMatch) {
          setSnapshot(nextSnapshot);
          setSummary(nextSummary);
          commitVersionRefs(nextSnapshot);
        }

        setError(null);
        setSyncWarning(null);
        setLastSyncedAt(new Date());

        saveRecentTrip({
          tripId: nextSnapshot.trip.id,
          name: nextSnapshot.trip.name,
          joinCode: nextSnapshot.trip.joinCode,
          origin: nextSnapshot.trip.origin,
          destination: nextSnapshot.trip.destination,
          startDate: nextSnapshot.trip.startDate,
          endDate: nextSnapshot.trip.endDate,
          memberName: nextSnapshot.currentMember.name,
          lastVisitedAt: new Date().toISOString(),
        });
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        const normalized =
          err instanceof Error ? err : new Error("Failed to load trip data.");
        if (isInitial || !snapshotRef.current) {
          setError(normalized);
        } else {
          setSyncWarning(normalized.message);
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        inFlightRef.current = false;
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [commitVersionRefs, tripId]
  );

  const checkSync = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const sinceVersion = dataVersionRef.current;
    if (sinceVersion === null) {
      await fetchFullData(false);
      return;
    }
    if (inFlightRef.current) return;

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const syncRes = await syncTrip(tripId, sinceVersion, controller.signal);
      if (controller.signal.aborted) return;

      if (syncRes.changed) {
        await fetchFullData(false);
      } else {
        setLastSyncedAt(new Date());
        setSyncWarning(null);
      }
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      const msg =
        err instanceof Error ? err.message : "Unable to check for updates.";
      setSyncWarning(msg);
    }
  }, [fetchFullData, tripId]);

  useEffect(() => {
    if (!enabled) return;
    void fetchFullData(true);
    return () => {
      abortRef.current?.abort();
      inFlightRef.current = false;
    };
  }, [enabled, fetchFullData]);

  useEffect(() => {
    if (!enabled) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkSync();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void checkSync();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [checkSync, enabled]);

  const applySnapshot = useCallback(
    (next: TripSnapshot) => {
      setSnapshot(next);
      commitVersionRefs(next);
      setLastSyncedAt(new Date());
    },
    [commitVersionRefs]
  );

  const applySummary = useCallback((next: TripSummary) => {
    setSummary(next);
  }, []);

  const refreshNow = useCallback(async () => {
    await fetchFullData(false);
  }, [fetchFullData]);

  return {
    snapshot,
    summary,
    loading,
    refreshing,
    error,
    syncWarning,
    lastSyncedAt,
    refreshNow,
    applySnapshot,
    applySummary,
  };
}
