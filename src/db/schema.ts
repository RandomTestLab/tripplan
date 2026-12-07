import { sql, desc } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const trips = pgTable(
  "trips",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    joinCode: text("join_code").notNull(),
    origin: text("origin").notNull(),
    destination: text("destination").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    baseCurrency: text("base_currency").notNull().default("INR"),
    timezone: text("timezone").notNull().default("Asia/Kolkata"),
    status: text("status").notNull().default("OPEN"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    isDemo: boolean("is_demo").notNull().default(false),
    routeVersion: integer("route_version").notNull().default(1),
    dataVersion: integer("data_version").notNull().default(1),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_trips_join_code").on(table.joinCode),
    check(
      "chk_trips_name_len",
      sql`char_length(trim(${table.name})) BETWEEN 1 AND 120`
    ),
    check(
      "chk_trips_origin_len",
      sql`char_length(trim(${table.origin})) BETWEEN 1 AND 120`
    ),
    check(
      "chk_trips_destination_len",
      sql`char_length(trim(${table.destination})) BETWEEN 1 AND 120`
    ),
    check("chk_trips_dates", sql`${table.endDate} >= ${table.startDate}`),
    check("chk_trips_status", sql`${table.status} IN ('OPEN', 'CLOSED')`),
  ]
);

export const tripMembers = pgTable(
  "trip_members",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    role: text("role").notNull().default("MEMBER"),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    leftAt: timestamp("left_at", { withTimezone: true }),
    tokenHash: text("token_hash").notNull(),
    avatarColor: text("avatar_color").notNull().default("#2563EB"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_members_trip_id").on(table.tripId),
    uniqueIndex("idx_members_trip_token").on(table.tripId, table.tokenHash),
    check(
      "chk_members_name_len",
      sql`char_length(trim(${table.name})) BETWEEN 1 AND 60`
    ),
    check("chk_members_role", sql`${table.role} IN ('ADMIN', 'MEMBER')`),
    check(
      "chk_members_window",
      sql`${table.leftAt} IS NULL OR ${table.leftAt} >= ${table.joinedAt}`
    ),
  ]
);

export const routeStops = pgTable(
  "route_stops",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    orderRank: text("order_rank").notNull(),
    plannedArrival: timestamp("planned_arrival", { withTimezone: true }),
    plannedDeparture: timestamp("planned_departure", { withTimezone: true }),
    durationMinutes: integer("duration_minutes"),
    notes: text("notes").notNull().default(""),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_stops_trip_rank").on(table.tripId, table.orderRank),
    index("idx_stops_trip_id").on(table.tripId),
    check(
      "chk_stops_name_len",
      sql`char_length(trim(${table.name})) BETWEEN 1 AND 140`
    ),
    check(
      "chk_stops_times",
      sql`${table.plannedArrival} IS NULL OR ${table.plannedDeparture} IS NULL OR ${table.plannedDeparture} >= ${table.plannedArrival}`
    ),
    check(
      "chk_stops_duration",
      sql`${table.durationMinutes} IS NULL OR ${table.durationMinutes} >= 0`
    ),
    check("chk_stops_notes_len", sql`char_length(${table.notes}) <= 1000`),
  ]
);

export const routeLegs = pgTable(
  "route_legs",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    fromStopId: text("from_stop_id")
      .notNull()
      .references(() => routeStops.id, { onDelete: "cascade" }),
    toStopId: text("to_stop_id")
      .notNull()
      .references(() => routeStops.id, { onDelete: "cascade" }),
    travelMode: text("travel_mode").notNull().default("car"),
    notes: text("notes").notNull().default(""),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("idx_legs_trip_pair").on(
      table.tripId,
      table.fromStopId,
      table.toStopId
    ),
    index("idx_legs_trip_id").on(table.tripId),
    check(
      "chk_legs_travel_mode",
      sql`${table.travelMode} IN ('car', 'bus', 'train', 'flight', 'bike', 'walking')`
    ),
    check("chk_legs_notes_len", sql`char_length(${table.notes}) <= 500`),
    check(
      "chk_legs_distinct_stops",
      sql`${table.fromStopId} <> ${table.toStopId}`
    ),
  ]
);

export const expenses = pgTable(
  "expenses",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    category: text("category").notNull(),
    expenseAt: timestamp("expense_at", { withTimezone: true }).notNull(),
    paidByMemberId: text("paid_by_member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "restrict" }),
    createdByMemberId: text("created_by_member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "restrict" }),
    splitType: text("split_type").notNull(),
    isUpfront: boolean("is_upfront").notNull().default(false),
    notes: text("notes").notNull().default(""),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("idx_expenses_trip_date").on(table.tripId, desc(table.expenseAt)),
    check(
      "chk_expenses_title_len",
      sql`char_length(trim(${table.title})) BETWEEN 1 AND 140`
    ),
    check("chk_expenses_amount_positive", sql`${table.amountMinor} > 0`),
    check(
      "chk_expenses_category",
      sql`${table.category} IN ('stay', 'food', 'transport', 'activities', 'shopping', 'other')`
    ),
    check(
      "chk_expenses_split_type",
      sql`${table.splitType} IN ('EQUAL', 'EXACT')`
    ),
    check("chk_expenses_notes_len", sql`char_length(${table.notes}) <= 500`),
  ]
);

export const expenseSplits = pgTable(
  "expense_splits",
  {
    id: text("id").primaryKey(),
    expenseId: text("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "restrict" }),
    shareMinor: bigint("share_minor", { mode: "number" }).notNull(),
    isOverride: boolean("is_override").notNull().default(false),
  },
  (table) => [
    uniqueIndex("idx_splits_expense_member").on(
      table.expenseId,
      table.memberId
    ),
    index("idx_splits_member_id").on(table.memberId),
    check("chk_splits_share_positive", sql`${table.shareMinor} > 0`),
  ]
);

export type TripRow = typeof trips.$inferSelect;
export type TripMemberRow = typeof tripMembers.$inferSelect;
export type RouteStopRow = typeof routeStops.$inferSelect;
export type RouteLegRow = typeof routeLegs.$inferSelect;
export type ExpenseRow = typeof expenses.$inferSelect;
export type ExpenseSplitRow = typeof expenseSplits.$inferSelect;
