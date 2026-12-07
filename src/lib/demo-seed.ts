import { eq, or } from "drizzle-orm";
import type { Database } from "@/db";
import {
  expenses,
  expenseSplits,
  routeLegs,
  routeStops,
  tripMembers,
  trips,
} from "@/db/schema";
import { generateMemberToken, hashMemberToken } from "@/lib/auth";
import { resolveExpenseSplits } from "@/lib/finance/engine";
import type {
  ExpenseCategory,
  MemberInput,
  SplitType,
} from "@/lib/finance/types";
import { createPrefixedId } from "@/lib/trip-helpers";

export const DEMO_TRIP_ID = "trip_demo_goa2026";
export const DEMO_JOIN_CODE = "GOA2026";

/**
 * Idempotently resets and seeds the GOA2026 demo trip matching SPEC.md §13 to the exact minor unit.
 */
export async function seedDemoGoaTrip(db: Database): Promise<void> {
  const now = new Date();

  const memberSeeds: Array<{
    id: string;
    name: string;
    role: "ADMIN" | "MEMBER";
    joinedAt: Date;
    leftAt: Date | null;
    avatarColor: string;
  }> = [
    {
      id: "mem_01_aarav",
      name: "Aarav",
      role: "ADMIN",
      joinedAt: new Date("2026-12-01T09:00:00+05:30"),
      leftAt: null,
      avatarColor: "#4F46E5",
    },
    {
      id: "mem_02_bhavna",
      name: "Bhavna",
      role: "MEMBER",
      joinedAt: new Date("2026-12-01T09:00:00+05:30"),
      leftAt: null,
      avatarColor: "#0EA5E9",
    },
    {
      id: "mem_03_chirag",
      name: "Chirag",
      role: "MEMBER",
      joinedAt: new Date("2026-12-01T09:00:00+05:30"),
      leftAt: new Date("2026-12-03T18:00:00+05:30"),
      avatarColor: "#D97706",
    },
    {
      id: "mem_04_diya",
      name: "Diya",
      role: "MEMBER",
      joinedAt: new Date("2026-12-03T10:00:00+05:30"),
      leftAt: null,
      avatarColor: "#059669",
    },
  ];

  const memberInputs: MemberInput[] = memberSeeds.map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    joinedAt: m.joinedAt,
    leftAt: m.leftAt,
  }));

  const stopSeeds = [
    {
      id: "stop_01",
      name: "Mumbai",
      orderRank: "a0",
      plannedArrival: null,
      plannedDeparture: new Date("2026-12-01T06:30:00+05:30"),
      durationMinutes: null,
      notes: "Morning Konkan train departure",
      lat: 19.076,
      lng: 72.8777,
    },
    {
      id: "stop_02",
      name: "Ratnagiri",
      orderRank: "a1",
      plannedArrival: new Date("2026-12-01T12:30:00+05:30"),
      plannedDeparture: new Date("2026-12-01T14:30:00+05:30"),
      durationMinutes: 120,
      notes: "Coastal lunch stopover",
      lat: 16.9902,
      lng: 73.312,
    },
    {
      id: "stop_03",
      name: "Panaji",
      orderRank: "a2",
      plannedArrival: new Date("2026-12-01T19:00:00+05:30"),
      plannedDeparture: new Date("2026-12-03T11:00:00+05:30"),
      durationMinutes: 2400,
      notes: "Beachfront villa stay & Day-3 Diya welcome",
      lat: 15.4909,
      lng: 73.8278,
    },
    {
      id: "stop_04",
      name: "Palolem",
      orderRank: "a3",
      plannedArrival: new Date("2026-12-03T13:30:00+05:30"),
      plannedDeparture: new Date("2026-12-04T17:00:00+05:30"),
      durationMinutes: 1650,
      notes: "South Goa kayaking & final sunset",
      lat: 15.01,
      lng: 74.0232,
    },
  ];

  const legSeeds = [
    {
      id: "leg_01",
      fromStopId: "stop_01",
      toStopId: "stop_02",
      travelMode: "train",
      notes: "",
    },
    {
      id: "leg_02",
      fromStopId: "stop_02",
      toStopId: "stop_03",
      travelMode: "car",
      notes: "",
    },
    {
      id: "leg_03",
      fromStopId: "stop_03",
      toStopId: "stop_04",
      travelMode: "bike",
      notes: "",
    },
  ];

  const expenseSeeds: Array<{
    id: string;
    title: string;
    amountMinor: number;
    category: ExpenseCategory;
    expenseAt: Date;
    paidByMemberId: string;
    createdByMemberId: string;
    splitType: SplitType;
    isUpfront: boolean;
    notes: string;
    participantIds?: string[];
    exactSplits?: Array<{ memberId: string; shareMinor: number }>;
  }> = [
    {
      id: "exp_01",
      title: "Beachfront Villa Advance",
      amountMinor: 1200000,
      category: "stay",
      expenseAt: new Date("2026-12-01T09:00:00+05:30"),
      paidByMemberId: "mem_01_aarav",
      createdByMemberId: "mem_01_aarav",
      splitType: "EQUAL",
      isUpfront: true,
      notes: "Upfront booking split across all 4 travelers",
      participantIds: [
        "mem_01_aarav",
        "mem_02_bhavna",
        "mem_03_chirag",
        "mem_04_diya",
      ],
    },
    {
      id: "exp_02",
      title: "Ratnagiri Coastal Lunch",
      amountMinor: 100000,
      category: "food",
      expenseAt: new Date("2026-12-01T13:30:00+05:30"),
      paidByMemberId: "mem_01_aarav",
      createdByMemberId: "mem_01_aarav",
      splitType: "EQUAL",
      isUpfront: false,
      notes: "Day 1 stopover lunch (Diya joins Day 3)",
      participantIds: ["mem_01_aarav", "mem_02_bhavna", "mem_03_chirag"],
    },
    {
      id: "exp_03",
      title: "Scooter Deposit (Bhavna)",
      amountMinor: 150000,
      category: "transport",
      expenseAt: new Date("2026-12-02T10:00:00+05:30"),
      paidByMemberId: "mem_01_aarav",
      createdByMemberId: "mem_01_aarav",
      splitType: "EXACT",
      isUpfront: false,
      notes: "Paid by Aarav solely for Bhavna",
      exactSplits: [{ memberId: "mem_02_bhavna", shareMinor: 150000 }],
    },
    {
      id: "exp_04",
      title: "Scuba Slot (Chirag)",
      amountMinor: 150000,
      category: "activities",
      expenseAt: new Date("2026-12-02T14:00:00+05:30"),
      paidByMemberId: "mem_02_bhavna",
      createdByMemberId: "mem_02_bhavna",
      splitType: "EXACT",
      isUpfront: false,
      notes: "Paid by Bhavna solely for Chirag",
      exactSplits: [{ memberId: "mem_03_chirag", shareMinor: 150000 }],
    },
    {
      id: "exp_05",
      title: "Souvenirs (Aarav)",
      amountMinor: 150000,
      category: "shopping",
      expenseAt: new Date("2026-12-02T18:00:00+05:30"),
      paidByMemberId: "mem_03_chirag",
      createdByMemberId: "mem_03_chirag",
      splitType: "EXACT",
      isUpfront: false,
      notes: "Paid by Chirag solely for Aarav",
      exactSplits: [{ memberId: "mem_01_aarav", shareMinor: 150000 }],
    },
    {
      id: "exp_06",
      title: "Panaji Seafood Welcome Feast",
      amountMinor: 240000,
      category: "food",
      expenseAt: new Date("2026-12-03T13:30:00+05:30"),
      paidByMemberId: "mem_02_bhavna",
      createdByMemberId: "mem_02_bhavna",
      splitType: "EXACT",
      isUpfront: false,
      notes: "Day 3 overlap — Diya joined at 10:00, Chirag leaves at 18:00",
      exactSplits: [
        { memberId: "mem_01_aarav", shareMinor: 65000 },
        { memberId: "mem_02_bhavna", shareMinor: 55000 },
        { memberId: "mem_03_chirag", shareMinor: 60000 },
        { memberId: "mem_04_diya", shareMinor: 60000 },
      ],
    },
    {
      id: "exp_07",
      title: "South Goa Scooter Rental",
      amountMinor: 200000,
      category: "transport",
      expenseAt: new Date("2026-12-03T20:30:00+05:30"),
      paidByMemberId: "mem_04_diya",
      createdByMemberId: "mem_04_diya",
      splitType: "EQUAL",
      isUpfront: false,
      notes: "After Chirag exit (18:00 IST)",
      participantIds: ["mem_01_aarav", "mem_02_bhavna", "mem_04_diya"],
    },
    {
      id: "exp_08",
      title: "Palolem Kayaking",
      amountMinor: 120000,
      category: "activities",
      expenseAt: new Date("2026-12-04T10:00:00+05:30"),
      paidByMemberId: "mem_04_diya",
      createdByMemberId: "mem_04_diya",
      splitType: "EQUAL",
      isUpfront: false,
      notes: "Partial split — Bhavna & Diya only",
      participantIds: ["mem_02_bhavna", "mem_04_diya"],
    },
  ];

  await db.transaction(async (tx) => {
    await tx
      .delete(trips)
      .where(
        or(eq(trips.id, DEMO_TRIP_ID), eq(trips.joinCode, DEMO_JOIN_CODE))
      );

    await tx.insert(trips).values({
      id: DEMO_TRIP_ID,
      joinCode: DEMO_JOIN_CODE,
      name: "Goa Coastal Roadtrip",
      origin: "Mumbai",
      destination: "Palolem",
      startDate: "2026-12-01",
      endDate: "2026-12-04",
      baseCurrency: "INR",
      timezone: "Asia/Kolkata",
      status: "OPEN",
      closedAt: null,
      isDemo: true,
      routeVersion: 1,
      dataVersion: 1,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    await tx.insert(tripMembers).values(
      memberSeeds.map((m) => ({
        id: m.id,
        tripId: DEMO_TRIP_ID,
        name: m.name,
        role: m.role,
        joinedAt: m.joinedAt,
        leftAt: m.leftAt,
        tokenHash: hashMemberToken(generateMemberToken()),
        avatarColor: m.avatarColor,
        version: 1,
        createdAt: now,
        updatedAt: now,
      }))
    );

    await tx.insert(routeStops).values(
      stopSeeds.map((s) => ({
        ...s,
        tripId: DEMO_TRIP_ID,
        version: 1,
        createdAt: now,
        updatedAt: now,
      }))
    );

    await tx.insert(routeLegs).values(
      legSeeds.map((l) => ({
        ...l,
        tripId: DEMO_TRIP_ID,
        version: 1,
        createdAt: now,
        updatedAt: now,
      }))
    );

    for (const exp of expenseSeeds) {
      const resolvedSplits = resolveExpenseSplits({
        amountMinor: exp.amountMinor,
        expenseAt: exp.expenseAt,
        paidByMemberId: exp.paidByMemberId,
        splitType: exp.splitType,
        isUpfront: exp.isUpfront,
        actorRole: "ADMIN",
        members: memberInputs,
        participantIds: exp.participantIds,
        exactSplits: exp.exactSplits,
      });

      await tx.insert(expenses).values({
        id: exp.id,
        tripId: DEMO_TRIP_ID,
        title: exp.title,
        amountMinor: exp.amountMinor,
        category: exp.category,
        expenseAt: exp.expenseAt,
        paidByMemberId: exp.paidByMemberId,
        createdByMemberId: exp.createdByMemberId,
        splitType: exp.splitType,
        isUpfront: exp.isUpfront,
        notes: exp.notes,
        version: 1,
        createdAt: now,
        updatedAt: now,
      });

      await tx.insert(expenseSplits).values(
        resolvedSplits.map((split) => ({
          id: createPrefixedId("spl"),
          expenseId: exp.id,
          memberId: split.memberId,
          shareMinor: split.shareMinor,
          isOverride: split.isOverride,
        }))
      );
    }
  });
}
