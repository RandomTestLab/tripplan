# SPEC.md — TripSplit & Route Planner (Hackathon Technical Specification)

> **Status:** Source of Truth for implementation (`AGENTS.md` and `tests/` reference this file directly).  
> **App Name:** **WayLedger** (collaborative multi-stop trip planner & deterministic expense ledger).  
> **Hard Deadline:** Dec 8, 2026, 18:00 IST.  
> **Scope Rule:** Every requirement in Sections 4 and 5 of the problem statement is **P0 (Mandatory Baseline)**. Items in Section 15 are **P1/P2 (Bonus)** and must never delay P0.

---

## 1. Traceability Matrix

Every numbered requirement from Section 4 and every edge case from Section 5 maps to a spec section, automated/manual test ID, and UI flow.

| Req ID | Problem Statement Requirement | Spec Section(s) | Automated / Manual Test ID(s) | Primary UI Flow |
| :--- | :--- | :--- | :--- | :--- |
| **4.1.1** | Create trip (name, origin, destination, dates, base currency) | §4, §11 (`POST /api/trips`), §12 | `api.trips.create`, `manual.M01` | Landing (`/`) → "New Trip" modal/page → creates trip + initial 2 stops (origin, destination) |
| **4.1.2** | Invite others via shareable link or join code | §3.1, §4, §11 (`GET/POST /api/join/[code]`) | `api.join.byCode`, `manual.M01` | Header "Invite" sheet → copy URL `/join/[code]` or 6–8 char code; Landing "Join with Code" |
| **4.1.3** | Join ongoing trip at any time; record join date/time | §3.2, §6, §11 (`POST /api/join/[code]`) | `finance.eligibility.lateJoiner`, `api.join.timestamp`, `manual.M02` | `/join/[code]` → enter name → server records `joinedAt = now()` (Admin can adjust in Members tab) |
| **4.1.4** | Mark member left/inactive from a given point; not charged later | §3.3, §6, §11 (`PATCH /api/trips/[id]/members/[mid]`) | `finance.eligibility.earlyLeaver`, `api.members.markLeft`, `manual.M03` | Members tab → Member card → "Mark Left" → pick exit date/time → badge changes to `Left` |
| **4.1.5** | Two roles: Trip Admin and Member | §3.10, §10 (Permissions), §11 | `api.permissions.adminVsMember`, `manual.M09` | Members tab shows `Admin` / `Member` pills; Admin-only controls hidden for Members & enforced 403 server-side |
| **4.1.6** | Multi-user shared data; refresh-based sync minimum (polling/live bonus) | §9 (Sync), §11 (`GET /api/trips/[id]/sync`) | `api.sync.versionBump`, `manual.M08` | Auto-poll every 5s via `dataVersion` check + manual "Refresh" button + "Last synced" indicator |
| **4.2.1** | Route supports origin, destination, any number of intermediate stops | §4, §8, §11 (`/stops`), §12 | `api.route.multiStop`, `manual.M06` | Route tab → vertical stop timeline (Origin → N intermediate stops → Destination) |
| **4.2.2** | Add, remove, edit, reorder stops at any time incl. mid-route insert | §8, §11 (`POST/PATCH/DELETE /stops`, `POST /reorder`) | `api.route.insertMiddle`, `api.route.reorder`, `api.route.concurrency`, `manual.M06` | Route tab → `+ Insert stop here` button on any leg, Up/Down/Drag reorder, inline Edit/Delete |
| **4.2.3** | Travel mode between every consecutive stop (car, bus, train, flight, bike, walking) | §4, §8, §11 (`PATCH /legs/[legId]`) | `api.route.changeLegMode`, `manual.M07` | Route tab → tappable mode pill on every leg between two stops → 6-mode bottom sheet/popover |
| **4.2.4** | Stop fields: planned arrival/departure date & time, duration of stay, notes | §4, §8, §11, §12 | `api.route.stopDetails`, `manual.M06` | Route tab → tap stop card → drawer with Arrival, Departure, auto/manual Duration, Notes |
| **4.2.5** | Route shared by whole group; changes visible to all members | §8, §9, §11 | `api.sync.routeVisibility`, `manual.M08` | Route mutations bump `trips.routeVersion` and `trips.dataVersion`; all clients sync |
| **4.3.1** | Add expense: title, amount, category (6), date, paidBy (1), splitAmong | §4, §5, §11 (`POST /expenses`), §12 | `api.expenses.create`, `manual.M04` | Floating `+ Expense` FAB → 3-step/single-sheet quick entry (Title, Amount, Category, PaidBy, Split) |
| **4.3.2** | Split types: Equal among selected, Exact amounts per person | §5, §11, §12 | `finance.split.equal`, `finance.split.exact`, `finance.split.exactValidation`, `manual.M04` | Expense sheet → segmented toggle `Equal` / `Exact` with live remaining counter for Exact |
| **4.3.3** | Late joiner & early leaver default rule + Admin override | §3.5, §6, §10, §11 | `finance.eligibility.*`, `api.expenses.adminOverride`, `manual.M02`, `manual.M03` | Expense sheet auto-checks time-eligible members; Admin gets expandable "Override ineligible members" toggle |
| **4.3.4** | Upfront/fixed costs entered in advance with who must pay | §3.4, §4, §6, §11 | `finance.upfront.inclusion`, `api.expenses.upfront`, `manual.M04` | Expense sheet → "Upfront / Fixed booking" switch (allows selecting any member regardless of join time) |
| **4.3.5** | Rounding handled so split shares always sum exactly to expense total | §5, §11 | `finance.split.roundingRemainder`, `finance.property.sumInvariant`, `manual.M05` | Expense sheet live preview & Expense detail view show exact per-person minor-unit shares |
| **4.4** | Live running net balance (who is owed, who owes) at any point | §7, §11 (`GET /trips/[id]/summary`), §12 | `finance.balances.running`, `manual.M05` | Balances tab & persistent top balance strip (green `+` owed / rose `-` owes / slate `0` settled) |
| **4.5.1** | End-of-trip: total trip cost and per-person spend | §7, §11 (`POST /close`, `GET /summary`), §12 | `finance.analytics.totals`, `manual.M10` | Settlement/Report tab (unlocked on Close + live preview toggle) → KPI cards |
| **4.5.2** | End-of-trip: category-wise breakdown (charts) | §7, §12 | `finance.analytics.categories`, `manual.M10` | Settlement tab → Recharts Donut/Pie + legend table with exact totals & % |
| **4.5.3** | End-of-trip: day-wise spending trend | §3.2, §7, §12 | `finance.analytics.dailyTrend`, `manual.M10` | Settlement tab → Recharts Bar/Area chart by trip-timezone calendar date |
| **4.5.4** | End-of-trip: paid vs. consumed per person | §7, §12 | `finance.analytics.paidVsConsumed`, `manual.M10` | Settlement tab → Recharts Grouped Bar chart + exact numeric table |
| **4.5.5** | End-of-trip: minimized settlement plan (debt simplification) | §7, §7.4 (Algorithm), §11, §12 | `finance.settlement.exactDP`, `finance.settlement.circular`, `finance.property.zeroAfterSettle`, `manual.M10` | Settlement tab → "Who Pays Whom" cards with copyable summary |
| **4.6.1** | Modern, clean UI with consistent design system | §12 (Design Tokens) | Visual audit (`manual.M11`) | Tailwind CSS v4 tokens, Inter + JetBrains Mono (tabular numerals), cohesive palette |
| **4.6.2** | Fully responsive, mobile-first | §12 (Navigation & Layout) | Mobile 375px & Desktop 1280px check (`manual.M11`) | Bottom tab bar on mobile (`<768px`), left rail/header on desktop (`>=768px`) |
| **4.6.3** | Meaningful loading, empty, and error states | §12 (Per-screen states) | UI state audit (`manual.M11`) | Skeleton loaders, actionable empty-state CTAs, inline field + toast errors |
| **4.6.4** | Quick expense entry (few taps) & easy route editing | §12 (Expense & Route UX) | Tap-count check (`manual.M04`, `manual.M06`) | 4-tap default equal expense; 1-tap leg mode change; 2-tap mid-route stop insert |
| **4.7** | Live public URL + GitHub repository | §2, §16 | Live URL smoke test from phone + incognito | Deployed on Vercel + Neon Postgres; demo trip accessible from `/` in 1 click |
| **S5.1** | Person joins mid-trip → not charged for earlier expenses unless overridden | §6, §13 | `finance.s5.lateJoiner`, `manual.M02` | Demo trip (Diya joins Day 3) + manual backdate test |
| **S5.2** | Person leaves early → not charged for expenses after exit | §6, §13 | `finance.s5.earlyLeaver`, `manual.M03` | Demo trip (Chirag leaves Day 3 18:00) + manual exit test |
| **S5.3** | Expense split among only some people → only those affected | §5, §7, §13 | `finance.s5.partialSplit`, `manual.M04` | Demo trip Exp 8 (Bhavna & Diya only) |
| **S5.4** | Same person pays and is in split → own share not owed to self | §5, §7, §13 | `finance.s5.payerInSplit`, `manual.M05` | Demo trip Exp 1, 2, 6, 7, 8 |
| **S5.5** | Amounts that don't divide evenly → rounding matches total exactly | §5, §13 | `finance.s5.unevenRounding`, `manual.M05` | Demo trip Exp 2 (`₹1000 / 3`) & Exp 7 (`₹2000 / 3`) |
| **S5.6** | Circular debts (A→B→C→A) → simplified in final settlement | §7.4, §13 | `finance.s5.circularDebt`, `manual.M10` | Demo trip Exp 3, 4, 5 (`A→B→C→A` ₹1,500 cycle cancels to ₹0) |
| **S5.7** | Two people editing at same time → no data loss or corruption | §8.4, §11 | `api.concurrency.routeInsert`, `api.concurrency.staleVersion`, `manual.M08` | Optimistic version checks (`409` + reload) + locked server-side rank allocation |
| **S5.8** | New stop added between two existing stops → route order updates for all | §8.1–8.2, §11 | `api.route.insertMiddle`, `manual.M06` | `+ Insert stop` on any leg → server assigns fractional rank + splits leg |
| **S5.9** | Travel mode changed between two stops → new mode saved & shown | §8.2, §11 | `api.route.changeLegMode`, `manual.M07` | Tap leg pill → select new mode → optimistic update + synced across clients |

---

## 2. Stack, Hosting & Reliability Plan

