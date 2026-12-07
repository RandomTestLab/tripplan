# WayLedger — Collaborative Multi-Stop Trip & Expense Ledger

**WayLedger** is a mobile-first collaborative trip planner and deterministic group expense ledger built with Next.js 15, React 19, Drizzle ORM, and Neon Serverless PostgreSQL. Groups can build shared multi-stop routes with per-leg travel modes, track expenses with automatic late-joiner/early-leaver membership windows, and settle debts with exact minor-unit arithmetic and zero-sum subset optimization.

---

## Live Demo & Deployment

- **Live Production URL:** [https://tripplan-brown.vercel.app/](https://tripplan-brown.vercel.app/)
- **Demo Join Code:** `GOA2026` (**Goa Coastal Roadtrip**)
- **1-Click Evaluator Mode:** Click **"Try Live Demo Trip (Goa)"** on [https://tripplan-brown.vercel.app/](https://tripplan-brown.vercel.app/) to enter `GOA2026` immediately as **Aarav (Trip Admin)**, then use the top **Evaluator Mode** bar to switch instantaneously between **Aarav (Admin)**, **Bhavna (Member)**, **Chirag (Early Leaver)**, and **Diya (Joined Day 3)**.

---

## Live Walkthrough Views

Explore these screens directly on [https://tripplan-brown.vercel.app/](https://tripplan-brown.vercel.app/) (tested at `375px` mobile and `1280px` desktop widths):
- **Route Tab:** Vertical stop timeline (`Mumbai → Ratnagiri → Panaji → Palolem`) with clickable 6-mode leg pills (`train`, `car`, `bike`) and 2-tap `+ Add Stop` mid-route insertion.
- **Expenses Tab & Quick Sheet:** Top net-balance strip, search/filter chips, `+ Add Expense` 4-tap sheet, and collapsed `"Outside trip dates at this time"` late-joiner/early-leaver disclosure with Admin override toggle.
- **Balances Tab:** Live Paid / Consumed / Net breakdown and minimized transfer cards with `UPI` deep links.
- **Summary / Report Tab:** Total Cost & Per-Member Average KPIs, Recharts Category Donut, Day-wise Bar chart (with upfront toggle), Paid vs. Consumed Grouped Bar chart, CSV export, and printable PDF report.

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

- **1-Click WhatsApp Settlement Summary & INR UPI Links:** Copies a formatted WhatsApp-ready settlement message (with `upi://pay` deep links when currency is `INR`) and renders direct `UPI` buttons on settlement transfer cards.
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
3. **Zero-Sum Subset DP Debt Simplification (`M <= 12`) + Greedy Fallback (`M > 12`):**
   - `simplifyDebts` partitions active non-zero net balances into the maximum number of disjoint zero-sum subsets using a `2^M` bitmask DP (`M <= 12`), reducing transactions to the provable global minimum `M - k` and canceling circular debts (e.g., `A → B → C → A` cancels to `0` transfers).
   - Groups with `M > 12` fall back deterministically to largest-debtor / largest-creditor greedy matching (`<= M - 1` transfers).
4. **Route Concurrency Control:**
   - Route topology mutations lock the parent `trips` row via `SELECT ... FOR UPDATE`, re-read current neighbor ranks inside the transaction, allocate lexicographic keys with `fractional-indexing`, and enforce `expectedVersion` / `expectedRouteVersion` optimistic concurrency (`409 VERSION_CONFLICT`).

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
| Testing | Vitest (unit + 100-trial property suite) |

```text
src/
├── app/
│   ├── api/                 # Route Handlers (health, demo, trips, join, stops, legs, expenses, summary, sync)
│   ├── join/[code]/         # Passwordless join screen
│   ├── t/[tripId]/          # 5-tab mobile-first Trip Workspace
│   └── page.tsx             # Landing page (Demo CTA, Create Trip, Join Code, Recent Trips)
├── components/
│   ├── balances/            # Live member balance breakdown
│   ├── expenses/            # ExpenseCard, ExpenseSheet, ExpenseFilters, ExpensesTab
│   ├── group/               # GroupTab, MemberEditModal
│   ├── route/               # RouteTab, StopCard, LegConnector, StopEditorModal
│   ├── summary/             # SummaryTab, Recharts charts, SettlementCards
│   ├── trip/                # TripHeader, BottomNav, InviteModal, DemoSwitcherBar
│   └── ui/                  # Accessible >=44px UI primitives
├── db/
│   ├── index.ts             # Neon Pool (8s timeout + 1-retry cold-wake wrapper)
│   └── schema.ts            # 6 PostgreSQL tables with CHECKs, FKs, and indexes
└── lib/
    ├── finance/             # Pure deterministic financial engine (types.ts + engine.ts)
    ├── route/               # Route time derivation, overlap detection, topology helpers
    ├── validation/          # Shared Zod request schemas
    ├── auth.ts              # SHA-256 token hashing, HttpOnly wl_sessions cookie, RBAC guards
    ├── demo-seed.ts         # Idempotent GOA2026 seed transaction
    └── export.ts            # WhatsApp/UPI settlement formatter & CSV exporter
scripts/
└── seed.ts                  # CLI entrypoint for npm run db:seed
tests/
├── finance.engine.test.ts   # 26 unit + 100-trial property tests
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

# 6. Start local dev server
npm run dev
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
