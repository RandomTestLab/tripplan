"use client";

import { useCallback, useMemo, useState } from "react";
import { Lock, Plus } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  ClientApiError,
  createStop,
  deleteStop,
  reorderStops,
  updateLeg,
  updateStop,
} from "@/lib/client/api";
import type {
  LegRecord,
  MemberRecord,
  StopRecord,
  TravelMode,
  TripRecord,
} from "@/lib/client/types";
import { LegConnector } from "./LegConnector";
import { StopCard } from "./StopCard";
import {
  StopEditorModal,
  type StopEditorSaveInput,
} from "./StopEditorModal";

interface RouteTabProps {
  trip: TripRecord;
  currentMember: MemberRecord;
  stops: StopRecord[];
  legs: LegRecord[];
  onRefresh: () => Promise<void>;
  onToast: (
    tone: "success" | "error" | "info" | "warning",
    text: string
  ) => void;
}

type InsertAnchor = {
  afterStopId?: string;
  beforeStopId?: string;
  label: string;
};

export function RouteTab({
  trip,
  currentMember,
  stops,
  legs,
  onRefresh,
  onToast,
}: RouteTabProps) {
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStop, setEditingStop] = useState<StopRecord | null>(null);
  const [insertAnchor, setInsertAnchor] = useState<InsertAnchor | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const isClosed = trip.status === "CLOSED";
  const isLeftNonAdmin =
    currentMember.role !== "ADMIN" && currentMember.leftAt !== null;
  const canEdit = !isClosed && !isLeftNonAdmin;

  const overlapStopIds = useMemo(() => {
    const flagged = new Set<string>();
    for (let i = 0; i < stops.length - 1; i++) {
      const prev = stops[i];
      const curr = stops[i + 1];
      if (
        prev.plannedDeparture &&
        curr.plannedArrival &&
        new Date(curr.plannedArrival).getTime() <
          new Date(prev.plannedDeparture).getTime()
      ) {
        flagged.add(curr.id);
      }
    }
    return flagged;
  }, [stops]);

  const legByFromStopId = useMemo(
    () => new Map(legs.map((leg) => [leg.fromStopId, leg])),
    [legs]
  );

  const handleRouteError = useCallback(
    async (err: unknown, fallbackMessage: string) => {
      if (err instanceof ClientApiError && err.code === "VERSION_CONFLICT") {
        onToast(
          "warning",
          "Updated by another member — showing latest version"
        );
        await onRefresh();
      } else {
        onToast("error", err instanceof Error ? err.message : fallbackMessage);
      }
    },
    [onRefresh, onToast]
  );

  const openInsertModal = useCallback((anchor: InsertAnchor) => {
    setEditingStop(null);
    setInsertAnchor(anchor);
    setModalError(null);
    setModalOpen(true);
  }, []);

  const openEditModal = useCallback((stop: StopRecord) => {
    setEditingStop(stop);
    setInsertAnchor(null);
    setModalError(null);
    setModalOpen(true);
  }, []);

  const handleLegModeChange = useCallback(
    async (leg: LegRecord, mode: TravelMode) => {
      setBusy(true);
      try {
        await updateLeg(trip.id, leg.id, {
          travelMode: mode,
          expectedVersion: leg.version,
        });
        await onRefresh();
        onToast("success", `Travel mode updated to ${mode}.`);
      } catch (err) {
        await handleRouteError(err, "Failed to update travel mode.");
      } finally {
        setBusy(false);
      }
    },
    [handleRouteError, onRefresh, onToast, trip.id]
  );

  const handleReorder = useCallback(
    async (index: number, direction: -1 | 1) => {
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= stops.length) return;

      const nextIds = stops.map((s) => s.id);
      const [moved] = nextIds.splice(index, 1);
      nextIds.splice(targetIndex, 0, moved);

      setBusy(true);
      try {
        await reorderStops(trip.id, nextIds, trip.routeVersion);
        await onRefresh();
        onToast("success", "Route order updated.");
      } catch (err) {
        await handleRouteError(err, "Failed to reorder stops.");
      } finally {
        setBusy(false);
      }
    },
    [handleRouteError, onRefresh, onToast, stops, trip.id, trip.routeVersion]
  );

  const handleDeleteStop = useCallback(
    async (stop: StopRecord) => {
      if (stops.length <= 2) return;
      setBusy(true);
      try {
        await deleteStop(trip.id, stop.id, trip.routeVersion);
        await onRefresh();
        onToast("success", `Removed "${stop.name}" from route.`);
      } catch (err) {
        await handleRouteError(err, "Failed to delete stop.");
      } finally {
        setBusy(false);
      }
    },
    [handleRouteError, onRefresh, onToast, stops.length, trip.id, trip.routeVersion]
  );

  async function handleSaveModal(payload: StopEditorSaveInput) {
    setBusy(true);
    setModalError(null);
    try {
      if (editingStop) {
        const res = await updateStop(trip.id, editingStop.id, {
          name: payload.name,
          plannedArrival: payload.plannedArrival,
          plannedDeparture: payload.plannedDeparture,
          durationMinutes: payload.durationMinutes,
          notes: payload.notes,
          expectedVersion: payload.expectedVersion ?? editingStop.version,
        });
        await onRefresh();
        setModalOpen(false);
        if (res.warnings.length > 0) {
          onToast(
            "warning",
            "Saved stop, but notice overlapping arrival/departure times."
          );
        } else {
          onToast("success", `Updated "${res.stop.name}".`);
        }
      } else {
        const res = await createStop(trip.id, {
          name: payload.name,
          afterStopId: insertAnchor?.afterStopId,
          beforeStopId: insertAnchor?.beforeStopId,
          plannedArrival: payload.plannedArrival,
          plannedDeparture: payload.plannedDeparture,
          durationMinutes: payload.durationMinutes,
          notes: payload.notes,
        });
        await onRefresh();
        setModalOpen(false);
        if (res.warnings.length > 0) {
          onToast(
            "warning",
            `Added "${res.stop.name}" with overlapping time warning.`
          );
        } else {
          onToast("success", `Added "${res.stop.name}" to route.`);
        }
      }
    } catch (err) {
      if (
        editingStop &&
        err instanceof ClientApiError &&
        err.code === "VERSION_CONFLICT"
      ) {
        onToast(
          "warning",
          "Updated by another member — showing latest version"
        );
        const currentRecord = err.details?.currentRecord as
          | StopRecord
          | undefined;
        if (currentRecord) {
          setEditingStop(currentRecord);
        }
        setModalError(
          "Updated by another member — latest values loaded above. Review and save again if needed."
        );
        await onRefresh();
      } else {
        setModalError(
          err instanceof Error ? err.message : "Failed to save stop."
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold tracking-tight text-slate-900">
              Trip Route
            </h2>
            <Badge tone="neutral">
              {stops.length} stops • v{trip.routeVersion}
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            Tap any leg pill to change transport mode or add an intermediate
            stop.
          </p>
        </div>

        {canEdit ? (
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() =>
              openInsertModal({
                afterStopId: stops[stops.length - 1]?.id,
                label: "Appends as the new final destination",
              })
            }
          >
            <Plus className="h-4 w-4" />
            Add Destination
          </Button>
        ) : null}
      </div>

      {!canEdit ? (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          <Lock className="h-4 w-4 shrink-0" />
          {isClosed
            ? "Route editing is locked because this trip is closed."
            : "Read-only: Left members cannot modify the shared route."}
        </div>
      ) : null}

      <div className="space-y-0">
        {stops.map((stop, idx) => {
          const nextStop = stops[idx + 1];
          const candidateLeg = nextStop
            ? legByFromStopId.get(stop.id)
            : undefined;
          const connectingLeg =
            candidateLeg && nextStop && candidateLeg.toStopId === nextStop.id
              ? candidateLeg
              : undefined;

          return (
            <div key={stop.id}>
              <StopCard
                stop={stop}
                index={idx}
                totalStops={stops.length}
                timezone={trip.timezone}
                canEdit={canEdit}
                busy={busy}
                hasOverlapWarning={overlapStopIds.has(stop.id)}
                onMoveUp={() => void handleReorder(idx, -1)}
                onMoveDown={() => void handleReorder(idx, 1)}
                onEdit={() => openEditModal(stop)}
                onDelete={() => void handleDeleteStop(stop)}
              />

              {connectingLeg && nextStop ? (
                <LegConnector
                  leg={connectingLeg}
                  canEdit={canEdit}
                  busy={busy}
                  onChangeMode={handleLegModeChange}
                  onInsertBetween={() =>
                    openInsertModal({
                      afterStopId: stop.id,
                      beforeStopId: nextStop.id,
                      label: `Inserting between ${stop.name} and ${nextStop.name}`,
                    })
                  }
                />
              ) : null}
            </div>
          );
        })}
      </div>

      <StopEditorModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        timezone={trip.timezone}
        editingStop={editingStop}
        insertContextLabel={insertAnchor?.label}
        submitting={busy}
        errorMessage={modalError}
        onSave={handleSaveModal}
      />
    </section>
  );
}
