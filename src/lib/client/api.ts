import type {
  CurrencyCode,
  ExpenseCategory,
  MemberRole,
  SplitType,
  TripSummary,
} from "@/lib/finance/types";
import { RECENT_TRIPS_LIMIT } from "@/lib/constants";
import type {
  ExpenseRecord,
  LegRecord,
  MemberRecord,
  RecentTripEntry,
  StopRecord,
  SyncStatusResponse,
  TravelMode,
  TripRecord,
  TripSnapshot,
  TripStatus,
} from "./types";

const TOKEN_PREFIX = "wl_token_";
const RECENT_TRIPS_KEY = "wl_recent_trips";

export class ClientApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ClientApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredMemberToken(tripId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${TOKEN_PREFIX}${tripId}`);
  } catch {
    return null;
  }
}

export function setStoredMemberToken(tripId: string, token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${TOKEN_PREFIX}${tripId}`, token);
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function getRecentTrips(): RecentTripEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_TRIPS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentTripEntry =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as RecentTripEntry).tripId === "string"
    );
  } catch {
    return [];
  }
}

export function saveRecentTrip(entry: RecentTripEntry): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getRecentTrips().filter((t) => t.tripId !== entry.tripId);
    const updated = [entry, ...existing].slice(0, RECENT_TRIPS_LIMIT);
    window.localStorage.setItem(RECENT_TRIPS_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit & { tripId?: string } = {}
): Promise<T> {
  const { tripId, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);
  if (!headers.has("content-type") && rest.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  if (tripId) {
    const token = getStoredMemberToken(tripId);
    if (token && !headers.has("x-member-token")) {
      headers.set("x-member-token", token);
    }
  }

  const res = await fetch(url, {
    ...rest,
    headers,
    credentials: "same-origin",
    cache: "no-store",
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errObj =
      data && typeof data === "object" && "error" in data
        ? (data as {
            error?: {
              code?: string;
              message?: string;
              details?: Record<string, unknown>;
            };
          }).error
        : undefined;
    throw new ClientApiError(
      res.status,
      errObj?.code ?? "REQUEST_FAILED",
      errObj?.message ?? `Request failed with status ${res.status}.`,
      errObj?.details
    );
  }

  return data as T;
}

export interface CreateTripPayload {
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: CurrencyCode;
  timezone: string;
  creatorName: string;
}

export async function createTrip(payload: CreateTripPayload) {
  const res = await apiFetch<{
    trip: TripRecord;
    member: MemberRecord;
    memberToken: string;
  }>("/api/trips", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  setStoredMemberToken(res.trip.id, res.memberToken);
  saveRecentTrip({
    tripId: res.trip.id,
    name: res.trip.name,
    joinCode: res.trip.joinCode,
    origin: res.trip.origin,
    destination: res.trip.destination,
    startDate: res.trip.startDate,
    endDate: res.trip.endDate,
    memberName: res.member.name,
    lastVisitedAt: new Date().toISOString(),
  });
  return res;
}

export interface JoinTripInfoResponse {
  trip: {
    id: string;
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    baseCurrency: CurrencyCode;
    status: TripStatus;
    memberCount: number;
  };
  existingMember: MemberRecord | null;
}

export function getJoinInfo(
  code: string,
  signal?: AbortSignal
): Promise<JoinTripInfoResponse> {
  return apiFetch<JoinTripInfoResponse>(
    `/api/join/${encodeURIComponent(code.trim().toUpperCase())}`,
    { signal }
  );
}

export async function joinTrip(code: string, name: string) {
  const res = await apiFetch<{
    tripId: string;
    member: MemberRecord;
    memberToken: string;
  }>(`/api/join/${encodeURIComponent(code.trim().toUpperCase())}`, {
    method: "POST",
    body: JSON.stringify({ name }),
  });
  setStoredMemberToken(res.tripId, res.memberToken);
  return res;
}

export function getTripSnapshot(
  tripId: string,
  signal?: AbortSignal
): Promise<TripSnapshot> {
  return apiFetch<TripSnapshot>(`/api/trips/${encodeURIComponent(tripId)}`, {
    tripId,
    signal,
  });
}

export function getTripSummary(
  tripId: string,
  signal?: AbortSignal
): Promise<TripSummary> {
  return apiFetch<TripSummary>(
    `/api/trips/${encodeURIComponent(tripId)}/summary`,
    { tripId, signal }
  );
}

export function syncTrip(
  tripId: string,
  sinceVersion: number,
  signal?: AbortSignal
): Promise<SyncStatusResponse> {
  return apiFetch<SyncStatusResponse>(
    `/api/trips/${encodeURIComponent(tripId)}/sync?sinceVersion=${sinceVersion}`,
    { tripId, signal }
  );
}

export interface StopOverlapWarning {
  code: "OVERLAPPING_STOP_TIMES";
  stopId: string;
}

export interface CreateStopPayload {
  name: string;
  afterStopId?: string;
  beforeStopId?: string;
  plannedArrival?: string | null;
  plannedDeparture?: string | null;
  durationMinutes?: number | null;
  notes?: string;
  incomingMode?: TravelMode;
  outgoingMode?: TravelMode;
}

export function createStop(tripId: string, payload: CreateStopPayload) {
  return apiFetch<{
    stop: StopRecord;
    stops: StopRecord[];
    legs: LegRecord[];
    routeVersion: number;
    warnings: StopOverlapWarning[];
  }>(`/api/trips/${encodeURIComponent(tripId)}/stops`, {
    method: "POST",
    tripId,
    body: JSON.stringify(payload),
  });
}

export interface UpdateStopPayload {
  name?: string;
  plannedArrival?: string | null;
  plannedDeparture?: string | null;
  durationMinutes?: number | null;
  notes?: string;
  expectedVersion: number;
}

export function updateStop(
  tripId: string,
  stopId: string,
  payload: UpdateStopPayload
) {
  return apiFetch<{
    stop: StopRecord;
    warnings: StopOverlapWarning[];
  }>(
    `/api/trips/${encodeURIComponent(tripId)}/stops/${encodeURIComponent(stopId)}`,
    {
      method: "PATCH",
      tripId,
      body: JSON.stringify(payload),
    }
  );
}

export function deleteStop(
  tripId: string,
  stopId: string,
  expectedRouteVersion?: number
) {
  const query =
    expectedRouteVersion !== undefined
      ? `?expectedRouteVersion=${expectedRouteVersion}`
      : "";
  return apiFetch<{
    stops: StopRecord[];
    legs: LegRecord[];
    routeVersion: number;
  }>(
    `/api/trips/${encodeURIComponent(tripId)}/stops/${encodeURIComponent(stopId)}${query}`,
    {
      method: "DELETE",
      tripId,
    }
  );
}

export function reorderStops(
  tripId: string,
  stopIds: string[],
  expectedRouteVersion: number
) {
  return apiFetch<{
    stops: StopRecord[];
    legs: LegRecord[];
    routeVersion: number;
  }>(`/api/trips/${encodeURIComponent(tripId)}/stops/reorder`, {
    method: "POST",
    tripId,
    body: JSON.stringify({ stopIds, expectedRouteVersion }),
  });
}

export function updateLeg(
  tripId: string,
  legId: string,
  payload: { travelMode?: TravelMode; notes?: string; expectedVersion: number }
) {
  return apiFetch<{ leg: LegRecord }>(
    `/api/trips/${encodeURIComponent(tripId)}/legs/${encodeURIComponent(legId)}`,
    {
      method: "PATCH",
      tripId,
      body: JSON.stringify(payload),
    }
  );
}

export interface CreateExpensePayload {
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseAt: string;
  paidByMemberId: string;
  splitType: SplitType;
  isUpfront: boolean;
  notes?: string;
  participantIds?: string[];
  exactSplits?: Array<{ memberId: string; shareMinor: number }>;
}

export function createExpense(tripId: string, payload: CreateExpensePayload) {
  return apiFetch<{ expense: ExpenseRecord; summary: TripSummary }>(
    `/api/trips/${encodeURIComponent(tripId)}/expenses`,
    {
      method: "POST",
      tripId,
      body: JSON.stringify(payload),
    }
  );
}

export interface UpdateExpensePayload extends Partial<CreateExpensePayload> {
  expectedVersion: number;
}

export function updateExpense(
  tripId: string,
  expenseId: string,
  payload: UpdateExpensePayload
) {
  return apiFetch<{ expense: ExpenseRecord; summary: TripSummary }>(
    `/api/trips/${encodeURIComponent(tripId)}/expenses/${encodeURIComponent(expenseId)}`,
    {
      method: "PATCH",
      tripId,
      body: JSON.stringify(payload),
    }
  );
}

export function deleteExpense(tripId: string, expenseId: string) {
  return apiFetch<{ deletedId: string; summary: TripSummary }>(
    `/api/trips/${encodeURIComponent(tripId)}/expenses/${encodeURIComponent(expenseId)}`,
    {
      method: "DELETE",
      tripId,
    }
  );
}

export interface UpdateMemberPayload {
  role?: MemberRole;
  joinedAt?: string;
  leftAt?: string | null;
  recalculateExistingSplits?: boolean;
  expectedVersion: number;
}

export function updateMember(
  tripId: string,
  memberId: string,
  payload: UpdateMemberPayload
) {
  return apiFetch<{
    member: MemberRecord;
    warnings: string[];
    recalculatedExpenseIds: string[];
  }>(
    `/api/trips/${encodeURIComponent(tripId)}/members/${encodeURIComponent(memberId)}`,
    {
      method: "PATCH",
      tripId,
      body: JSON.stringify(payload),
    }
  );
}

export function closeTrip(tripId: string, expectedVersion: number) {
  return apiFetch<{ trip: TripRecord; summary: TripSummary }>(
    `/api/trips/${encodeURIComponent(tripId)}/close`,
    {
      method: "POST",
      tripId,
      body: JSON.stringify({ expectedVersion }),
    }
  );
}

export function reopenTrip(tripId: string, expectedVersion: number) {
  return apiFetch<{ trip: TripRecord }>(
    `/api/trips/${encodeURIComponent(tripId)}/reopen`,
    {
      method: "POST",
      tripId,
      body: JSON.stringify({ expectedVersion }),
    }
  );
}

export async function impersonateDemoMember(
  tripId: string,
  memberId: string
) {
  const res = await apiFetch<{
    member: MemberRecord;
    memberToken: string;
  }>(`/api/trips/${encodeURIComponent(tripId)}/demo-impersonate`, {
    method: "POST",
    body: JSON.stringify({ memberId }),
  });
  setStoredMemberToken(tripId, res.memberToken);
  return res;
}
