# WayLedger — Collaborative Multi-Stop Trip & Expense Ledger

**WayLedger** is a mobile-first collaborative trip planner and deterministic group expense ledger built with Next.js 15, React 19, Drizzle ORM, and Neon Serverless PostgreSQL. Groups can build shared multi-stop routes with per-leg travel modes, track expenses with automatic late-joiner/early-leaver membership windows, and settle debts with exact minor-unit arithmetic and zero-sum subset optimization.

---

## Live Demo & Deployment

- **Live Production URL:** [https://tripplan-brown.vercel.app/](https://tripplan-brown.vercel.app/)
- **Demo Video:** [Watch 2-Minute Walkthrough on YouTube](https://youtu.be/um3pk-bVRwI)
- **Demo Join Code:** `GOA2026` (**Goa Coastal Roadtrip**)
- **1-Click Evaluator Mode:** Click **"Try Live Demo Trip (Goa)"** on [https://tripplan-brown.vercel.app/](https://tripplan-brown.vercel.app/) to enter `GOA2026` immediately as **Aarav (Trip Admin)**, then use the top **Evaluator Mode** bar to switch instantaneously between **Aarav (Admin)**, **Bhavna (Member)**, **Chirag (Early Leaver)**, and **Diya (Joined Day 3)**.

---

## Demo Video

[![WayLedger 2-Minute Demo](https://img.youtube.com/vi/um3pk-bVRwI/hqdefault.jpg)](https://youtu.be/um3pk-bVRwI)

[Watch the 2-minute walkthrough on YouTube →](https://youtu.be/um3pk-bVRwI)

---

## Screenshots

Captured directly from the live deployment (`https://tripplan-brown.vercel.app`) on the seeded **`GOA2026`** demo trip:

### 1. Collaborative Route Timeline (Desktop)
![Route Timeline showing Mumbai to Ratnagiri to Panaji to Palolem with transport pills](docs/screenshots/01-route-desktop.png)
*4-stop Goa Coastal Roadtrip (`Mumbai → Ratnagiri → Panaji → Palolem`) with clickable transport mode pills (`Train`, `Car / Cab`, `Bike / Two-Wheeler`) and mid-route `+ Add Stop` insertion.*

### 2. Late-Joiner Exclusion & Admin Override (Desktop)
![Add Expense modal showing Dec 2 date and Diya excluded outside trip dates with Admin override toggle](docs/screenshots/02-expense-late-joiner.png)
*Expense sheet set to `2026-12-02 12:00` automatically places Diya (`Joined 3 Dec, 10:00`) under `"Outside trip dates at this time (1)"` with a single-tap Admin `"Override & Include"` control.*

### 3. Live Member Balances & Minimized Settlement Plan (Desktop)
![Balances tab showing Aarav, Diya, Bhavna, and Chirag net balances and 3-transfer settlement plan](docs/screenshots/03-balances-desktop.png)
*Real-time integer-paise balance ledger (`Aarav +₹8,349.99`, `Diya -₹1,666.66`, `Bhavna -₹2,750.00`, `Chirag -₹3,933.33`) paired with a 3-transfer debt minimization plan and one-tap settlement copy.*

### 4. Final Trip Settlement Report & Analytics (Closed Trip)
![Final Trip Settlement Report showing total cost, minimized transfers, Recharts donut, day-wise bar, and paid vs consumed charts](docs/screenshots/04-settlement-report.png)
*Closed trip snapshot displaying `₹23,100.00` total spend, 3 minimized transfers, Category Donut breakdown, Day-wise spending trend, and Paid vs. Consumed comparison chart + table.*

### 5. Mobile-First Layout (360×785)
![Mobile view of GOA2026 trip workspace with bottom navigation and zero horizontal overflow](docs/screenshots/05-mobile-view.png)
*`360×785` mobile layout with single-row evaluator switcher, stacked balance summary, scrollable filter pills, `>=44px` tap targets, and persistent bottom navigation.*

---

## Core Features Implemented (Baseline Requirements)

### Group & Role Management
- **Create & Join Without Passwords:** Create a trip with origin, destination, dates, base currency (15 ISO-4217 currencies across 0, 2, and 3 decimals), and IANA timezone; invite others via a 7-character join code (`/join/[code]`) or shareable link (`HttpOnly` session cookie + `X-Member-Token`).
- **Membership-Time Windows:** Automatically records `joinedAt` when joining; Trip Admins can edit any member's `joinedAt` / `leftAt`, mark members left, or reactivate them with optional retroactive recalculation of non-override equal splits.
- **Role Enforcement:** Server-enforced `ADMIN` and `MEMBER` permissions (`403 FORBIDDEN` for non-Admins, `400 LAST_ADMIN_REQUIRED` protecting the sole remaining Admin, and `409 TRIP_CLOSED` locking all mutations when closed).
- **Multi-User Sync:** Visibility-aware 5-second `dataVersion` polling (`GET /api/trips/[id]/sync`), window focus refresh, and manual refresh indicator.

### Collaborative Multi-Stop Route Planning
- **Unbounded Multi-Stop Timeline:** Origin → any number of intermediate stops → Destination, ordered lexicographically via `fractional-indexing` (`ORDER BY order_rank COLLATE "C" ASC`).
- **Mid-Route Insert, Reorder, Edit & Delete:** 2-tap `+ Add Stop` directly on any leg connector, Up/Down stop reordering, automatic stay duration derivation, overlapping-time amber warnings (`OVERLAPPING_STOP_TIMES`), and automatic leg splitting/merging preserving travel modes (`>= 2` stops invariant).
- **6 Travel Modes Per Leg:** `car`, `bus`, `train`, `flight`, `bike`, and `walking` editable in 1 tap + mode pick.
- **Strict Concurrency Protection:** PostgreSQL `SELECT ... FOR UPDATE` row locks prevent lost updates during simultaneous mid-route insertions, and optimistic `version` / `routeVersion` checks return `409 VERSION_CONFLICT` with the fresh record so stale edits never silently overwrite teammates.

### Deterministic Expense Splitting, Balances & Analytics
- **4-Tap Quick Expense Sheet:** Fast equal or exact splits across any subset of members, `Upfront / Fixed Booking` flag (includes all members regardless of join/exit dates), and support for payer-in-split or payer-excluded scenarios.
- **Late-Joiner & Early-Leaver Controls:** Dynamically filters eligible members (`joinedAt <= expenseAt <= leftAt`) as date/time changes; Members cannot include out-of-window travelers (`403 FORBIDDEN_OVERRIDE`), while Admins get an explicit `"Override & Include"` toggle flagged with an amber `Override` badge.
- **Live Running Balances & End-of-Trip Report:** Real-time Paid / Consumed / Net balances, Total Cost & Per-Member Average KPIs, Recharts Category Donut, Day-wise Spending Bar Chart (with upfront toggle), Paid vs. Consumed Grouped Bar Chart, Minimized Settlement Plan, and Admin Close / Reopen Trip controls.

---

## Extra Features Implemented

- **One-Tap Settlement Copy & Optional UPI ID Sharing:** Copies formatted WhatsApp-ready settlement summaries as well as individual transfer strings (`From pays To ₹X.XX for Trip`) and optional copyable recipient UPI ID references right from each settlement card.
- **RFC-4180 Expense CSV Export:** Downloads a UTF-8 BOM CSV spreadsheet of all trip expenses, categories, upfront/override flags, and per-person share breakdowns.
- **Printable PDF Settlement Report:** `@media print` stylesheet hides navigation chrome and formats the Summary tab into a clean, page-break-safe PDF report via **"Print / Save PDF Report"**.
- **Instant Expense Search & Filter Chips:** Client-side search by title/payer/notes plus Category, Member, `Overrides only`, and `Upfront only` filter chips on the Expenses tab.

---

## How the Deterministic Engine Works

All monetary math lives exclusively inside the pure, side-effect-free TypeScript module [`src/lib/finance/engine.ts`](src/lib/finance/engine.ts):

1. **Exact Minor-Unit Integer Arithmetic & Remainder Distribution:**
   - User currency strings are parsed purely via string decimal splitting (`parseMajorToMinor`) into integer minor units (`bigint` in Postgres, safe integers in TypeScript) with zero binary floating-point multiplication (`* 100`).
   - Equal splits (`calculateEqualSplit`) sort participants deterministically by `memberId ASC`, compute `baseShare = Math.floor(amountMinor / N)`, and distribute the exact `remainder = amountMinor - baseShare * N` by adding `+1` minor unit to the first `remainder` participants. Every expense split sum always equals `amountMinor` to the exact minor unit.
2. **Membership-Time Windows & Overrides:**
   - `isMemberTimeEligible` enforces exact inclusive millisecond boundaries (`joinedAt <= expenseAt` and `leftAt === null || expenseAt <= leftAt`).
   - `resolveExpenseSplits` authorizes `isUpfront` bookings without overrides, rejects unauthorized out-of-window splits from `MEMBER` actors with `403 FORBIDDEN_OVERRIDE`, and flags `ADMIN`-authorized exceptions with `isOverride = true`.
3. **Zero-Sum Subset DP Debt Simplification (`R <= 14`) + Heap Greedy Fallback (`R > 14`):**
   - `simplifyDebts` first pre-eliminates exact opposite-balance pairs (`+x / -x`) in deterministic `memberId` order, then partitions remaining non-zero balances into the maximum number of disjoint zero-sum subsets using typed-array bitmask DP (`Float64Array`, `Uint8Array`, `Int32Array`, `EXACT_DP_MAX_ACTIVE = 14`) to hit the provable minimum transfer count and cancel circular debts (e.g., `A → B → C → A` cancels to `0` transfers).
   - Larger remaining sets (`R > 14`) fall back deterministically to an $O(N \log N)$ `MaxBalanceHeap` largest-debtor / largest-creditor matcher (`<= R - 1` transfers).
4. **Route Concurrency Control:**
   - Route topology mutations lock the parent `trips` row via `SELECT ... FOR UPDATE` (`withLockedTripMutation`), re-read current neighbor ranks inside the transaction, allocate lexicographic keys with `fractional-indexing`, and enforce `expectedVersion` / `expectedRouteVersion` optimistic concurrency (`409 VERSION_CONFLICT`).

---

## Performance & Resource Efficiency

- **Finance Engine Complexity & Formatter Caching (`src/lib/finance/engine.ts`, `src/lib/client/datetime.ts`):** Single-pass $O(E \cdot P_{\text{avg}} + M \log M)$ ledger and analytics aggregation using `Map` lookups, bounded module-scoped `Intl` formatter caches (FIFO cap of `64` server timezone formatters and `32` client formatters), opposite-pair pre-pruning, typed-array subset DP (`<= 14`), and an $O(N \log N)$ binary max-heap fallback.
- **Database Indexing, Parallelism & Batched Writes (`src/db/schema.ts`, `src/app/api/**`):** Explicit composite/unique PostgreSQL indexes on every hot filter and join key (`idx_stops_trip_rank`, `idx_expenses_trip_date`, `idx_splits_expense_member`, etc.), `Promise.all` parallelization across independent reads (`trips/[id]`, `expenses/[eid]`, `join/[code]`, `computeSummaryForTrip`), single batched `.values([...])` split writes, and single-statement batched `CASE` updates on stop reorders.
- **Dynamic Chart Loading & Minimal Client Bundle (`src/components/summary/SummaryTab.tsx`):** Recharts visualization modules (`CategoryChart`, `DailyTrendChart`, `PaidVsConsumedChart`) load on demand via `next/dynamic(..., { ssr: false })` with skeleton placeholders, keeping the initial `/t/[tripId]` route bundle compact (`141 kB` First Load JS, `29 kB` route JS).
- **Visibility-Aware Sync & Abort Hygiene (`src/lib/client/useTripSync.ts`):** Polling pauses when the tab is hidden, aborts stale fetches on unmount or trip navigation with `AbortController`, and skips redundant React state commits whenever `trip.version`, `trip.dataVersion`, `trip.routeVersion`, and `currentMember.id` are unchanged.
- **Memoized Rendering & Hook Decomposition:** List items (`ExpenseCard` wrapped in `React.memo`), `O(1)` `Map` lookups (`legByFromStopId` in `RouteTab`), and shared unmount-safe hooks (`useToastQueue`, `useCopyFeedback`, `useExpenseForm`) prevent unnecessary card re-renders and timer leaks.

---

## Requirement-to-Code Traceability

| Requirement / Edge Case | Verified Implementation (`src/`) | Verification / Tests (`tests/`) |
| :--- | :--- | :--- |
| **Integer Minor-Unit Finance Engine & Remainder Splits** | `src/lib/finance/engine.ts`, `src/lib/finance/types.ts`, `src/db/schema.ts` | `tests/finance.engine.test.ts` (Suites 1, 2, 4, 6, 7) |
| **Late-Joiner / Early-Leaver Windows & Admin Override (`403`)** | `src/lib/finance/engine.ts` (`isMemberTimeEligible`, `resolveExpenseSplits`), `src/app/api/trips/[id]/expenses/route.ts`, `src/app/api/trips/[id]/expenses/[eid]/route.ts`, `src/components/expenses/ExpenseSheet.tsx`, `src/components/expenses/ExpenseSplitSection.tsx`, `src/hooks/useExpenseForm.ts` | `tests/finance.engine.test.ts` (Suite 3), `tests/api.permissions-and-concurrency.test.ts` |
| **Concurrent Stop Insert (`FOR UPDATE`) & Leg Ordering Invariants** | `src/lib/api/helpers.ts` (`withLockedTripMutation`), `src/app/api/trips/[id]/stops/route.ts`, `src/app/api/trips/[id]/stops/[stopId]/route.ts`, `src/app/api/trips/[id]/stops/reorder/route.ts`, `src/lib/route/topology.ts`, `src/lib/trip-helpers.ts` | `tests/api.permissions-and-concurrency.test.ts` (Concurrency & Leg Integrity suite) |
| **Optimistic Concurrency Locking (`409 VERSION_CONFLICT`)** | `src/lib/api/helpers.ts` (`assertExpectedVersion`), `src/app/api/trips/[id]/stops/[stopId]/route.ts`, `src/app/api/trips/[id]/legs/[legId]/route.ts`, `src/app/api/trips/[id]/expenses/[eid]/route.ts`, `src/app/api/trips/[id]/close/route.ts`, `src/app/api/trips/[id]/reopen/route.ts` | `tests/api.permissions-and-concurrency.test.ts` (`409 VERSION_CONFLICT` & `routeVersion` conflict) |
| **Circular-Debt Cancellation & Subset-DP Minimization** | `src/lib/finance/engine.ts` (`simplifyDebts`), `src/lib/trip-summary.ts`, `src/components/summary/SettlementCards.tsx`, `src/components/summary/SettlementTransferRow.tsx` | `tests/finance.engine.test.ts` (Suites 4, 5, 6, 7) |
| **Role-Based Access (`ADMIN`/`MEMBER`), Last-Admin & `CLOSED` Lock** | `src/lib/auth.ts`, `src/lib/api/helpers.ts`, `src/app/api/trips/[id]/members/[mid]/route.ts`, `src/app/api/trips/[id]/close/route.ts`, `src/app/api/trips/[id]/reopen/route.ts`, `src/app/api/trips/[id]/expenses/[eid]/route.ts` | `tests/api.permissions-and-concurrency.test.ts` (API Permissions suite) |
| **Settlement Copy, Optional UPI ID Reference, CSV & PDF Print** | `src/lib/export.ts`, `src/lib/client/upi.ts`, `src/app/globals.css`, `src/components/expenses/ExpensesTab.tsx`, `src/components/expenses/BalanceSummaryCard.tsx`, `src/components/summary/SummaryTab.tsx`, `src/components/summary/SettlementCards.tsx` | `tests/MANUAL_EVALUATOR_CHECKLIST.md` |

---

## Tech Stack & Architecture

| Layer | Technology |
| :--- | :--- |
| Framework | Next.js 15 (App Router), React 19, TypeScript 5 (`strict: true`) |
| Styling & Icons | Tailwind CSS v4, Lucide React |
| Charts | Recharts (`PieChart`, `BarChart`, `ResponsiveContainer`) |
| Validation | Zod |
| Database & ORM | Neon Serverless PostgreSQL + Drizzle ORM (`drizzle-orm`, `drizzle-kit`) |
| Route Ordering | `fractional-indexing` |
| Testing | Vitest (unit + 100-trial property + live API integration suites) |

```text
src/
├── app/
│   ├── api/                 # Route Handlers (health, demo, trips, join, stops, legs, expenses, summary, sync)
│   ├── join/[code]/         # Passwordless join screen
│   ├── t/[tripId]/          # 5-tab mobile-first Trip Workspace
│   └── page.tsx             # Landing page (Demo CTA, Create Trip, Join Code, Recent Trips)
├── components/
│   ├── balances/            # BalancesTab (live member breakdown & optional UPI ID reference)
│   ├── expenses/            # ExpensesTab, BalanceSummaryCard, ExpenseCard, ExpenseFilters, ExpenseSheet, ExpenseSplitSection
│   ├── group/               # GroupTab, MemberEditModal
│   ├── route/               # RouteTab, StopCard, LegConnector, StopEditorModal
│   ├── summary/             # SummaryTab (dynamic Recharts), ChartTooltip, SettlementCards, SettlementTransferRow
│   ├── trip/                # TripHeader, BottomNav, InviteModal, DemoSwitcherBar
│   ├── ui/                  # Accessible >=44px UI primitives
│   └── HealthStatusPill.tsx # Live /api/health status badge with AbortController cleanup
├── db/
│   ├── index.ts             # Neon Pool (8s timeout + 1-retry cold-wake wrapper)
│   └── schema.ts            # 6 PostgreSQL tables with CHECKs, FKs, and indexes
├── hooks/
│   ├── useCopyFeedback.ts   # Clipboard copy feedback hook with unmount timer cleanup
│   ├── useExpenseForm.ts    # Expense form state, time-window filtering & split preview calculations
│   ├── useToastQueue.ts     # Auto-dismissing toast queue with unmount cleanup
│   └── useTripWorkspace.ts  # Token bootstrap, active tab & background sync coordinator
└── lib/
    ├── api/                 # Shared row-locked transaction & optimistic-lock helpers (helpers.ts)
    ├── client/              # Typed API client, cached timezone formatters, UPI VPA storage, visibility-aware polling
    ├── finance/             # Pure deterministic financial engine (types.ts + engine.ts)
    ├── route/               # Route time derivation, overlap detection, topology helpers
    ├── validation/          # Shared Zod request schemas
    ├── auth.ts              # SHA-256 token hashing, HttpOnly wl_sessions cookie, RBAC guards
    ├── constants.ts         # Centralized intervals, categories, split types, currency & validation constants
    ├── demo-seed.ts         # Idempotent GOA2026 seed transaction
    ├── export.ts            # Settlement copy formatter & CSV exporter
    ├── http.ts              # Structured API error & no-store JSON response helpers
    ├── trip-helpers.ts      # Route stop/leg SQL queries with COLLATE "C" ordering
    └── trip-summary.ts      # Parallelized server-side trip analytics & settlement aggregator
scripts/
└── seed.ts                  # CLI entrypoint for npm run db:seed
tests/
├── api.permissions-and-concurrency.test.ts  # Live API RBAC, 409 conflict & route concurrency tests
├── finance.engine.test.ts                   # 26 unit + 100-trial property tests
└── MANUAL_EVALUATOR_CHECKLIST.md
```

---

## Local Setup & Testing

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (set DATABASE_URL to your Neon/Postgres URI)
cp .env.example .env.local

# 3. Push Drizzle schema to PostgreSQL
npm run db:push

# 4. Seed the GOA2026 demo trip (safe to run repeatedly)
npm run db:seed

# 5. Run typecheck, deterministic financial engine tests, and production build
npm run typecheck
npm test
npm run build

# 6. Start local dev/prod server and (optionally) run live API integration tests
npm run dev
# TEST_BASE_URL=http://127.0.0.1:3000 npm run test:api
```

---

## Environment Variables

| Variable | Required | Description |
| :--- | :---: | :--- |
| `DATABASE_URL` | Yes | Neon Serverless PostgreSQL connection string (`?sslmode=require`) |
| `DEMO_RESET_SECRET` | Optional | Secret checked via `x-demo-reset-secret` header on `POST /api/demo/reset` (required in production if endpoint is used) |

---

## Declared Open-Source Libraries & Boilerplate

| Package / Boilerplate | Version | Purpose |
| :--- | :--- | :--- |
| `next` | `^15.5.29` | App Router framework & API route handlers |
| `react` | `^19.3.1` | UI component runtime |
| `react-dom` | `^19.3.1` | React DOM renderer |
| `drizzle-orm` | `^0.45.4` | Type-safe PostgreSQL ORM & query builder |
| `@neondatabase/serverless` | `^1.2.2` | Neon Serverless PostgreSQL WebSocket Pool driver |
| `zod` | `^3.25.76` | Runtime request/response schema validation |
| `fractional-indexing` | `^3.4.0` | Lexicographic ordering keys for route stops |
| `lucide-react` | `^1.88.0` | Crisp SVG icon library |
| `recharts` | `^3.11.3` | Responsive SVG charts for trip analytics |
| `nanoid` | `^6.0.2` | Compact URL-safe ID generator |
| `tailwindcss` | `^4.3.5` | Utility-first CSS v4 framework |
| `@tailwindcss/postcss` | `^4.3.5` | PostCSS plugin for Tailwind CSS v4 |
| `typescript` | `^5.9.3` | Static type checking (`strict: true`) |
| `drizzle-kit` | `^0.31.11` | Drizzle schema push & DDL tooling |
| `pg` | `^8.23.1` | PostgreSQL driver used by `drizzle-kit` schema push |
| `vitest` | `^5.1.2` | Unit, property, and API integration test runner |
| `tsx` | `^4.23.15` | TypeScript script runner for database seeding |
| `dotenv` | `^18.0.10` | Environment variable loading for CLI tooling |
| `@types/node` | `^26.6.11` | TypeScript definitions for Node.js |
| `@types/react` | `^19.3.3` | TypeScript definitions for React |
| `@types/react-dom` | `^19.3.0` | TypeScript definitions for React DOM |
