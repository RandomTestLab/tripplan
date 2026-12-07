"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ClientApiError,
  getTripSnapshot,
  getTripSummary,
  saveRecentTrip,
  syncTrip,
} from "./api";
import type { TripSnapshot, TripSummary } from "./types";

const POLL_INTERVAL_MS = 5000;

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

/**
 * Loads trip snapshot & summary and polls /sync every 5s while the tab is visible.
 */
export function useTripSync(tripId: string): UseTripSyncResult {
  const [snapshot, setSnapshot] = useState<TripSnapshot | null>(null);
  const [summary, setSummary] = useState<TripSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<ClientApiError | Error | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const dataVersionRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  const fetchFullData = useCallback(
    async (isInitial = false) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      if (isInitial) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }

      try {
        const [nextSnapshot, nextSummary] = await Promise.all([
          getTripSnapshot(tripId),
          getTripSummary(tripId),
        ]);
        setSnapshot(nextSnapshot);
        setSummary(nextSummary);
        setError(null);
        setSyncWarning(null);
        setLastSyncedAt(new Date());
        dataVersionRef.current = nextSnapshot.trip.dataVersion;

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
        const normalized =
          err instanceof Error ? err : new Error("Failed to load trip data.");
        if (isInitial || !snapshot) {
          setError(normalized);
        } else {
          setSyncWarning(normalized.message);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
        inFlightRef.current = false;
      }
    },
    [tripId, snapshot]
  );

  const checkSync = useCallback(async () => {
    const sinceVersion = dataVersionRef.current;
    if (sinceVersion === null) {
      await fetchFullData(false);
      return;
    }
    if (inFlightRef.current) return;

    try {
      const syncRes = await syncTrip(tripId, sinceVersion);
      if (syncRes.changed) {
        await fetchFullData(false);
      } else {
        setLastSyncedAt(new Date());
        setSyncWarning(null);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to check for updates.";
      setSyncWarning(msg);
    }
  }, [fetchFullData, tripId]);

  useEffect(() => {
    void fetchFullData(true);
    // Only run on tripId change to avoid re-triggering initial load loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId]);

  useEffect(() => {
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
  }, [checkSync]);

  const applySnapshot = useCallback((next: TripSnapshot) => {
    setSnapshot(next);
    dataVersionRef.current = next.trip.dataVersion;
    setLastSyncedAt(new Date());
  }, []);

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