**Single Primary Stack (No Alternatives During Build):**
- **Framework:** Next.js 15 (App Router) with React 19 and TypeScript 5 (`strict: true`).
- **Styling & UI:** Tailwind CSS v4, Radix UI primitives (via shadcn/ui components copied into `src/components/ui`), Lucide React icons.
- **Charts:** Recharts (`ResponsiveContainer`, `PieChart`, `BarChart`, `AreaChart`).
- **Validation:** Zod (shared request/response schemas in `src/lib/validation/`).
- **Ordering Keys:** `fractional-indexing` (tiny zero-dependency lexicographic rank generator).
- **Database:** **Neon Serverless PostgreSQL** (Free Tier — 0.5 GB storage, 100 CU-hours/month, never permanently pauses after 7 days unlike Supabase Free).
- **ORM & Driver:** Drizzle ORM (`drizzle-orm`, `drizzle-kit`) + `@neondatabase/serverless` using `Pool` (supports full ACID `db.transaction()` and `SELECT ... FOR UPDATE`).
- **Testing:** Vitest (unit tests for pure financial engine + API/concurrency integration tests).
- **Hosting:** **Vercel (Hobby / Free Tier)** linked directly to the GitHub repo (automatic production deploys on push to `main`).

**One-Command Local Run:**
```bash
npm install
cp .env.example .env.local   # set DATABASE_URL (Neon dev branch or local Postgres)
npm run db:push              # pushes Drizzle schema
npm run db:seed              # idempotently seeds demo trip GOA2026
npm run dev                  # starts app at http://localhost:3000
```

