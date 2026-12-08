# MILESTONES.md — Execution Schedule & Build Plan

## Time Budget Overview (IST)

- **Start:** Dec 7, 2026, ~11:30 IST
- **Sleep Window:** Dec 7, 22:00 IST – Dec 8, 08:00 IST (10.0 hours, untouched)
- **Hard Deadline:** Dec 8, 2026, 18:00 IST
- **Active Build Budget:** **16.0 hours** across 13 single-session milestones (Day 1: `9.5h`, Day 2: `6.5h`)
- **Dedicated Safety Buffer:** **3.0–4.0 hours** (Dec 8, 15:00–18:00 IST — or 14:00–18:00 IST if M12 bonus scope is trimmed)
- **Continuous Deployment Rule:** Starting at **M03**, every green milestone commit is pushed to `main`, automatically updating the live Vercel production URL.

| Phase | Milestones | Target Window (IST) | Total Effort |
| :--- | :--- | :--- | :---: |
| **Day 1 — Core Engine, Live DB & Full Backend** | M01 – M06 | Dec 7, 11:30 – 20:15 *(+30m break)* | 8.25h |
| **Day 1 — App Shell & Auth Flows** | M07 | Dec 7, 20:45 – 22:00 *(after dinner)* | 1.25h |
| **Day 2 — Interactive UI & Analytics** | M08 – M10 | Dec 8, 08:00 – 12:00 | 4.00h |
| **Day 2 — Demo Seed & P0 Freeze Gate** | M11 | Dec 8, 12:00 – 12:45 | 0.75h |
| **Day 2 — High-ROI Bonus + Final Polish & Submission** | M12 – M13 | Dec 8, 13:15 – 15:00 *(after lunch)* | 1.75h |
| **Buffer, Phone QA, Optional Video & Submit** | — | Dec 8, 15:00 – 18:00 | **3.00h** |

---

## Day 1 Milestones (Dec 7, 11:30 – 22:00 IST)

