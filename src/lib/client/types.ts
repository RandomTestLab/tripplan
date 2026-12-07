import type {
  CurrencyCode,
  ExpenseCategory,
  ExpenseSplitRecord,
  MemberRole,
  SplitType,
  TripSummary,
} from "@/lib/finance/types";

export type TripStatus = "OPEN" | "CLOSED";
export type TravelMode =
  | "car"
  | "bus"
  | "train"
  | "flight"
  | "bike"
  | "walking";

export interface TripRecord {
  id: string;
  name: string;
  joinCode: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  baseCurrency: CurrencyCode;
  timezone: string;
  status: TripStatus;
  closedAt: string | null;
  isDemo: boolean;
  routeVersion: number;
  dataVersion: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface MemberRecord {
  id: string;
  tripId: string;
  name: string;
  role: MemberRole;
  joinedAt: string;
  leftAt: string | null;
  avatarColor: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface StopRecord {
  id: string;
  tripId: string;
  name: string;
  orderRank: string;
  plannedArrival: string | null;
  plannedDeparture: string | null;
  durationMinutes: number | null;
  notes: string;
  lat: number | null;
  lng: number | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface LegRecord {
  id: string;
  tripId: string;
  fromStopId: string;
  toStopId: string;
  travelMode: TravelMode;
  notes: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseRecord {
  id: string;
  tripId: string;
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseAt: string;
  paidByMemberId: string;
  createdByMemberId: string;
  splitType: SplitType;
  isUpfront: boolean;
  notes: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  splits: ExpenseSplitRecord[];
}

export interface TripSnapshot {
  trip: TripRecord;
  currentMember: MemberRecord;
  members: MemberRecord[];
  stops: StopRecord[];
  legs: LegRecord[];
  expenses: ExpenseRecord[];
}

export interface SyncStatusResponse {
  changed: boolean;
  dataVersion: number;
  routeVersion: number;
  status: TripStatus;
}

export interface RecentTripEntry {
  tripId: string;
  name: string;
  joinCode: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  memberName: string;
  lastVisitedAt: string;
}

export type { TripSummary };
