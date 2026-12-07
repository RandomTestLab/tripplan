# AGENTS.md — Mandatory Operating Instructions for Coding Agent

You are implementing **WayLedger** for a solo hackathon project. Follow these rules strictly on every session. Do not deviate, cut corners, or invent undocumented behavior.

---

## 1. Mandatory Startup Protocol (Read Before Touching Code)

1. Read `SPEC.md` in full before writing or editing any file. `SPEC.md` is the **single source of truth** for schema, API contracts, error codes, money arithmetic, membership-time windows, concurrency rules, permissions, seed data, and UX flows.
2. Read `MILESTONES.md` to confirm the **single active milestone** assigned by the user.
3. Read `src/lib/finance/types.ts` and `tests/` to understand the exact frozen contracts before implementing anything that touches money, splits, balances, settlements, permissions, or route concurrency.

---

## 2. Hard Invariants (NEVER Violate)

1. **Work ONE milestone at a time.**
   - Do not start the next milestone until the current milestone's acceptance criteria, typecheck, build, and tests are 100% green and committed.
   - Do not add bonus features (SPEC §15) until every P0 milestone is complete, tested, and deployed live.
2. **NEVER alter financial-engine behavior or existing tests unless explicitly instructed by the user.**
   - `tests/finance.engine.test.ts`, `tests/api.permissions-and-concurrency.test.ts`, and `src/lib/finance/types.ts` are **protected contracts**.
   - If a test fails, fix the **application implementation**, never weaken assertions, skip tests (`it.skip`), or modify expected numbers to make a run pass.
   - All money math must live strictly inside the pure module `src/lib/finance/engine.ts` using integer minor units (`bigint` in Postgres, safe integers in TypeScript). Never use floating-point currency multiplication (`* 100`) or duplicate calculation logic inside React components or API route handlers.
3. **NEVER use LLM output for any money calculation.**
   - Expense splits, rounding remainders, balances, analytics, and debt simplification must be 100% deterministic TypeScript in `src/lib/finance/engine.ts`.
   - Even if an optional itinerary suggestion feature is added later, it may never touch expenses, balances, or settlements.
4. **Stop and ask instead of guessing.**
   - If you hit an ambiguity not resolved by `SPEC.md` (or a conflict between two sections), **STOP immediately**, cite the exact section(s) of `SPEC.md`, list the 2 concrete options, and wait for user approval before writing code.
5. **Never hardcode or commit secrets.**
   - No API keys, database URLs, Neon credentials, or tokens in source files, tests, logs, or git history.
   - Read all configuration via `process.env.*`.
   - Whenever you introduce or rename an environment variable, update `.env.example` in the same commit with a safe placeholder and one-line comment.
   - Ensure `.env`, `.env.local`, and `.env*.local` are listed in `.gitignore` before the very first commit.
6. **Server-side enforcement is mandatory.**
   - Never rely solely on hiding buttons in the UI for Admin-only actions, `CLOSED` trip locks, Last-Admin protection, or late-joiner overrides. Enforce every rule from `SPEC.md` §10 inside the API route handler and return the exact HTTP status and error code defined in `SPEC.md` §11.
   - Use PostgreSQL transactions with `SELECT ... FOR UPDATE` on `trips` for all route-topology writes (`POST /stops`, `DELETE /stops/[stopId]`, `POST /stops/reorder`) and optimistic `expectedVersion` checks on all `PATCH` endpoints (`SPEC.md` §8.4).

---

## 3. Mandatory Verification After Every Change

After every meaningful code change (and before reporting a milestone complete), run the full verification sequence and report the **exact, honest command outputs** — including any failures, skipped suites, or warnings:

```bash
npm run typecheck      # tsc --noEmit
npm test               # vitest run tests/finance.engine.test.ts (unit + property suite)
npm run build          # next build (catches SSR/App Router/Tailwind build errors)
```

Once API routes exist (Milestone 4 onward), also run the API integration suite against a live local server:

```bash
TEST_BASE_URL=[http://127.0.0.1:3000](http://127.0.0.1:3000) npx vitest run tests/api.permissions-and-concurrency.test.ts
```

**Reporting Rule:**
- Never claim "all tests pass" unless you actually executed the command in the current turn after your final edit and saw exit code `0`.
- If a test fails or could not be run (e.g., missing `DATABASE_URL` or server not running), state that explicitly with the verbatim error output. Never fabricate pass counts.

---

## 4. Third-Party Library & Boilerplate Tracking (Hackathon Rule Compliance)

Competition rules require declaring all open-source libraries and boilerplate used.

- Maintain a table in `DEPENDENCIES_LOG.md` (which will be copied into `README.md` in the final milestone).
- **Every time you install a package (`npm install ...`), add a shadcn/ui component, or scaffold boilerplate (`create-next-app`), append a row to `DEPENDENCIES_LOG.md` in the same commit:**

| Package / Boilerplate | Version | Purpose |
| :--- | :--- | :--- |
| `next` | `15.x` | App Router framework & API route handlers |

- Stick strictly to the stack in `SPEC.md` §2 (`Next.js 15`, `React 19`, `TypeScript`, `Tailwind CSS v4`, `Radix UI / shadcn`, `Lucide React`, `Recharts`, `Zod`, `fractional-indexing`, `Drizzle ORM`, `@neondatabase/serverless`, `Vitest`). Do not install alternative ORMs, state libraries, or UI kits without asking the user first.

---

## 5. Git Hygiene & Milestone Commit Protocol

Commit **after every green milestone** (and never commit broken builds or secrets):

1. Run a secret sanity check before staging:
   ```bash
   git status
   git diff --cached | grep -E "(postgres://|postgresql://|AIza|sk-|SECRET=[^$])" || true
   ```
   (Confirm `.env.local` is untracked/ignored and no credentials appear in the diff.)
2. Use clean, scoped commit messages:
   - `chore(m01): scaffold Next.js 15, Tailwind v4, Drizzle schema, and env example`
   - `feat(m02): implement deterministic financial engine passing full unit & property suite`
   - `feat(m03): deploy skeleton app + Neon Postgres + /api/health`
3. Never force-push (`git push --force`) or rewrite history on `main`.

---

## 6. Coding Guardrails for Speed & Reliability

- **No silent catches:** Never swallow errors with empty `catch {}` blocks. Return structured JSON errors matching `SPEC.md` §11.1 (`{ error: { code, message, details? } }`).
- **Exact Drizzle ordering:** Always query `route_stops` using `ORDER BY order_rank COLLATE "C" ASC` (never locale-dependent sort) so lexicographic `fractional-indexing` keys sort identically in Postgres and JavaScript.
- **Mobile-first UI:** Build every page and modal for `375px` width first, then expand cleanly for desktop (`>=768px`). Maintain `>=44px` tap targets and `tabular-nums` on every monetary amount.
- **Keep components focused:** Put pure logic in `src/lib/`, DB queries/transactions in `src/db/`, Zod schemas in `src/lib/validation/`, and UI in `src/components/`. Avoid 800-line monolithic page files.
- **Idempotent demo seed:** Keep `scripts/seed.ts` strictly aligned with `SPEC.md` §13 (`trip_demo_goa2026`, join code `GOA2026`) so re-running `npm run db:seed` resets the demo trip cleanly without duplicating rows.

---

## 7. End-of-Milestone Handoff Format

When you finish a milestone, end your response with this exact checklist:

1. **Milestone:** `MXX — <Name>`
2. **Files Created / Modified:** concise bullet list
3. **Verification Results:** verbatim pass/fail summary for `typecheck`, `unit tests`, `api tests` (if applicable), and `next build`
4. **Dependencies Added:** rows added to `DEPENDENCIES_LOG.md` (or `None`)
5. **Commit Hash:** `<short-sha>`
6. **Ready for Next Milestone:** `MXX+1` (wait for user confirmation before starting)