### M01 — Project Scaffold, Drizzle Schema & Tooling
- **Time Budget:** `1.0h` (11:30 – 12:30 IST)
- **Goal:** Initialize Next.js 15 + TypeScript (`strict: true`) + Tailwind CSS v4 + Vitest + Drizzle ORM schema matching `SPEC.md` §4, plus `.env.example`, `.gitignore`, and `DEPENDENCIES_LOG.md`.
- **Files Likely Touched:**
  - `package.json`, `tsconfig.json`, `next.config.ts`, `drizzle.config.ts`, `.gitignore`, `.env.example`, `DEPENDENCIES_LOG.md`
  - `src/db/schema.ts`, `src/db/index.ts`
  - `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
- **Acceptance Criteria:**
  - `package.json` scripts defined: `dev`, `build`, `typecheck`, `test`, `test:api`, `db:push`, `db:seed`.
  - `src/db/schema.ts` defines all 6 tables (`trips`, `trip_members`, `route_stops`, `route_legs`, `expenses`, `expense_splits`) with every `CHECK` constraint, `UNIQUE` index, and `ON DELETE` rule from `SPEC.md` §4.
  - `src/db/index.ts` configures `@neondatabase/serverless` `Pool` with `connectionTimeoutMillis: 8000` and a 1-retry cold-wake wrapper.
  - `.env.example` documents `DATABASE_URL` and optional `DEMO_RESET_SECRET`; `.env.local` is gitignored.
  - `src/lib/finance/types.ts`, `vitest.config.ts`, and `tests/` are in place and untouched.
- **Tests That Must Pass:**
  - `npm run typecheck` (exit 0)
  - `npm run build` (exit 0)

---

### M02 — Pure Deterministic Financial Engine (`src/lib/finance/engine.ts`)
- **Time Budget:** `1.5h` (12:30 – 14:00 IST)
- **Goal:** Implement every exported function in `SPEC.md` §11.3 with exact minor-unit integer arithmetic, deterministic remainder distribution, timezone-aware daily grouping, membership-time boundaries, and exact zero-sum subset DP (`M <= 12`) + greedy fallback (`M > 12`).
- **Files Likely Touched:**
  - `src/lib/finance/engine.ts`
  - `src/lib/finance/index.ts` (barrel re-export)
- **Acceptance Criteria:**
  - Zero imports from `next/*`, `react`, `drizzle-orm`, or any DB/network module.
  - No floating-point currency math (`parseMajorToMinor` uses pure string decimal parsing).
  - Exact match to all worked examples in `SPEC.md` §5, §6, §7, and §13.
  - `tests/finance.engine.test.ts` is NOT modified.
- **Tests That Must Pass:**
  - `npm run typecheck` (exit 0)
  - `npm test` — 100% of unit + 100-trial property tests in `tests/finance.engine.test.ts` pass (0 skipped, 0 failed).

---

### M03 — Early Public Deployment (Neon DB + Vercel + Keep-Alive)
- **Time Budget:** `1.0h` (14:00 – 15:00 IST)
- **Goal:** Provision free Neon Postgres DB, push Drizzle schema, implement `GET /api/health` (`SELECT 1`), connect GitHub repo to Vercel, verify a live public URL well ahead of the deadline, and add the 30-minute keep-alive GitHub Action.
- **Files Likely Touched:**
  - `src/app/api/health/route.ts`
  - `.github/workflows/keepalive.yml`
  - `src/app/page.tsx` (minimal landing status check)
- **Acceptance Criteria:**
  - `npm run db:push` creates all 6 tables and constraints cleanly on Neon Postgres.
  - `GET https://<live-url>/api/health` returns `200 { ok: true, db: "up", ts: "..." }` from an external browser/phone.
  - Vercel environment variable `DATABASE_URL` configured via Vercel dashboard (never committed).
  - `.github/workflows/keepalive.yml` hits `${{ vars.APP_URL }}/api/health` every 30 minutes (fails softly if `APP_URL` is unset).
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`
  - `curl -s https://<live-url>/api/health` returns `200` with `"db":"up"`.

---

### M04 — Auth Session Helpers, Trips, Join Flow & Members API
- **Time Budget:** `1.5h` (15:30 – 17:00 IST)
- **Goal:** Implement passwordless token authentication (`X-Member-Token` + `wl_sessions` `HttpOnly` cookie), Zod validation schemas, standard error envelope (`SPEC.md` §11.1), trip creation/editing/close/reopen, join-by-code, sync version check, and Admin member management (join/exit timestamps, retroactive equal-split recalculation, role changes with Last-Admin guard).
- **Files Likely Touched:**
  - `src/lib/auth.ts` (token generation, SHA-256 hashing, cookie + header resolution, role guards)
  - `src/lib/http.ts` (`jsonOk`, `jsonError`, `FinanceError` → HTTP status mapper)
  - `src/lib/validation/trip.ts`
  - `src/app/api/trips/route.ts`
  - `src/app/api/join/[code]/route.ts`
  - `src/app/api/trips/[id]/route.ts`
  - `src/app/api/trips/[id]/sync/route.ts`
  - `src/app/api/trips/[id]/close/route.ts`
  - `src/app/api/trips/[id]/reopen/route.ts`
  - `src/app/api/trips/[id]/members/[mid]/route.ts`
- **Acceptance Criteria:**
  - Creating a trip atomically creates the trip, the Admin member, 2 initial stops (`origin`, `destination`), and 1 connecting leg (`car`).
  - `PATCH /members/[mid]` validates `leftAt >= joinedAt`, protects Last Admin (`400 LAST_ADMIN_REQUIRED`), and executes retroactive equal-split adjustment per `SPEC.md` §3.3.
  - `POST /close` locks all mutations (`409 TRIP_CLOSED`); `POST /reopen` unlocks (Admin only).
  - All mutations increment `trips.data_version`.
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`
  - Smoke test via `curl` or Vitest against local dev server for `POST /api/trips` → `POST /api/join/[code]` → `GET /api/trips/[id]/sync`.

---

### M05 — Route Stops & Legs API with Strict Concurrency Control
- **Time Budget:** `1.75h` (17:00 – 18:45 IST)
- **Goal:** Implement collaborative multi-stop route CRUD, mid-route insertion, deletion with leg merging, reordering, and leg travel-mode updates using `fractional-indexing`, `ORDER BY order_rank COLLATE "C" ASC`, row-level locking (`SELECT ... FOR UPDATE`), and optimistic version checks (`SPEC.md` §8).
- **Files Likely Touched:**
  - `src/lib/validation/route.ts`
  - `src/lib/route/topology.ts` (stop-time derivation, overlap warning detection, leg split/merge helpers)
  - `src/app/api/trips/[id]/stops/route.ts`
  - `src/app/api/trips/[id]/stops/[stopId]/route.ts`
  - `src/app/api/trips/[id]/stops/reorder/route.ts`
  - `src/app/api/trips/[id]/legs/[legId]/route.ts`
- **Acceptance Criteria:**
  - Concurrent `POST /stops` between the same two stops both succeed inside `FOR UPDATE`, producing strictly increasing unique `order_rank` keys and an unbroken `N-1` leg chain inheriting the split leg's `travelMode`.
  - Deleting an intermediate stop merges incoming and outgoing legs preserving incoming `travelMode`; deleting when `count <= 2` returns `400 MIN_STOPS_REQUIRED`.
  - Stale `expectedVersion` on `PATCH /stops/[stopId]` or `PATCH /legs/[legId]` and stale `expectedRouteVersion` on `POST /stops/reorder` return `409 VERSION_CONFLICT` with the fresh record/route.
  - Left non-Admin members receive `403` on route mutations; closed trips return `409 TRIP_CLOSED`.
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`
  - Route concurrency describe block in `tests/api.permissions-and-concurrency.test.ts` passes cleanly.

---

### M06 — Expenses, Overrides, Upfront Costs & Summary API (+ Full API Suite Green)
- **Time Budget:** `1.5h` (18:45 – 20:15 IST)
- **Goal:** Wire `src/lib/finance/engine.ts` into expense CRUD and summary endpoints so all server-side money math, late-joiner/early-leaver overrides, upfront bookings, creator/Admin delete permissions, and settlement summaries are live and verified.
- **Files Likely Touched:**
  - `src/lib/validation/expense.ts`
  - `src/app/api/trips/[id]/expenses/route.ts`
  - `src/app/api/trips/[id]/expenses/[eid]/route.ts`
  - `src/app/api/trips/[id]/summary/route.ts`
- **Acceptance Criteria:**
  - `POST/PATCH /expenses` delegates split computation and eligibility checks exclusively to `resolveExpenseSplits()` from `src/lib/finance/engine.ts`.
  - `GET /summary` delegates exclusively to `computeTripSummary()` from `src/lib/finance/engine.ts`.
  - Editing/deleting an expense is allowed only for Admin or `createdByMemberId` while trip is `OPEN`.
  - Push to `main` and confirm Vercel production build succeeds.
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`
  - **100% of `tests/api.permissions-and-concurrency.test.ts` passes** against local server (`TEST_BASE_URL=http://127.0.0.1:3000 npx vitest run tests/api.permissions-and-concurrency.test.ts`).

---

### M07 — Design System, Landing Page, Create/Join Flow & Workspace Shell
- **Time Budget:** `1.25h` (20:45 – 22:00 IST)
- **Goal:** Build the mobile-first design tokens (`Inter` + `JetBrains Mono` with `tabular-nums`), Landing page (`/`), Join page (`/join/[code]`), Trip Workspace shell (`/t/[tripId]`) with 5-tab mobile bottom nav / desktop top tabs, Invite modal, Recent Trips local index, and 5-second `dataVersion` sync polling.
- **Files Likely Touched:**
  - `src/app/globals.css`, `src/app/layout.tsx`
  - `src/components/ui/*` (minimal accessible Button, Input, Modal/Sheet, Badge, Toast, Skeleton)
  - `src/lib/client/api.ts` (typed fetch wrapper attaching `X-Member-Token` + local recent-trips index)
  - `src/lib/client/useTripSync.ts` (5s visibility-aware polling + focus refresh + manual refresh)
  - `src/app/page.tsx`
  - `src/app/join/[code]/page.tsx`
  - `src/app/t/[tripId]/page.tsx`
  - `src/components/trip/TripHeader.tsx`, `src/components/trip/InviteModal.tsx`, `src/components/trip/BottomNav.tsx`
- **Acceptance Criteria:**
  - Can create a trip on `/` and join it from an incognito tab via `/join/[code]` in 2 taps.
  - Workspace shell switches smoothly between `Expenses`, `Route`, `Balances`, `Summary`, and `Group` tabs at both `375px` mobile and `1280px` desktop widths with zero horizontal overflow.
  - Sync indicator updates automatically within 5s when another tab mutates the trip.
  - Push to `main` before sleep (22:00 IST).
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`

---

## Day 2 Milestones (Dec 8, 08:00 – 15:00 IST)

### M08 — Route Planning UI (Multi-Stop Timeline, Inline Modes & Concurrency UX)
- **Time Budget:** `1.25h` (08:00 – 09:15 IST)
- **Goal:** Implement the complete collaborative Route tab (`SPEC.md` §12.4): vertical stop timeline with `Origin` / `Stop #N` / `Destination` badges, clickable 6-mode leg pill, 2-tap `+ Add Stop` between any two stops, Up/Down reorder, stop detail drawer (arrival, departure, auto-calculated duration, notes, overlap warning badge), and `409` conflict reload toast.
- **Files Likely Touched:**
  - `src/components/route/RouteTab.tsx`
  - `src/components/route/StopCard.tsx`
  - `src/components/route/LegConnector.tsx`
  - `src/components/route/StopEditorModal.tsx`
- **Acceptance Criteria:**
  - Changing any leg's travel mode (`car`, `bus`, `train`, `flight`, `bike`, `walking`) takes 1 tap + mode pick and persists across reload.
  - Inserting a stop mid-route via the leg's `+ Add Stop` button updates both stops and legs cleanly for all members.
  - Deleting a stop is disabled when only 2 stops remain; all controls lock cleanly when trip is `CLOSED`.
  - Submitting a stale stop edit displays a clear toast (`"Updated by another member — showing latest version"`) and refreshes state.
  - Push to `main`.
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`

---

### M09 — Quick Expense Sheet & Group Management UI
- **Time Budget:** `1.5h` (09:15 – 10:45 IST)
- **Goal:** Build the 4-tap `+ Add Expense` sheet (`SPEC.md` §12.3) with live Equal/Exact split previews, automatic time-eligibility filtering as `expenseAt` changes, Upfront Booking switch, Admin Override disclosure section, Expense list with edit/delete, and the `Group` tab for Admin role management and join/exit timestamp editing.
- **Files Likely Touched:**
  - `src/components/expenses/ExpensesTab.tsx`
  - `src/components/expenses/ExpenseSheet.tsx`
  - `src/components/expenses/ExpenseCard.tsx`
  - `src/components/group/GroupTab.tsx`
  - `src/components/group/MemberEditModal.tsx`
- **Acceptance Criteria:**
  - Default equal expense takes `<= 4` taps (FAB → Amount + Title → Save) and uses `parseMajorToMinor` / `calculateEqualSplit` from `src/lib/finance/engine.ts` for exact live preview.
  - Exact split displays live `"Remaining: ₹X.XX"` bar and blocks submission until `diff === 0`.
  - Editing `expenseAt` dynamically moves late joiners / early leavers into the collapsed *"Outside trip dates at this time"* section; Members see them disabled, Admins see an `"Override & Include"` toggle.
  - `Group` tab lets Admin edit any member's `joinedAt` / `leftAt`, mark Left/Reactivate, promote/demote (displaying clear error if Last Admin), and copy a member's reconnect link.
  - Push to `main`.
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`

---

### M10 — Live Balances, End-of-Trip Analytics Charts & Settlement Report UI
- **Time Budget:** `1.25h` (10:45 – 12:00 IST)
- **Goal:** Build the `Balances` tab (running net balances + top balance strip on Expenses tab) and the `Summary / Report` tab (`SPEC.md` §7.3 & §12.2) with Recharts visualizations (Category Donut, Day-wise Bar chart with upfront toggle, Paid vs. Consumed Grouped Bar chart), minimized Settlement Plan transfer cards, and Admin Close/Reopen Trip controls.
- **Files Likely Touched:**
  - `src/components/balances/BalancesTab.tsx`
  - `src/components/summary/SummaryTab.tsx`
  - `src/components/summary/CategoryChart.tsx`
  - `src/components/summary/DailyTrendChart.tsx`
  - `src/components/summary/PaidVsConsumedChart.tsx`
  - `src/components/summary/SettlementCards.tsx`
- **Acceptance Criteria:**
  - Every Section 4.5 deliverable renders accurately with zero Recharts console/SSR hydration warnings (`ResponsiveContainer` with explicit pixel height wrapper).
  - Open trips show a *"Live Preview (Trip Open)"* banner; closing as Admin switches to *"Final Trip Settlement Report"* and locks all edits across tabs.
  - Empty states render gracefully when a trip has 0 expenses.
  - Push to `main`.
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`

---

### M11 — Idempotent `GOA2026` Demo Seed & Evaluator Switcher (**P0 FREEZE GATE**)
- **Time Budget:** `0.75h` (12:00 – 12:45 IST)
- **Goal:** Implement `scripts/seed.ts` matching `SPEC.md` §13 to the exact minor unit, wire `GET /api/demo` + `POST /api/trips/[id]/demo-impersonate` + optional `POST /api/demo/reset`, add the 1-click `"Try Live Demo Trip (Goa)"` CTA on `/` and the demo-only Evaluator Switcher bar, and seed the live Neon production DB.
- **Files Likely Touched:**
  - `scripts/seed.ts`
  - `src/app/api/demo/route.ts`
  - `src/app/api/demo/reset/route.ts`
  - `src/app/api/trips/[id]/demo-impersonate/route.ts`
  - `src/components/trip/DemoSwitcherBar.tsx`
- **Acceptance Criteria:**
  - Running `npm run db:seed` twice in a row succeeds idempotently with zero duplicate rows.
  - On the live Vercel URL, clicking `"Try Live Demo Trip (Goa)"` loads `GOA2026` with exact expected balances (`Aarav +₹8,349.99`, `Diya -₹1,666.66`, `Bhavna -₹2,750.00`, `Chirag -₹3,933.33`) and 3 settlement transfers summing to `₹8,349.99`.
  - `POST /demo-impersonate` returns `403 NOT_DEMO_TRIP` on any non-demo trip.
  - **P0 FREEZE GATE:** All Section 4 & Section 5 requirements are now 100% live and working on production.
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`
  - `TEST_BASE_URL=http://127.0.0.1:3000 npx vitest run tests/api.permissions-and-concurrency.test.ts`
  - Part A of `tests/MANUAL_EVALUATOR_CHECKLIST.md` verified on the live Vercel URL.

---

### M12 — High-ROI P1 Bonus Features (Strict Time-Box: 1.0h Max)
- **Time Budget:** `1.0h` (13:15 – 14:15 IST) — *If behind schedule or any P0 bug remains, skip P1-1 (Map) and ship only P1-2 + P1-3 + P1-4.*
- **Goal:** Add polished, genuinely useful extra features that require zero paid API keys and work reliably on mobile & desktop:
  1. **P1-2 (Priority 1):** 1-click `"Copy Settlement Summary"` (WhatsApp-ready text + UPI payment links for INR) + `"Export Expenses CSV"` download.
  2. **P1-3 (Priority 2):** `@media print` stylesheet + `"Print / Save PDF Report"` button on the Summary tab.
  3. **P1-4 (Priority 3):** Expense search bar + Category / Member / Override filter chips on the Expenses tab.
  4. **P1-1 (Only if >= 30m remains inside this 1h box):** Interactive Leaflet + OpenStreetMap route map plotting stop coordinates (`Mumbai`, `Ratnagiri`, `Panaji`, `Palolem`) with graceful fallback when coordinates are absent.
- **Files Likely Touched:**
  - `src/lib/export.ts` (CSV + WhatsApp settlement formatter)
  - `src/components/expenses/ExpenseFilters.tsx`
  - `src/components/summary/SettlementCards.tsx`
  - `src/app/globals.css` (`@media print` rules)
  - *(Optional)* `src/components/route/RouteMap.tsx`
- **Acceptance Criteria:**
  - Every implemented extra feature works cleanly on the live deployed URL with zero console errors.
  - Any unbuilt bonus item is NOT mentioned in `README.md`.
  - Push to `main`.
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`

---

### M13 — README.md, Screenshots, Security Audit & Full Live Verification
- **Time Budget:** `0.75h` (14:15 – 15:00 IST)
- **Goal:** Capture clean desktop + mobile screenshots from the live deployment, write the complete `README.md` matching every Section 8 & Section 10 rule (including declared libraries from `DEPENDENCIES_LOG.md`), verify zero secrets in repo/git history, re-seed pristine `GOA2026` demo data, and execute the full manual checklist.
- **Files Likely Touched:**
  - `README.md`
  - `docs/screenshots/*` (4–5 crisp PNGs: Route, Expense Sheet with Late Joiner, Live Balances, Closed Trip Charts & Settlement, Mobile view)
  - `.env.example` (final sync check)
- **Acceptance Criteria:**
  - `README.md` includes every required section from `SPEC.md` §16.1 + working live URL + demo join code `GOA2026`.
  - All extra features listed in `README.md` are verified live on the deployed site.
  - `npm run db:seed` re-run against production DB right after manual testing so evaluators land on a clean, open `GOA2026` demo trip.
  - All automated tests green (`typecheck`, unit + property tests, API integration tests, production build).
- **Tests That Must Pass:**
  - `npm run typecheck`, `npm test`, `npm run build`
  - Full `tests/MANUAL_EVALUATOR_CHECKLIST.md` (Part A + Part B `M01`–`M11`) verified on the live Vercel URL.

---

## Final Pre-Submission Checklist (Complete Between 15:00 – 17:30 IST; Submit Before 18:00 IST)

- [x] **Live Public URL Works Everywhere:** Tested on a **physical smartphone (mobile data/Wi-Fi)** AND a **fresh incognito desktop browser**; `GET /api/health` returns `200 { ok: true, db: "up" }`.
- [x] **Demo Trip Seeded & Pristine:** `GOA2026` loads in 1 click from `/`, shows exact balances (`Aarav +₹8,349.99`, `Diya -₹1,666.66`, `Bhavna -₹2,750.00`, `Chirag -₹3,933.33`), 3 simplified settlement transfers, 4 stops with 3 travel modes, and status `OPEN` ready for evaluators to explore and close.
- [x] **Every Section 5 Edge Case Verified Live:** Late joiner excluded by default + Admin override works; early leaver excluded after exit; partial split affects only selected members; payer's own share excluded; uneven rounding sums exactly; circular debt cancels; concurrent stop edits trigger `409` reload or preserve both stops; mid-route stop insert & travel mode change sync across two devices.
- [x] **Zero Secrets in Repo or Git History:** Verified `.env.local` is untracked, `.env.example` is committed and accurate, and `git log -p | grep -E "(postgresql://|postgres://|neondb_owner|AIza|sk-)"` returns **nothing**.
- [x] **README.md Complete:** Contains Live URL, overview, core features, exact extra features (every one verified live), tech stack, local setup commands, `.env.example` table, explanation of late-joiner/rounding/debt-simplification logic, embedded screenshots, and **Declared Open-Source Libraries & Boilerplate** table.
- [x] **GitHub Repo Public & Clean:** Repository is public, default branch `main` has clean milestone commits, and the repo link matches the live Vercel deployment.
- [x] **Keep-Alive Active:** GitHub repo variable `APP_URL` set to the Vercel URL and `.github/workflows/keepalive.yml` triggered once manually to confirm green status through Dec 22, 2026.
- [x] *(Optional — only if buffer time remains)* **2-Minute Demo Video Recorded & Linked** following `SPEC.md` §16.2.