**Keep-Alive & Cold-Start Mitigation:**
1. **Vercel Serverless Functions:** Next.js Route Handlers on Vercel wake in ~150–300 ms (no 50-second container sleep like Render Free).
2. **Neon Auto-Wake:** Neon Free suspends compute after 5 minutes of idle time and transparently wakes in ~300–500 ms on the first query. It does **not** pause or delete inactive projects.
3. **Resilient DB Wrapper (`src/db/index.ts`):** Configure `Pool` with `connectionTimeoutMillis: 8000` and wrap read/write helpers in a 1-attempt retry on transient `ETIMEDOUT` / `ECONNRESET` errors during cold wake.
4. **Health Check + Optional Ping:** Expose `GET /api/health` running `SELECT 1` (returns `200 { ok: true, db: "up", ts }`). Add `.github/workflows/keepalive.yml` hitting `${{ vars.APP_URL }}/api/health` every 30 minutes (consumes < 4 CU-hours/month, keeping Vercel lambdas warm while staying far under Neon's 100 CU-hour quota).

**Rollback Plan (If Vercel or Neon Fails):**
- Deploy the identical Next.js app to **Render Web Service** (Node 20) + **Supabase Postgres** (Transaction Pooler URI).
- Only `src/db/index.ts` changes (swap `@neondatabase/serverless` `Pool` to `pg` `Pool` — 5 lines). All Drizzle schemas, queries, and tests remain unchanged.

---

## 3. Ambiguities & Assumptions

Every ambiguity below is resolved with a deterministic default marked `ASSUMPTION`.

1. **Identity / Auth Model & Returning Users**
   - `ASSUMPTION`: **Passwordless Name + Persistent Member Token.** Creating or joining a trip issues a cryptographically random 32-byte `memberToken` (stored hashed via SHA-256 in `trip_members.token_hash`), persisted in an `HttpOnly`, `SameSite=Lax` cookie `wl_sessions` (JSON map of `{ [tripId]: rawToken }`, max-age 30 days) AND returned once so the client can also store it in `localStorage` (`wl_token_<tripId>`) and send header `X-Member-Token` (enables easy multi-tab testing and API tests).
   - **Returning User on New Device:** Any member can copy their personal reconnect URL (`/t/[tripId]?token=<rawToken>`) from their profile menu, or the Admin can regenerate/copy a member's reconnect link.
   - **Demo Trip Evaluator Switcher:** On trips where `isDemo = true` ONLY, the UI displays an "Evaluator Mode: Switch Member" pill bar that calls `POST /api/trips/[id]/demo-impersonate` to switch between Aarav (Admin), Bhavna, Chirag, and Diya in 1 click. Disabled (`403`) on all non-demo trips.

2. **Expense Date Granularity, Timezone & Day Boundaries**
   - `ASSUMPTION`: Every trip stores an IANA `timezone` (default `"Asia/Kolkata"`). Every expense stores `expenseAt` as a UTC `timestamptz`.
   - In the UI, the expense form provides a **Date (`YYYY-MM-DD`)** and **Time (`HH:MM`)** input in the trip's timezone (defaulting to current trip-local date & time). If a user changes only the date for a backdated expense without editing time, time defaults to `12:00` in the trip timezone so mid-day backdating is predictable; users can set any exact minute (e.g., `18:01` to test right after an `18:00` exit).
   - **Comparison to `joinedAt` / `leftAt`:** Exact UTC timestamp comparison (inclusive boundaries: `joinedAt <= expenseAt` and `expenseAt <= leftAt`).
   - **Day-wise trend grouping:** Group by calendar date (`YYYY-MM-DD`) obtained by converting `expenseAt` into `trip.timezone` (`Intl.DateTimeFormat('en-CA', { timeZone: trip.timezone })`).

3. **Editing Join/Exit Timestamps (Admin) & Retroactive Effect**
   - `ASSUMPTION`: Trip Admins can edit any member's `joinedAt` and `leftAt` timestamps (or clear `leftAt` to reactivate a left member) at any time while the trip is `OPEN`. This is essential so evaluators can simulate Day 1 / Day 3 joins in minutes.
   - Constraint: If `leftAt` is non-null, `leftAt >= joinedAt` (else `400 INVALID_MEMBERSHIP_WINDOW`).
   - **Retroactive Effect (`recalculateExistingSplits`, default `true`):**
     - For existing non-upfront `EQUAL` expenses where this member is in `splits` with `isOverride = false` and is now outside `[joinedAt, leftAt]`: if `splits.length >= 2`, remove this member and recompute the equal split deterministically across remaining participants. If they were the sole participant, keep them, set `isOverride = true`, and return a warning.
     - For existing `EXACT` expenses, `isUpfront = true` expenses, or `isOverride = true` rows: do NOT silently alter dollar/rupee figures; mark out-of-window split rows `isOverride = true` and return their expense IDs in `warnings`.
     - Existing expenses where the member was NOT included are never silently added to when `joinedAt` moves earlier (prevents surprising balance jumps); Admin can manually edit those expenses if desired.

4. **Upfront / Fixed Costs (`isUpfront`)**
   - `ASSUMPTION`: `isUpfront` is a boolean flag on `expenses` (default `false`), **not** a third split type. Upfront expenses still use `EQUAL` or `EXACT` split.
   - Because upfront costs (hotel advance, cab booking, tickets) are committed before arrival, `isUpfront = true` allows selecting any member of the trip regardless of their `joinedAt` / `leftAt` timestamps without marking them as Admin overrides.
   - Upfront costs are included in `paid`, `consumed`, `netBalance`, `totalCost`, `categoryBreakdown`, `paidVsConsumed`, and `settlement`. In the Day-wise Spending Trend, they appear on their `expenseAt` date (defaulting to trip `startDate` at `09:00` trip-local time), and the Day-wise chart includes a toggle ("Include upfront bookings", default ON) so users can inspect on-trip daily burn rate separately without changing totals.

5. **Admin Override & Participant Selection Semantics**
   - `ASSUMPTION`:
     - **Eligible members** for a non-upfront expense at `expenseAt`: members where `joinedAt <= expenseAt && (leftAt === null || expenseAt <= leftAt)`.
     - **Members** can select any non-empty subset of **eligible** members (so they can freely exclude an eligible member who didn't participate in an activity), or any non-left member on `isUpfront = true` expenses. Attempting to include a time-ineligible member on a non-upfront expense returns `403 FORBIDDEN_OVERRIDE`.
     - **Admins** can exclude any eligible member AND can explicitly include any time-ineligible member (late joiner on an earlier expense, or early leaver on a later expense). Those split rows are persisted with `isOverride = true`.
     - **UI Display:** Eligible members appear in the main checklist (checked by default for new expenses). Ineligible members appear in a collapsed muted section labeled *"Outside trip dates at this time (N)"* with badges (`Joined Dec 3`, `Left Dec 3`). For Members, those rows are disabled with a tooltip; for Admins, each row has an "Include (Admin Override)" toggle that adds an amber `Override` badge on the saved expense.

6. **Who Can Edit or Delete Expenses and Stops**
   - `ASSUMPTION`:
     - **Expenses:** While trip is `OPEN`, the **Admin** OR the **expense creator (`createdByMemberId`)** can edit or delete an expense. Other Members are read-only on expenses they did not create.
     - **Route Stops & Legs:** While trip is `OPEN`, **any active (non-left) Member or Admin** can add, edit, reorder, or delete stops and change leg travel modes (route planning is collaborative per Section 4.2.5 and 5.7). Left/inactive members are read-only unless they are Admin.

7. **Payer Eligibility & Payer Not in Split**
   - `ASSUMPTION`:
     - `paidByMemberId` must be a member of the trip. On non-upfront expenses, if a Member submits a payer who is time-ineligible, reject (`400 INELIGIBLE_PAYER`); Admins may assign any trip member as payer (e.g., an upfront/remote booking paid by someone who later left).
     - **Payer NOT in split:** Fully allowed (e.g., Aarav buys a train ticket solely for Bhavna). Payer gets `paid += amountMinor`, `consumed += 0` (so `netBalance += amountMinor`); split participants get `consumed += shareMinor`.
     - **Payer IN split:** Payer gets `paid += amountMinor` and `consumed += ownShareMinor`, so their net contribution from this expense is `+(amountMinor - ownShareMinor)`. They are never owed their own share.

8. **Trip Closing, Reversibility & Locking**
   - `ASSUMPTION`: Only a **Trip Admin** can close (`OPEN → CLOSED`) or reopen (`CLOSED → OPEN`) a trip.
   - When `CLOSED`, `closedAt` is recorded and **all mutations to expenses, route stops/legs, trip settings, and membership (except Reopen Trip and copying invite/settlement) are locked** (`409 TRIP_CLOSED`).
   - Reopening is permitted by Admin so evaluators or real groups who close early to inspect the report can fix a forgotten receipt and re-close cleanly.
   - Additionally, while `OPEN`, the Settlement & Analytics tab shows a live *"Preview (Trip still open)"* view; closing the trip displays the finalized *"Final Trip Settlement Report"* banner and locks numbers.

9. **Member With Non-Zero Balance Leaving / Marked Inactive**
   - `ASSUMPTION`: Allowed without blocking. Marking a member left only sets `leftAt` so they are excluded from *future* expenses. Their historical `paid`, `consumed`, and `netBalance` remain intact, and they remain included in Live Balances and the Final Settlement Plan until balances settle to 0. UI displays a gentle informational badge (`Left • Owes ₹4,283.33`) on their member card.

10. **Last-Admin Rule & Role Changes**
    - `ASSUMPTION`: Only an Admin can promote a Member to Admin or demote an Admin to Member.
    - **Last-Admin Protection:** The server rejects (`400 LAST_ADMIN_REQUIRED`) any attempt to demote the sole remaining Admin. A trip always has at least one Admin. (An Admin may still mark themselves left as a traveler while retaining Admin management rights.)

11. **Exact-Split Validation**
    - `ASSUMPTION`: When `splitType === "EXACT"`, every listed participant must have an integer `shareMinor >= 1`, no duplicate `memberId`, and `sum(shareMinor) === amountMinor`.
    - If `sum !== amountMinor`, server rejects with `400 SPLIT_SUM_MISMATCH` including `{ expectedMinor, actualMinor, diffMinor }`. Client displays a live remaining/excess counter and disables the Save button until `diffMinor === 0`.

12. **Base Currency, Storage & Precision**
    - `ASSUMPTION`: Single base currency per trip (selected at creation from ISO-4217 list including 0-decimal `JPY`, `KRW`, `VND`; 2-decimal `INR`, `USD`, `EUR`, `GBP`, `AED`, `AUD`, `CAD`, `SGD`, `THB`; 3-decimal `KWD`, `BHD`, `OMR`).
    - All amounts are stored as **integers in minor units** (`bigint` in PostgreSQL). Base currency is editable only while the trip has `0` expenses (`409 CURRENCY_LOCKED` once an expense exists). Formatting uses deterministic currency exponent lookup (`0`, `2`, or `3` decimals) via `formatMoney(minorUnits, currencyCode)`.

---

## 4. Data Model (PostgreSQL + Drizzle Schema)

All IDs are prefixed opaque strings (`nanoid(12)` or deterministic IDs for seed, e.g., `trip_...`, `mem_...`, `stop_...`, `leg_...`, `exp_...`). All timestamps are `TIMESTAMPTZ` stored in UTC.

```sql
-- 1. trips
CREATE TABLE trips (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  join_code         TEXT NOT NULL UNIQUE, -- uppercase alphanumeric 6-10 chars
  origin            TEXT NOT NULL CHECK (char_length(trim(origin)) BETWEEN 1 AND 120),
  destination       TEXT NOT NULL CHECK (char_length(trim(destination)) BETWEEN 1 AND 120),
  start_date        DATE NOT NULL,        -- YYYY-MM-DD in trip timezone
  end_date          DATE NOT NULL CHECK (end_date >= start_date),
  base_currency     TEXT NOT NULL DEFAULT 'INR', -- ISO-4217 uppercase 3-letter
  timezone          TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  status            TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
  closed_at         TIMESTAMPTZ,
  is_demo           BOOLEAN NOT NULL DEFAULT FALSE,
  route_version     INTEGER NOT NULL DEFAULT 1,
  data_version      INTEGER NOT NULL DEFAULT 1,
  version           INTEGER NOT NULL DEFAULT 1,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_trips_join_code ON trips (join_code);

-- 2. trip_members
CREATE TABLE trip_members (
  id                TEXT PRIMARY KEY,
  trip_id           TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name              TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 60),
  role              TEXT NOT NULL DEFAULT 'MEMBER' CHECK (role IN ('ADMIN', 'MEMBER')),
  joined_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at           TIMESTAMPTZ CHECK (left_at IS NULL OR left_at >= joined_at),
  token_hash        TEXT NOT NULL, -- SHA-256 hex of raw memberToken
  avatar_color      TEXT NOT NULL DEFAULT '#2563EB',
  version           INTEGER NOT NULL DEFAULT 1,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_members_trip_id ON trip_members (trip_id);
CREATE UNIQUE INDEX idx_members_trip_token ON trip_members (trip_id, token_hash);

-- 3. route_stops
CREATE TABLE route_stops (
  id                TEXT PRIMARY KEY,
  trip_id           TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name              TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 140),
  order_rank        TEXT NOT NULL, -- fractional-indexing lexicographic key
  planned_arrival   TIMESTAMPTZ,
  planned_departure TIMESTAMPTZ CHECK (
                      planned_arrival IS NULL OR planned_departure IS NULL
                      OR planned_departure >= planned_arrival
                    ),
  duration_minutes  INTEGER CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  notes             TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 1000),
  lat               DOUBLE PRECISION, -- optional, for Maps bonus
  lng               DOUBLE PRECISION, -- optional, for Maps bonus
  version           INTEGER NOT NULL DEFAULT 1,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_stops_trip_rank ON route_stops (trip_id, order_rank);
CREATE INDEX idx_stops_trip_id ON route_stops (trip_id);

-- 4. route_legs (invariant: exactly N-1 legs for N ordered stops)
CREATE TABLE route_legs (
  id                TEXT PRIMARY KEY,
  trip_id           TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  from_stop_id      TEXT NOT NULL REFERENCES route_stops(id) ON DELETE CASCADE,
  to_stop_id        TEXT NOT NULL REFERENCES route_stops(id) ON DELETE CASCADE,
  travel_mode       TEXT NOT NULL DEFAULT 'car'
                    CHECK (travel_mode IN ('car', 'bus', 'train', 'flight', 'bike', 'walking')),
  notes             TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  version           INTEGER NOT NULL DEFAULT 1,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (from_stop_id <> to_stop_id)
);
CREATE UNIQUE INDEX idx_legs_trip_pair ON route_legs (trip_id, from_stop_id, to_stop_id);
CREATE INDEX idx_legs_trip_id ON route_legs (trip_id);

-- 5. expenses
CREATE TABLE expenses (
  id                   TEXT PRIMARY KEY,
  trip_id              TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  title                TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 140),
  amount_minor         BIGINT NOT NULL CHECK (amount_minor > 0),
  category             TEXT NOT NULL
                       CHECK (category IN ('stay', 'food', 'transport', 'activities', 'shopping', 'other')),
  expense_at           TIMESTAMPTZ NOT NULL,
  paid_by_member_id    TEXT NOT NULL REFERENCES trip_members(id) ON DELETE RESTRICT,
  created_by_member_id TEXT NOT NULL REFERENCES trip_members(id) ON DELETE RESTRICT,
  split_type           TEXT NOT NULL CHECK (split_type IN ('EQUAL', 'EXACT')),
  is_upfront           BOOLEAN NOT NULL DEFAULT FALSE,
  notes                TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  version              INTEGER NOT NULL DEFAULT 1,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_expenses_trip_date ON expenses (trip_id, expense_at DESC);

-- 6. expense_splits
CREATE TABLE expense_splits (
  id                TEXT PRIMARY KEY,
  expense_id        TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  member_id         TEXT NOT NULL REFERENCES trip_members(id) ON DELETE RESTRICT,
  share_minor       BIGINT NOT NULL CHECK (share_minor > 0),
  is_override       BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE UNIQUE INDEX idx_splits_expense_member ON expense_splits (expense_id, member_id);
CREATE INDEX idx_splits_member_id ON expense_splits (member_id);
```

**Drizzle `bigint` Note:** Configure Drizzle columns with `bigint('amount_minor', { mode: 'number' })` and assert `Number.isSafeInteger(val) && val > 0` in Zod validation (safe up to `9,007,199,254,740,991` minor units = ₹90 trillion).

---

## 5. Money & Rounding Rules

### 5.1 Currency Precision Table
```ts
export const CURRENCY_META = {
  INR: { symbol: '₹', decimals: 2 },
  USD: { symbol: '$', decimals: 2 },
  EUR: { symbol: '€', decimals: 2 },
  GBP: { symbol: '£', decimals: 2 },
  AUD: { symbol: 'A$', decimals: 2 },
  CAD: { symbol: 'C$', decimals: 2 },
  SGD: { symbol: 'S$', decimals: 2 },
  AED: { symbol: 'AED ', decimals: 2 },
  THB: { symbol: '฿', decimals: 2 },
  JPY: { symbol: '¥', decimals: 0 },
  KRW: { symbol: '₩', decimals: 0 },
  VND: { symbol: '₫', decimals: 0 },
  KWD: { symbol: 'KD ', decimals: 3 },
  BHD: { symbol: 'BD ', decimals: 3 },
  OMR: { symbol: 'OMR ', decimals: 3 },
} as const;
```
- **Parsing user input (`parseMajorToMinor`):** Never use binary floating point (`parseFloat(s) * 100` fails on `19.99 * 100 = 1998.9999...`). Parse as a decimal string matching `/^\d+(\.\d+)?$/`: split on `.`, reject if fractional digits exceed `decimals`, right-pad fractional part with `0` to `decimals`, concatenate integer + fractional strings, convert via `Number.parseInt(..., 10)`.

### 5.2 Equal-Split Deterministic Rounding Rule
Given `amountMinor` (integer `> 0`) and non-empty unique `participantIds: string[]`:
1. Sort `participantIds` strictly ascending by UTF-16 code-unit order (`a < b ? -1 : a > b ? 1 : 0`), i.e., `memberId ASC`.
2. Let `N = sortedIds.length`.
3. `baseShare = Math.floor(amountMinor / N)`.
4. `remainder = amountMinor - (baseShare * N)` (guaranteed `0 <= remainder < N`).
5. For index `i = 0 .. N - 1`:
   - `shareMinor = i < remainder ? baseShare + 1 : baseShare`.
6. **Edge case (`amountMinor < N`):** If `amountMinor = 2` minor units and `N = 3`, `baseShare = 0`, `remainder = 2`, which would give the 3rd person `0`. Validation therefore requires `amountMinor >= N` for equal splits (`400 AMOUNT_TOO_SMALL_FOR_SPLIT`).
7. **Exactness Proof:** `remainder * (baseShare + 1) + (N - remainder) * baseShare = N * baseShare + remainder = amountMinor`.

**Worked Example A (Non-divisible 2-decimal INR, remainder = 1):**
- Expense: `₹1,000.00` (`amountMinor = 100000`), participants `["mem_03_chirag", "mem_01_aarav", "mem_02_bhavna"]`.
- Sorted IDs: `["mem_01_aarav", "mem_02_bhavna", "mem_03_chirag"]` (`N = 3`).
- `baseShare = floor(100000 / 3) = 33333`, `remainder = 1`.
- Shares: `mem_01_aarav = 33334` (`₹333.34`), `mem_02_bhavna = 33333` (`₹333.33`), `mem_03_chirag = 33333` (`₹333.33`).
- Sum: `33334 + 33333 + 33333 = 100000` (`₹1,000.00`).

**Worked Example B (Non-divisible 2-decimal INR, remainder = 2):**
- Expense: `₹2,000.00` (`amountMinor = 200000`), sorted participants `["mem_01_aarav", "mem_02_bhavna", "mem_04_diya"]` (`N = 3`).
- `baseShare = floor(200000 / 3) = 66666`, `remainder = 2`.
- Shares: `mem_01_aarav = 66667` (`₹666.67`), `mem_02_bhavna = 66667` (`₹666.67`), `mem_04_diya = 66666` (`₹666.66`).
- Sum: `66667 + 66667 + 66666 = 200000`.

**Worked Example C (0-decimal JPY):**
- Expense: `¥1,000` (`amountMinor = 1000`), `N = 3` (`m1, m2, m3`).
- Shares: `m1 = 334`, `m2 = 333`, `m3 = 333`. Sum = `1000`.

### 5.3 Exact-Split Validation Rule
Given `amountMinor` and `exactSplits: Array<{ memberId: string; shareMinor: number }>`:
1. `exactSplits.length >= 1`.
2. All `memberId` values must be unique and belong to the trip.
3. Every `shareMinor` must satisfy `Number.isSafeInteger(shareMinor) && shareMinor > 0`.
4. `sum(exactSplits.map(s => s.shareMinor)) === amountMinor`. Otherwise reject with `SPLIT_SUM_MISMATCH`.

### 5.4 Payer-in-Own-Split Exclusion Rule
- No special-case subtraction hack is needed because net balance is defined as `paid - consumed`:
  - **Worked Example D:** Aarav pays `₹1,000.00` (`100000`) split equally among Aarav (`33334`), Bhavna (`33333`), Chirag (`33333`).
  - Aarav: `paid = 100000`, `consumed = 33334`, `net = +66666` (`+₹666.66`, owed by Bhavna + Chirag). His own `33334` share cancels out and is NOT owed to himself.
  - Bhavna: `paid = 0`, `consumed = 33333`, `net = -33333`.
  - Chirag: `paid = 0`, `consumed = 33333`, `net = -33333`.
  - Sum of nets = `+66666 - 33333 - 33333 = 0`.

---

## 6. Membership-Time Rules

### 6.1 Eligibility Predicate
```ts
export function isMemberTimeEligible(
  member: { joinedAt: Date; leftAt: Date | null },
  expenseAt: Date
): boolean {
  const e = expenseAt.getTime();
  const j = member.joinedAt.getTime();
  if (e < j) return false;
  if (member.leftAt !== null && e > member.leftAt.getTime()) return false;
  return true;
}
```
- **Exact join boundary (`expenseAt === joinedAt`):** Eligible (`true`).
- **Exact exit boundary (`expenseAt === leftAt`):** Eligible (`true`).
- **1 millisecond before join or 1 millisecond after exit:** Ineligible (`false`).

### 6.2 Participant Resolution Rules
For an expense with `(expenseAt, isUpfront, requestedParticipantIds, actorRole)`:
1. If `isUpfront === true`: every `memberId` in `requestedParticipantIds` is valid with `isOverride = false` (upfront commitments are explicitly designated).
2. If `isUpfront === false`:
   - Partition `requestedParticipantIds` into `eligible` (`isMemberTimeEligible === true`) and `ineligible` (`isMemberTimeEligible === false`).
   - If `ineligible.length > 0` and `actorRole !== 'ADMIN'`: reject with `403 FORBIDDEN_OVERRIDE`.
   - If `ineligible.length > 0` and `actorRole === 'ADMIN'`: accept and store `isOverride = true` on those ineligible split rows, `isOverride = false` on eligible split rows.
   - Eligible members omitted from `requestedParticipantIds` are simply excluded (partial split).

### 6.3 Worked Example (Day-3 Joiner + Early Leaver)
- **Aarav:** joined `Dec 1 09:00 IST`, `leftAt = null`.
- **Chirag (Early Leaver):** joined `Dec 1 09:00 IST`, left `Dec 3 18:00 IST`.
- **Diya (Late Joiner):** joined `Dec 3 10:00 IST`, `leftAt = null`.
- **Expense on Dec 2 14:00 IST (non-upfront):**
  - Eligible: `[Aarav, Chirag]`. Diya is ineligible (`Dec 2 14:00 < Dec 3 10:00`) → NOT auto-selected.
  - Only Admin can override to include Diya (`isOverride = true`).
- **Expense on Dec 3 13:30 IST (non-upfront):**
  - Eligible: `[Aarav, Chirag, Diya]` (Diya already joined at 10:00; Chirag has not left until 18:00).
- **Expense on Dec 4 11:00 IST (non-upfront):**
  - Eligible: `[Aarav, Diya]`. Chirag is ineligible (`Dec 4 11:00 > Dec 3 18:00`) → NOT auto-selected.

---

## 7. Balances, Analytics & Debt Simplification

### 7.1 Formulas (Computed Deterministically From Stored Expenses & Splits)
For every trip member `m`:
- `paidMinor(m) = sum(e.amountMinor for all expenses e where e.paidByMemberId === m.id)`
- `consumedMinor(m) = sum(s.shareMinor for all splits s where s.memberId === m.id)`
- `netMinor(m) = paidMinor(m) - consumedMinor(m)`
  - `netMinor > 0`: **Owed money** (creditor)
  - `netMinor < 0`: **Owes money** (debtor)
  - `netMinor === 0`: **Settled**
- **Global Invariants (verified in unit tests):**
  - `sum(paidMinor) === sum(consumedMinor) === totalTripCostMinor`
  - `sum(netMinor) === 0`

### 7.2 Live Balances (Section 4.4)
- Recomputed on demand by `computeBalances(members, expenses)` on every `GET /api/trips/[id]/summary` and mirrored immediately in client state after mutations.
- Displayed sorted by `netMinor DESC, memberId ASC` (largest creditors at top, then settled, then largest debtors at bottom), showing `paid`, `consumed`, and `net` badge.

### 7.3 End-of-Trip Analytics Outputs (Section 4.5)
| Section 4.5 Output | Exact Calculation | Visualization |
| :--- | :--- | :--- |
| **1. Total Trip Cost & Per-Person Spend** | `totalCostMinor = sum(e.amountMinor)`. Per-person spend lists each member's `consumedMinor` (actual share) alongside `averagePerMemberMinor = Math.round(totalCostMinor / members.length)` as an informational KPI. | KPI header cards + per-person summary table |
| **2. Category-wise Breakdown** | For each of the 6 categories (`stay, food, transport, activities, shopping, other`): `totalMinor`, `count`, `percentage = totalCostMinor === 0 ? 0 : Number(((totalMinor / totalCostMinor) * 100).toFixed(2))`. Sorted by `totalMinor DESC, category ASC`. | Recharts **Donut Chart** + color-coded breakdown list |
| **3. Day-wise Spending Trend** | Group expenses by `tripLocalDate = formatInTimeZone(e.expenseAt, trip.timezone, 'YYYY-MM-DD')`. Include every date from `min(trip.startDate, minExpenseDate)` through `max(trip.endDate, maxExpenseDate)` with `0` for zero-spend days so the timeline has no gaps. Track both `totalMinor` and `onTripMinor` (excluding `isUpfront = true`) so UI toggle works instantaneously. | Recharts **Bar Chart** (with optional upfront-costs toggle, default ON) |
| **4. Paid vs. Consumed** | For each member (sorted by `memberId ASC`): `{ memberId, name, paidMinor, consumedMinor, netMinor }`. | Recharts **Grouped Bar Chart** (Paid vs. Consumed side-by-side) + exact table |
| **5. Settlement Plan** | Output of `simplifyDebts(balances)` (§7.4): list of `{ fromMemberId, toMemberId, amountMinor }`. | Actionable transfer cards (`Bhavna → Aarav: ₹2,250.00`) + "Copy Settlement Text" button |

### 7.4 Debt Simplification Algorithm (Exact DP for `M <= 12`, Greedy Fallback for `M > 12`)

**Input:** `balances: Array<{ memberId: string; netMinor: number }>` (invariant: `sum(netMinor) === 0`).

1. Filter to non-zero entries: `active = balances.filter(b => b.netMinor !== 0)`.
2. Sort `active` deterministically by `memberId ASC`. Let `M = active.length`.
3. If `M === 0`, return `[]`.
4. **Helper `settleSubsetGreedy(subset)`:**
   - Partition `subset` (guaranteed zero-sum) into:
     - `debtors`: `{ memberId, remaining: -netMinor }` for `netMinor < 0`
     - `creditors`: `{ memberId, remaining: netMinor }` for `netMinor > 0`
   - Loop while `debtors.length > 0 && creditors.length > 0`:
     - Sort `debtors` by `remaining DESC, memberId ASC`.
     - Sort `creditors` by `remaining DESC, memberId ASC`.
     - `transfer = Math.min(debtors[0].remaining, creditors[0].remaining)`.
     - Emit `{ fromMemberId: debtors[0].memberId, toMemberId: creditors[0].memberId, amountMinor: transfer }`.
     - Decrement both `remaining` by `transfer`; remove any entry with `remaining === 0`.
   - Returns at most `subset.length - 1` transfers.
5. **Exact Minimum-Transaction Partition (`M <= 12`):**
   - Let `totalMasks = 1 << M` (at most `4096`).
   - Compute `subsetSum = new Int32Array(totalMasks)` (or `Float64Array` for `>2^31` safe integer minor units!) for all masks `1 .. totalMasks - 1`:
     - `lsb = mask & -mask`, `bit = Math.clz32(lsb) ^ 31` (`Math.log2(lsb)`), `subsetSum[mask] = subsetSum[mask ^ lsb] + active[bit].netMinor`.
   - Initialize `dp = new Int8Array(totalMasks)` (max number of disjoint zero-sum subsets partitioning `mask`) and `choice = new Int16Array(totalMasks)` (chosen first zero-sum submask).
   - For `mask = 1` to `totalMasks - 1`:
     - If `subsetSum[mask] !== 0`, continue.
     - `dp[mask] = 1`, `choice[mask] = mask`.
     - Let `lsb = mask & -mask`.
     - Iterate proper submasks `sub = (mask - 1) & mask` down to `1` (`sub = (sub - 1) & mask`):
       - Only consider `sub` if `(sub & lsb) !== 0` and `subsetSum[sub] === 0` (eliminates symmetric duplicates).
       - Let `rest = mask ^ sub`. (Since `subsetSum[mask] === 0` and `subsetSum[sub] === 0`, `subsetSum[rest] === 0` automatically.)
       - Candidate count: `cand = dp[sub] + dp[rest]`.
       - **Deterministic tie-break:** Update if `cand > dp[mask]`, OR (`cand === dp[mask]` and `sub < choice[mask]`).
         - Set `dp[mask] = cand`, `choice[mask] = sub`.
   - Reconstruct disjoint subsets recursively from `fullMask = totalMasks - 1` using `choice[]`.
   - Call `settleSubsetGreedy(subset)` on each disjoint subset and concatenate all transfers.
   - Total transactions = `M - dp[fullMask]` (provably the global minimum!).
6. **Large-Group Fallback (`M > 12`):**
   - Run `settleSubsetGreedy(active)` directly. Guaranteed `<= M - 1` transactions and 100% deterministic.
7. **Final Output Ordering:**
   - Sort all emitted transfers by `fromMemberId ASC, toMemberId ASC, amountMinor DESC`.

**Worked Circular Debt Examples:**
- **Example 1 (Balanced 3-way cycle `A → B → C → A`):**
  - A pays `₹1,500` for B; B pays `₹1,500` for C; C pays `₹1,500` for A.
  - Net balances: `A = 0`, `B = 0`, `C = 0` → `active = []` → Settlement: **`[]` (0 transactions)**.
- **Example 2 (Unbalanced cycle `A → B ₹500`, `B → C ₹300`, `C → A ₹300`):**
  - Net balances: `A = +20000`, `B = -20000`, `C = 0` → `active = [A, B]` → Settlement: **`B → A: ₹200.00` (1 transaction instead of 3)**.
- **Example 3 (Exact DP beats naive greedy, `M = 6`):**
  - Net balances: `A: +1000, B: +600, C: +400, D: -700, E: -700, F: -600`.
  - Naive greedy emits **5 transactions** (`D→A 700, E→B 600, F→C 400, F→A 200, E→A 100`).
  - Exact DP finds 2 zero-sum subsets `{B:+600, F:-600}` (1 tx) and `{A:+1000, C:+400, D:-700, E:-700}` (3 tx) → emits **4 transactions** (`F→B 600, D→A 700, E→A 300, E→C 400`).

---

## 8. Route Model & Concurrency

### 8.1 Stop Ordering (`fractional-indexing`)
- Stops are ordered by `order_rank COLLATE "C" ASC` (byte-order ASCII sort, matching JS `<` comparison; use `ORDER BY order_rank COLLATE "C" ASC` in PostgreSQL!).
- Inserting a stop between `prevStop` and `nextStop` computes `generateKeyBetween(prevStop?.orderRank ?? null, nextStop?.orderRank ?? null)` **on the server** inside a locked transaction.
- Stops at index `0` and index `length - 1` are rendered with `Origin` and `Destination` badges automatically (and `trips.origin` / `trips.destination` sync to the first/last stop's name when those stops are renamed/replaced).
- Minimum route invariant: a trip always has at least **2 stops** (deleting a stop when `count <= 2` returns `400 MIN_STOPS_REQUIRED`).

### 8.2 Leg Creation, Splitting & Merging Rules
Every pair of consecutive stops `(S[i], S[i+1])` has exactly one `route_legs` row with `travelMode ∈ {car, bus, train, flight, bike, walking}`.
- **Insert stop `X` between `A` and `B`** (existing leg `A → B` has mode `M`):
  1. Delete leg `A → B`.
  2. Create leg `A → X` with `travelMode = req.incomingMode ?? M`.
  3. Create leg `X → B` with `travelMode = req.outgoingMode ?? M`.
- **Insert stop `X` before `S[0]` (new origin):** Create leg `X → S[0]` with `req.outgoingMode ?? 'car'`.
- **Insert stop `X` after `S[last]` (new destination):** Create leg `S[last] → X` with `req.incomingMode ?? 'car'`.
- **Remove intermediate stop `X` between `A` and `B`** (existing legs `A → X` mode `M_in`, `X → B` mode `M_out`):
  1. Delete `X` (cascades legs `A → X` and `X → B`).
  2. Create merged leg `A → B` with `travelMode = M_in
- **Remove intermediate stop `X` between `A` and `B`** (existing legs `A → X` mode `M_in`, `X → B` mode `M_out`):
  1. Delete `X` (cascades legs `A → X` and `X → B`).
  2. Create merged leg `A → B` with `travelMode = M_in` (the incoming leg's mode is preserved deterministically; notes default to `""`).
- **Remove first stop `S[0]` or last stop `S[last]`:** Deleting the stop cascades its single adjacent leg; no new leg is needed.
- **Reorder stops (`POST /api/trips/[id]/stops/reorder`):**
  - Accepts ordered list `stopIds: string[]` (must match the exact current set of trip stops) and `expectedRouteVersion: number`.
  - Server preserves existing leg `travelMode` and `notes` for any consecutive pair `(u, v)` that existed before the reorder, and assigns `travelMode = 'car'` for newly formed consecutive pairs.
  - Reassigns fresh clean `order_rank` values sequentially via `generateNKeysBetween(null, null, stopIds.length)`.

### 8.3 Arrival, Departure & Duration Rules (Source of Truth)
- **Source of Truth:** `plannedArrival` and `plannedDeparture` (UTC `TIMESTAMPTZ`) are authoritative whenever both are present.
- **Derivation & Validation:**
  1. If both `plannedArrival` and `plannedDeparture` are provided:
     - Validate `plannedDeparture >= plannedArrival` (else `400 INVALID_STOP_TIMES`).
     - Server computes `durationMinutes = Math.round((plannedDeparture - plannedArrival) / 60000)` (overrides any stale client-submitted duration).
  2. If only `plannedArrival` and `durationMinutes` (`>= 0`) are provided:
     - Server computes `plannedDeparture = new Date(plannedArrival.getTime() + durationMinutes * 60000)`.
  3. If only `durationMinutes` is provided (no timestamps yet): store `durationMinutes` as planned stay length (`plannedArrival = null`, `plannedDeparture = null`).
  4. **Inter-stop warning (non-blocking):** If stop `i+1`'s `plannedArrival < stop[i].plannedDeparture`, save succeeds and the response includes `warnings: [{ code: "OVERLAPPING_STOP_TIMES", stopId }]` so the UI highlights the conflict with an amber badge without blocking quick itinerary sketching.

### 8.4 Concurrency Control (Zero Lost Updates / Zero Corruption)
All route-topology mutations (`POST /stops`, `DELETE /stops/[stopId]`, `POST /stops/reorder`) and record edits (`PATCH /stops/[stopId]`, `PATCH /legs/[legId]`, `PATCH /expenses/[expenseId]`, `PATCH /members/[memberId]`, `PATCH /trips/[id]`) follow strict PostgreSQL transactional guarantees:

1. **Row-Level Lock for Route Topology (`SELECT id, route_version FROM trips WHERE id = $1 FOR UPDATE`):**
   - **Concurrent inserts at the same position (User A & User B both click "Insert between Mumbai and Panaji" simultaneously):**
     - Both requests send `{ afterStopId: "stop_01", beforeStopId: "stop_03" }`.
     - Tx 1 acquires the trip row lock, inserts `Stop A` with `generateKeyBetween(rank(stop_01), rank(stop_03))`, splits leg `stop_01 → stop_03` into `stop_01 → A → stop_03`, increments `route_version` and `data_version`, commits.
     - Tx 2 acquires the trip row lock immediately after. It re-reads current neighbors: `stop_01` is now followed by `Stop A` (not `stop_03`). Instead of failing or corrupting legs, Tx 2 inserts `Stop B` immediately after `afterStopId` (`stop_01`) and before the current next stop (`Stop A`), splitting `stop_01 → A` into `stop_01 → B → A`, increments `route_version` and `data_version`, commits.
     - **Result:** Both stops survive, ranks are strictly unique, legs form an unbroken chain `stop_01 → B → A → stop_03`, zero data loss, zero duplicate legs.
   - **Reorder vs. Delete race:**
     - `POST /stops/reorder` checks `trip.route_version === req.expectedRouteVersion` inside `FOR UPDATE`. If a concurrent delete or insert bumped `route_version`, returns `409 VERSION_CONFLICT` with the fresh `{ routeVersion, stops, legs }` payload so the client re-renders the latest route immediately without clobbering the delete.
2. **Per-Record Optimistic Concurrency (`version` integer on every mutable table):**
   - Every `PATCH` requires `expectedVersion: number`.
   - `UPDATE <table> SET ..., version = version + 1, updated_at = NOW() WHERE id = $1 AND version = $2 RETURNING *`.
   - If 0 rows updated: return `409 VERSION_CONFLICT` with `{ code: "VERSION_CONFLICT", currentRecord }`.
   - Client displays a clean banner/toast: *"Updated by another member — showing latest version."* and refreshes the form with `currentRecord` so the user never silently overwrites another member's edit.
   - Exception: `PATCH /stops/[stopId]` supports **safe field-level merge** only when a client sends a subset of fields? **No — simpler and safer:** require `expectedVersion` and return `409` with `currentRecord`; the client merges untouched fields or reloads cleanly. (Deterministic, zero accidental merge bugs.)
3. **Global Monotonic `data_version`:**
   - Every successful write inside a trip increments `trips.data_version = trips.data_version + 1` in the same transaction.

---

## 9. Multi-User Sync Strategy

- **Baseline (Mandatory & Rock-Solid):**
  - Lightweight sync endpoint `GET /api/trips/[id]/sync?sinceVersion=<n>`:
    - Runs a single indexed PK lookup (`SELECT data_version, route_version, status FROM trips WHERE id = $1`).
    - If `trip.data_version === sinceVersion`, returns `200 { changed: false, dataVersion }` (~40 bytes, <5 ms).
    - If changed, returns `200 { changed: true, dataVersion, routeVersion }` and the client fetches the full snapshot (`GET /api/trips/[id]`) + summary (`GET /api/trips/[id]/summary`) in parallel.
  - Client polls `GET /sync` every **5 seconds** while `document.visibilityState === 'visible'` (pauses when tab is backgrounded to conserve Neon CU-hours), PLUS immediately on `window.focus` and via an explicit **Refresh** icon button in the trip header showing `"Synced just now"`.
- **Why NOT SSE/WebSockets:** Vercel Serverless Functions cap streaming durations on Hobby tier and complicate connection pooling against Neon. 5-second `dataVersion` polling delivers near-real-time multi-user sync with zero dropped connections and minimal DB load.

---

## 10. Permissions Matrix (Server-Enforced)

Every trip-scoped endpoint resolves the caller's `trip_members` record from `X-Member-Token` header or `wl_sessions` cookie. Unauthenticated requests return `401 UNAUTHORIZED`; cross-trip tokens return `403 FORBIDDEN`.

| Action | Trip Admin | Active Member | Left Member | When Trip is `CLOSED` |
| :--- | :---: | :---: | :---: | :---: |
| View trip, route, expenses, balances, settlement | Yes | Yes | Yes | Yes |
| Copy invite link / join code | Yes | Yes | Yes | Yes |
| Edit trip metadata (name, dates, timezone, currency*) | Yes | No (`403`) | No (`403`) | No (`409`) |
| Close trip (`OPEN → CLOSED`) | Yes | No (`403`) | No (`403`) | No-op / `409` |
| Reopen trip (`CLOSED → OPEN`) | Yes | No (`403`) | No (`403`) | **Yes (Admin only)** |
| Edit member `joinedAt` / `leftAt` or mark member Left | Yes | No (`403`) | No (`403`) | No (`409`) |
| Promote / demote member role (respecting Last Admin) | Yes | No (`403`) | No (`403`) | No (`409`) |
| Add / edit / reorder / delete route stops & change leg modes | Yes | Yes | No (`403`) | No (`409`) |
| Create expense (with time-eligible participants or upfront) | Yes | Yes | No (`403`) | No (`409`) |
| Create/edit expense including time-ineligible member (Override) | **Yes** | No (`403`) | No (`403`) | No (`409`) |
| Edit / delete own created expense | Yes | Yes | No (`403`) | No (`409`) |
| Edit / delete another member's expense | **Yes** | No (`403`) | No (`403`) | No (`409`) |
| Demo-only member switcher (`isDemo === true` only) | Yes (Public) | Yes (Public) | Yes (Public) | Yes (Public) |

*\*Base currency editable only when trip has 0 expenses (`409 CURRENCY_LOCKED`).*

---

## 11. API Contract & Pure Financial Engine Interface

### 11.1 Standard Error Envelope
Every non-2xx response returns:
```json
{
  "error": {
    "code": "SPLIT_SUM_MISMATCH",
    "message": "Exact split shares (95000) must equal expense total (100000).",
    "details": { "expectedMinor": 100000, "actualMinor": 95000, "diffMinor": -5000 }
  }
}
```

### 11.2 Endpoints

| Method & Path | Auth | Request Body / Query | Response (`2xx`) | Key Errors |
| :--- | :--- | :--- | :--- | :--- |
| `GET /api/health` | Public | — | `200 { ok: true, db: "up", ts }` | `503 DB_UNAVAILABLE` |
| `GET /api/demo` | Public | — | `200 { tripId, joinCode, name }` | `404 DEMO_NOT_SEEDED` |
| `POST /api/trips` | Public | `{ name, origin, destination, startDate, endDate, baseCurrency, timezone?, creatorName }` | `201 { trip, member, memberToken, stops, legs }` (+ sets cookie) | `400 VALIDATION_ERROR` |
| `GET /api/join/[code]` | Public | — | `200 { trip: { id, name, origin, destination, startDate, endDate, baseCurrency, status, memberCount } }` | `404 TRIP_NOT_FOUND` |
| `POST /api/join/[code]` | Public | `{ name }` | `201 { tripId, member, memberToken }` (+ sets cookie) | `404 TRIP_NOT_FOUND`, `409 TRIP_CLOSED` |
| `POST /api/trips/[id]/demo-impersonate` | Public (`isDemo` only) | `{ memberId }` | `200 { member, memberToken }` (+ sets cookie) | `403 NOT_DEMO_TRIP`, `404 MEMBER_NOT_FOUND` |
| `GET /api/trips/[id]` | Member | — | `200 { trip, currentMember, members, stops, legs, expenses }` (expenses include `splits[]`) | `401`, `403`, `404` |
| `GET /api/trips/[id]/sync` | Member | `?sinceVersion=N` | `200 { changed, dataVersion, routeVersion, status }` | `401`, `403` |
| `PATCH /api/trips/[id]` | Admin | `{ name?, startDate?, endDate?, baseCurrency?, timezone?, expectedVersion }` | `200 { trip }` | `403`, `409 VERSION_CONFLICT`, `409 CURRENCY_LOCKED`, `409 TRIP_CLOSED` |
| `POST /api/trips/[id]/close` | Admin | `{ expectedVersion }` | `200 { trip, summary }` | `403`, `409 VERSION_CONFLICT` |
| `POST /api/trips/[id]/reopen` | Admin | `{ expectedVersion }` | `200 { trip }` | `403`, `409 VERSION_CONFLICT` |
| `PATCH /api/trips/[id]/members/[mid]` | Admin | `{ role?, joinedAt?, leftAt?, recalculateExistingSplits?, expectedVersion }` | `200 { member, warnings: string[], recalculatedExpenseIds: string[] }` | `400 INVALID_MEMBERSHIP_WINDOW`, `400 LAST_ADMIN_REQUIRED`, `403`, `409` |
| `POST /api/trips/[id]/stops` | Active Member / Admin | `{ name, afterStopId?, beforeStopId?, plannedArrival?, plannedDeparture?, durationMinutes?, notes?, incomingMode?, outgoingMode? }` | `201 { stop, stops, legs, routeVersion, warnings }` | `400 INVALID_STOP_TIMES`, `403`, `404`, `409 TRIP_CLOSED` |
| `PATCH /api/trips/[id]/stops/[stopId]` | Active Member / Admin | `{ name?, plannedArrival?, plannedDeparture?, durationMinutes?, notes?, expectedVersion }` | `200 { stop, warnings }` | `400 INVALID_STOP_TIMES`, `403`, `409 VERSION_CONFLICT` |
| `DELETE /api/trips/[id]/stops/[stopId]` | Active Member / Admin | `?expectedRouteVersion=N` (optional) | `200 { stops, legs, routeVersion }` | `400 MIN_STOPS_REQUIRED`, `403`, `409 TRIP_CLOSED` |
| `POST /api/trips/[id]/stops/reorder` | Active Member / Admin | `{ stopIds: string[], expectedRouteVersion }` | `200 { stops, legs, routeVersion }` | `400 INVALID_STOP_SET`, `403`, `409 VERSION_CONFLICT` |
| `PATCH /api/trips/[id]/legs/[legId]` | Active Member / Admin | `{ travelMode?, notes?, expectedVersion }` | `200 { leg }` | `400 INVALID_MODE`, `403`, `409 VERSION_CONFLICT` |
| `POST /api/trips/[id]/expenses` | Active Member / Admin | `{ title, amountMinor, category, expenseAt, paidByMemberId, splitType, isUpfront, notes?, participantIds?, exactSplits? }` | `201 { expense, summary }` | `400 SPLIT_SUM_MISMATCH`, `400 AMOUNT_TOO_SMALL_FOR_SPLIT`, `400 INELIGIBLE_PAYER`, `403 FORBIDDEN_OVERRIDE`, `409 TRIP_CLOSED` |
| `PATCH /api/trips/[id]/expenses/[eid]` | Creator or Admin | `{ title?, amountMinor?, category?, expenseAt?, paidByMemberId?, splitType?, isUpfront?, notes?, participantIds?, exactSplits?, expectedVersion }` | `200 { expense, summary }` | `400`, `403`, `409 VERSION_CONFLICT`, `409 TRIP_CLOSED` |
| `DELETE /api/trips/[id]/expenses/[eid]` | Creator or Admin | — | `200 { deletedId, summary }` | `403`, `404`, `409 TRIP_CLOSED` |
| `GET /api/trips/[id]/summary` | Member | — | `200 { totalCostMinor, averagePerMemberMinor, balances, categoryBreakdown, dailyTrend, paidVsConsumed, settlements }` | `401`, `403` |

### 11.3 Pure Financial Engine Module Interface (`src/lib/finance/engine.ts`)
Zero database, zero HTTP, zero React, zero side effects. Fully unit-testable with Vitest.

```ts
export type CurrencyCode =
  | 'INR' | 'USD' | 'EUR' | 'GBP' | 'AUD' | 'CAD' | 'SGD' | 'AED' | 'THB'
  | 'JPY' | 'KRW' | 'VND' | 'KWD' | 'BHD' | 'OMR';

export type ExpenseCategory =
  | 'stay' | 'food' | 'transport' | 'activities' | 'shopping' | 'other';

export type SplitType = 'EQUAL' | 'EXACT';
export type MemberRole = 'ADMIN' | 'MEMBER';

export interface MemberInput {
  id: string;
  name: string;
  role: MemberRole;
  joinedAt: Date;
  leftAt: Date | null;
}

export interface ExpenseSplitRecord {
  memberId: string;
  shareMinor: number;
  isOverride: boolean;
}

export interface ExpenseInput {
  id: string;
  title: string;
  amountMinor: number;
  category: ExpenseCategory;
  expenseAt: Date;
  paidByMemberId: string;
  splitType: SplitType;
  isUpfront: boolean;
  splits: ExpenseSplitRecord[];
}

export interface MemberBalance {
  memberId: string;
  name: string;
  paidMinor: number;
  consumedMinor: number;
  netMinor: number; // paidMinor - consumedMinor
}

export interface SettlementTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
}

export interface CategoryTotal {
  category: ExpenseCategory;
  totalMinor: number;
  count: number;
  percentage: number; // 0..100 rounded to 2 decimals
}

export interface DailySpendPoint {
  date: string;        // YYYY-MM-DD in trip timezone
  totalMinor: number;  // includes upfront
  onTripMinor: number; // excludes isUpfront === true
  count: number;
}

export interface TripSummary {
  totalCostMinor: number;
  averagePerMemberMinor: number;
  balances: MemberBalance[];
  categoryBreakdown: CategoryTotal[];
  dailyTrend: DailySpendPoint[];
  paidVsConsumed: MemberBalance[];
  settlements: SettlementTransfer[];
}

// Pure exported functions (all deterministic):
export function parseMajorToMinor(input: string, currency: CurrencyCode): number;
export function formatMinorToDisplay(minor: number, currency: CurrencyCode): string;
export function isMemberTimeEligible(member: Pick<MemberInput, 'joinedAt' | 'leftAt'>, expenseAt: Date): boolean;
export function getEligibleMembers(members: MemberInput[], expenseAt: Date): MemberInput[];
export function calculateEqualSplit(amountMinor: number, participantIds: string[]): Array<{ memberId: string; shareMinor: number }>;
export function validateExactSplit(amountMinor: number, exactSplits: Array<{ memberId: string; shareMinor: number }>): Array<{ memberId: string; shareMinor: number }>;
export function resolveExpenseSplits(params: {
  amountMinor: number;
  expenseAt: Date;
  paidByMemberId: string;
  splitType: SplitType;
  isUpfront: boolean;
  actorRole: MemberRole;
  members: MemberInput[];
  participantIds?: string[];
  exactSplits?: Array<{ memberId: string; shareMinor: number }>;
}): ExpenseSplitRecord[];
export function computeBalances(members: MemberInput[], expenses: ExpenseInput[]): MemberBalance[];
export function simplifyDebts(balances: Array<{ memberId: string; netMinor: number }>): SettlementTransfer[];
export function computeTripSummary(params: {
  members: MemberInput[];
  expenses: ExpenseInput[];
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  timezone: string;
}): TripSummary;
```

---

## 12. UX & Design System Specification

### 12.1 Design Tokens (Tailwind v4 Theme in `src/app/globals.css`)
- **Typography:**
  - UI Sans: `Inter` (`--font-sans`)
  - Financial Figures: `JetBrains Mono` (`--font-mono`) with `font-variant-numeric: tabular-nums` on every currency amount so columns align cleanly.
- **Color Palette (Clean Travel Ledger — Light Mode Default):**
  - Surface Background: `#F8FAFC` (`slate-50`)
  - Card Surface: `#FFFFFF` with `1px solid #E2E8F0` (`slate-200`) and `rounded-2xl`
  - Primary Accent (Indigo): `#4F46E5` (`indigo-600`, hover `#4338CA`)
  - Owed / Positive Money (Emerald): `#059669` text on `#ECFDF5` pill
  - Owes / Negative Money (Rose): `#E11D48` text on `#FFF1F2` pill
  - Override / Warning (Amber): `#D97706` text on `#FFFBEB` pill
  - Category Chart Palette (distinct, colorblind-friendly): `stay #4F46E5`, `food #F59E0B`, `transport #0EA5E9`, `activities #10B981`, `shopping #EC4899`, `other #64748B`.
- **Spacing & Touch Targets:** Minimum `44px × 44px` hit areas on all mobile buttons, leg mode pills, and checkboxes. Max container width `1120px` on desktop; `16px` horizontal padding on mobile.

### 12.2 Screen Map & Mobile-First Navigation
1. **Landing (`/`)**
   - Hero value prop + **2 primary buttons**: `"Try Live Demo Trip (Goa)"` (1-click opens `GOA2026` as Aarav Admin) and `"Create New Trip"`.
   - Inline `"Join with Code"` input (`GOA2026` → routes to `/join/[code]`).
   - `"Your Recent Trips"` list (read from `localStorage` trip index so returning users re-enter in 1 tap).
2. **Join Screen (`/join/[code]`)**
   - Shows trip name, origin → destination, dates, member count.
   - Single text input: `"Your Name"` + `"Join Trip"` button (zero passwords, 2 taps total).
   - If the browser already holds a valid token for this trip, offers `"Continue as <Name>"` immediately.
3. **Trip Workspace (`/t/[tripId]`)**
   - **Persistent Header:** Trip title, status pill (`OPEN` / `CLOSED`), manual Refresh button + `"Synced"` dot, `"Invite"` button (opens QR + Copy Link + Copy Code modal), and if `isDemo = true`, a slim **Evaluator Switcher Bar** (`Viewing as: [Aarav (Admin)] [Bhavna] [Chirag (Left)] [Diya (Joined Day 3)]`).
   - **Navigation:** Bottom fixed 4-tab bar on mobile (`<768px`) / top segmented tab bar on desktop (`>=768px`):
     1. **Expenses** (default active tab — includes compact live net-balance strip for the current user at the top + persistent `+ Add Expense` FAB)
     2. **Route** (vertical stop timeline + inline leg mode pills + `+ Insert stop` between every pair)
     3. **Balances** (full live ledger: every member's Paid, Consumed, Net Balance, and instant preview of current simplified transfers)
     4. **Summary / Report** (Section 4.5 charts + settlement plan + Admin `"Close Trip"` / `"Reopen Trip"` CTA)
   - **Members Drawer/Tab:** Accessible as a 5th tab (`Group`) in the bar so managing roles, editing join/exit timestamps, and marking members left is 1 tap away.

### 12.3 Quick Expense Entry Flow (4 Taps Default)
Clicking `+ Add Expense` opens a slide-up sheet (mobile) / centered modal (desktop):
1. **Amount** (auto-focused large numeric input with currency symbol prefix, decimal keyboard `inputMode="decimal"`) + **Title** input.
2. **Category** (6 compact icon chips — `Food` default, 1 tap to change).
3. **Date & Time** (defaults to `now()` in trip timezone; expandable 1-tap row to backdate date/time) + **Upfront/Fixed Booking** toggle.
4. **Paid By** (defaults to current logged-in member; dropdown of trip members).
5. **Split Among:**
   - Segmented toggle: `Equal` (default) | `Exact`.
   - Auto-selects all time-eligible members for the chosen `expenseAt` (recalculates live when user edits `expenseAt`!).
   - Shows live per-person computed share next to each checked name (`₹333.34`, `₹333.33`, `₹333.33`).
   - For `Exact`: shows inline numeric inputs + live sticky bar `"Remaining: ₹0.00"` (green when 0, rose otherwise; Save disabled until 0).
   - Collapsed disclosure: `"Outside trip dates at this time (N)"` showing late joiners / early leavers; Admin can toggle `"Override & Include"` per person.
6. Tap **"Save Expense"** → optimistic spinner → closes sheet → Expenses list & Balances update instantly.

### 12.4 Easy Route Editing Flow
- Vertical timeline: alternating **Stop Card** and **Leg Connector**.
- **Leg Connector:** Displays clickable mode pill (e.g., `🚆 Train ▾`) AND a subtle `+ Add Stop` button directly on the connector line.
  - Tapping the mode pill opens a 6-button grid (`Car/Cab`, `Bus`, `Train`, `Flight`, `Bike`, `Walking`) → 1 tap saves immediately.
  - Tapping `+ Add Stop` opens a compact modal pre-wired with `afterStopId` and `beforeStopId` → enter stop name (optional arrival/departure/notes/modes) → Save → inserts cleanly between the two stops.
- **Stop Card:** Shows badge (`Origin` / `Stop #N` / `Destination`), name, formatted arrival/departure/duration pill, notes preview, Up/Down reorder buttons (reliable on mobile touchscreens + keyboard accessible), Edit icon, Delete icon (disabled if only 2 stops remain).

### 12.5 Loading, Empty & Error States (Per Screen)
| Screen / Tab | Loading State | Empty State | Error State |
| :--- | :--- | :--- | :--- |
| **Landing** | Skeleton cards for recent trips | Clean prompt: `"No local trips yet — try the Goa Demo or create one"` | Inline invalid join-code message (`"No trip found for code XYZ"`) |
| **Expenses** | 4 shimmer expense rows + KPI skeleton | Illustration + `"No expenses logged yet"` + `"Add First Expense"` CTA | Top retry banner on network failure; inline red field validation on form |
| **Route** | 3 shimmer stop blocks | (Never empty; seeded with Origin → Destination) | `409` conflict toast auto-reloads latest route; inline time validation error |
| **Balances** | 4 member balance row skeletons | `"Balances appear once the first expense is added"` | Retry button with clear error message |
| **Summary** | Chart skeleton boxes | `"Log at least one expense to generate analytics & settlement"` | Graceful fallback table if chart container fails |
| **Group** | Member card skeletons | (Never empty; creator is first member) | Inline error for Last Admin (`"Promote another Admin before demoting"`) or invalid exit `< join` |

---

## 13. Pre-Filled Demo Seed (`GOA2026`) — Hand-Verified Reference

**Seed Script:** `scripts/seed.ts` (`npm run db:seed`).
- **Idempotency:** Wraps execution in a transaction: deletes existing trip where `id = 'trip_demo_goa2026'` (cascading all child rows) and re-inserts the deterministic records below. Safe to run repeatedly or trigger via `npm run db:seed` / protected admin reset endpoint `POST /api/demo/reset` (requires `DEMO_RESET_SECRET` header if configured, or available on local dev).

### 13.1 Trip & Members
- **Trip:** `id = "trip_demo_goa2026"`, `joinCode = "GOA2026"`, `name = "Goa Coastal Roadtrip"`, `origin = "Mumbai"`, `destination = "Palolem"`, `startDate = "2026-12-01"`, `endDate = "2026-12-04"`, `baseCurrency = "INR"`, `timezone = "Asia/Kolkata"`, `status = "OPEN"`, `isDemo = true`.
- **Members:**
  - `mem_01_aarav`: **Aarav** (`ADMIN`), `joinedAt = 2026-12-01T09:00:00+05:30`, `leftAt = null`
  - `mem_02_bhavna`: **Bhavna** (`MEMBER`), `joinedAt = 2026-12-01T09:00:00+05:30`, `leftAt = null`
  - `mem_03_chirag`: **Chirag** (`MEMBER`), `joinedAt = 2026-12-01T09:00:00+05:30`, `leftAt = 2026-12-03T18:00:00+05:30` *(Early leaver)*
  - `mem_04_diya`: **Diya** (`MEMBER`), `joinedAt = 2026-12-03T10:00:00+05:30`, `leftAt = null` *(Late joiner — Day 3)*

### 13.2 Route (4 Stops, 3 Distinct Modes)
1. `stop_01` (`rank: "a0"`): **Mumbai** (Dep `2026-12-01 06:30 IST`) — *Leg 1 (`train`)* →
2. `stop_02` (`rank: "a1"`): **Ratnagiri** (Arr `12:30`, Dep `14:30`, `120 min`) — *Leg 2 (`car`)* →
3. `stop_03` (`rank: "a2"`): **Panaji** (Arr `Dec 1 19:00`, Dep `Dec 3 11:00`, `2400 min`) — *Leg 3 (`bike`)* →
4. `stop_04` (`rank: "a3"`): **Palolem** (Arr `Dec 3 13:30`, Dep `Dec 4 17:00`, `1650 min`)

### 13.3 Seeded Expenses (Exercises Every Section 5 Row)
| # | Date (IST) | Title | Cat | Upfront | Paid By | Split Type & Shares (minor units / ₹) | Section 5 Scenario Tested |
| :-: | :--- | :--- | :--- | :-: | :--- | :--- | :--- |
| 1 | Dec 1 09:00 | Beachfront Villa Advance | `stay` | Yes | Aarav | `EQUAL` (4): Aarav `300000`, Bhavna `300000`, Chirag `300000`, Diya `300000` (Total `₹12,000.00`) | Upfront fixed cost (4.3.4) + payer in split |
| 2 | Dec 1 13:30 | Ratnagiri Coastal Lunch | `food` | No | Aarav | `EQUAL` (3 — Diya excluded): Aarav `33334`, Bhavna `33333`, Chirag `33333` (Total `₹1,000.00`) | Late joiner excluded (S5.1) + uneven rounding `rem=1` (S5.5) + payer in split (S5.4) |
| 3 | Dec 2 10:00 | Scooter Deposit (Bhavna) | `transport` | No | Aarav | `EXACT`: Bhavna `150000` (Total `₹1,500.00`) | Circular debt `A→B` leg 1 (S5.6) + payer not in split |
| 4 | Dec 2 14:00 | Scuba Slot (Chirag) | `activities` | No | Bhavna | `EXACT`: Chirag `150000` (Total `₹1,500.00`) | Circular debt `B→C` leg 2 (S5.6) |
| 5 | Dec 2 18:00 | Souvenirs (Aarav) | `shopping` | No | Chirag | `EXACT`: Aarav `150000` (Total `₹1,500.00`) | Circular debt `C→A` leg 3 (S5.6 — cancels ₹1,500 cycle to ₹0) |
| 6 | Dec 3 13:30 | Panaji Seafood Welcome Feast | `food` | No | Bhavna | `EXACT` (4): Aarav `65000`, Bhavna `55000`, Chirag `60000`, Diya `60000` (Total `₹2,400.00`) | Exact split (4.3.2) + Day-3 overlap (both Diya & Chirag eligible) |
| 7 | Dec 3 20:30 | South Goa Scooter Rental | `transport` | No | Diya | `EQUAL` (3 — Chirag excluded): Aarav `66667`, Bhavna `66667`, Diya `66666` (Total `₹2,000.00`) | Early leaver excluded (S5.2) + uneven rounding `rem=2` (S5.5) |
| 8 | Dec 4 10:00 | Palolem Kayaking | `activities` | No | Diya | `EQUAL` (2): Bhavna `60000`, Diya `60000` (Total `₹1,200.00`) | Partial split (S5.3) + early leaver excluded |

### 13.4 Exact Hand-Verified Expected Outputs for `GOA2026`
- **Total Trip Cost:** `2,310,000` minor units = **`₹23,100.00`**
- **Member Balances:**
  | Member | Paid | Consumed | Net Balance |
  | :--- | ---: | ---: | ---: |
  | **Aarav** (`mem_01_aarav`) | `₹14,500.00` (`1450000`) | `₹6,150.01` (`615001`) | **`+₹8,349.99`** (`+834999`) |
  | **Diya** (`mem_04_diya`) | `₹3,200.00` (`320000`) | `₹4,866.66` (`486666`) | **`-₹1,666.66`** (`-166666`) |
  | **Bhavna** (`mem_02_bhavna`) | `₹3,900.00` (`390000`) | `₹6,650.00` (`665000`) | **`-₹2,750.00`** (`-275000`) |
  | **Chirag** (`mem_03_chirag`) | `₹1,500.00` (`150000`) | `₹5,433.33` (`543333`) | **`-₹3,933.33`** (`-393333`) |
  | **Totals** | **`₹23,100.00`** | **`₹23,100.00`** | **`₹0.00`** |
- **Minimized Settlement Plan (3 transactions, circular ₹1,500 cycle completely eliminated):**
  1. **Bhavna → Aarav:** **`₹2,750.00`** (`275000`)
  2. **Chirag → Aarav:** **`₹3,933.33`** (`393333`)
  3. **Diya → Aarav:** **`₹1,666.66`** (`166666`)
  - Verification: `275000 + 393333 + 166666 = 834999` → all 4 balances become `0`.
- **Category Breakdown:**
  - `stay`: `₹12,000.00` (`51.95%`, 1), `transport`: `₹3,500.00` (`15.15%`, 2), `food`: `₹3,400.00` (`14.72%`, 2), `activities`: `₹2,700.00` (`11.69%`, 2), `shopping`: `₹1,500.00` (`6.49%`, 1), `other`: `₹0.00` (`0.00%`, 0).
- **Day-wise Spending Trend (IST):**
  - `2026-12-01`: `₹13,000.00` (`₹1,000.00` on-trip)
  - `2026-12-02`: `₹4,500.00` (`₹4,500.00` on-trip)
  - `2026-12-03`: `₹4,400.00` (`₹4,400.00` on-trip)
  - `2026-12-04`: `₹1,200.00` (`₹1,200.00` on-trip)

---

## 14. Optional External Integrations & Graceful Degradation

- **No external API key is required for 100% of core P0 functionality.**
- **Interactive Route Map (Optional P1 Bonus using Leaflet + OpenStreetMap tiles + Nominatim geocoding):**
  - Free, zero API key required. Stop coordinates (`lat`, `lng`) are optional; seed stops include pre-filled coordinates (`Mumbai`, `Ratnagiri`, `Panaji`, `Palolem`).
  - If Nominatim geocoding fails or rate-limits when a user adds a custom stop, stop creation STILL succeeds with `lat = null, lng = null` and the map simply plots stops that have coordinates while showing a non-blocking note (`"Map pin unavailable for <Stop>"`).
- **LLM Features:** **Explicitly omitted from P0** (zero risk of rate limits, key leakage, or slow latency). If an optional P2 itinerary tip generator is ever added behind `GEMINI_API_KEY`, it must be strictly read-only text suggestions on the Route tab, wrapped in a 5-second timeout + hidden when `GEMINI_API_KEY` is unset, and **must never compute, modify, or display any monetary calculation**.

---

## 15. Bonus Features (Ranked by Score-Impact / Hour)

Build ONLY after 100% of P0 requirements, automated tests, and the live deployment pass. Every built bonus feature must work live and be documented in `README.md`.

| Priority | Feature | Est. Time | Score Impact | Scope & Implementation |
| :---: | :--- | :---: | :---: | :--- |
| **P1-1** | **Interactive Route Map (Leaflet + OSM)** | 1.5 hrs | High (Visual wow) | Plots stops with numbered pins and color-coded polylines per leg travel mode; clicking a stop scrolls to it. Zero API keys needed. |
| **P1-2** | **1-Click Copy / WhatsApp Settlement & CSV Expense Export** | 1.0 hr | High (Real utility) | "Copy Settlement Summary" formats clean WhatsApp/text message + optional UPI deep-link (`upi://pay?pa=&am=...`) when currency is `INR`; "Export CSV" downloads full expense ledger with per-person shares. |
| **P1-3** | **Printable Trip Settlement Report (`window.print()` CSS)** | 0.5 hr | Medium-High | Clean `@media print` stylesheet turns the Closed Trip Settlement tab into a clean PDF-ready receipt report (no extra libraries). |
| **P1-4** | **Expense Search, Category Filter & Member Filter** | 0.75 hr | Medium | Instant client-side filter chips on the Expenses tab (e.g., filter by "Diya's expenses" or "Food" or "Overrides only"). |
| **P2 (Cut if <4h left)** | **QR Code Invite Modal** | 0.5 hr | Medium | Renders scannable QR code (`qrcode.react`) inside the Invite modal so evaluators can scan from a phone in 3 seconds. |

*Explicitly Cut (Do NOT build):* Real-time WebSockets, multi-currency FX conversion per expense (problem specifies single base currency), user accounts/passwords/OAuth (adds evaluator friction), receipt OCR (flaky, non-deterministic).

---

## 16. README.md Outline & 2-Minute Demo Video Script

### 16.1 Required `README.md` Sections (Per Section 8 & 10)
1. **Overview & Live Links:** App name, 2-sentence pitch, **Live Production URL**, Demo Trip Join Code (`GOA2026`), and 1-click Evaluator Mode instructions.
2. **Screenshots:** Desktop + Mobile screenshots (Route timeline, Quick Expense sheet with Late Joiner toggle, Live Balances, Closed Trip Settlement charts).
3. **Core Features Implemented:** Checklist mapped to Sections 4.1–4.7.
4. **Extra Features Implemented:** Only features verified live on the deployed URL (from §15).
5. **How the Deterministic Engine Works:**
   - Exact minor-unit integer arithmetic & deterministic remainder distribution (§5).
   - Membership-time window rules (`joinedAt <= expenseAt <= leftAt`), upfront bookings, and Admin overrides (§6).
   - Exact zero-sum subset DP debt simplification (`M <= 12`) with deterministic greedy fallback (`M > 12`) (§7.4).
   - Route concurrency (`fractional-indexing` + PostgreSQL row locks + optimistic versioning) (§8.4).
6. **Tech Stack & Architecture:** Stack table + folder map (`src/lib/finance/`, `src/db/`, `src/app/api/`, `tests/`).
7. **Local Setup & Testing:** Exact commands (`npm install`, `.env.local`, `npm run db:push`, `npm run db:seed`, `npm test`, `npm run dev`).
8. **Environment Variables:** Table matching `.env.example` (`DATABASE_URL`, optional `DEMO_RESET_SECRET`).
9. **Declared Open-Source Libraries & Boilerplate:** Explicit declaration table (Next.js, React, Tailwind CSS, shadcn/ui / Radix UI, Drizzle ORM, `@neondatabase/serverless`, Zod, Recharts, Lucide React, `fractional-indexing`, Vitest, Leaflet if P1-1 built).

### 16.2 Optional 2-Minute Demo Video Script
- **0:00–0:20 (Hook & Route):** Open live URL → click `"Try Live Demo Trip (Goa)"` → show 4-stop route (`Mumbai → Ratnagiri → Panaji → Palolem`) with `train`, `car`, `bike` legs → insert `"Vengurla"` mid-route and change its leg mode to `bus`.
- **0:20–0:55 (Late Joiner, Early Leaver & Rounding):** Switch to Expenses → show Day 1 lunch (`₹1,000 / 3 = ₹333.34 + ₹333.33 + ₹333.33`, Diya auto-excluded) and Day 3 night rental (`₹2,000 / 3`, Chirag auto-excluded) → tap `+ Add Expense` for Day 2 to show Diya disabled in *"Outside trip dates"*, then toggle Admin Override to demonstrate controlled inclusion.
- **0:55–1:25 (Multi-User & Roles):** Use Evaluator Switcher to view as **Bhavna (Member)** → show Admin-only controls (Close Trip, Override, Edit Join Time) are locked; open a second tab/phone to show synced updates.
- **1:25–2:00 (Close Trip & Final Settlement):** Switch back to **Aarav (Admin)** → click `"Close Trip"` → walk through Total Cost (`₹23,100.00`), Category Donut, Day-wise Bar chart, Paid vs. Consumed grouped chart, and the 3-transfer minimized settlement (noting how the `₹1,500` circular debt `A → B → C → A` canceled out completely).