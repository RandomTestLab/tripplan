import { HealthStatusPill } from "@/components/HealthStatusPill";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-[1120px] flex-col items-center justify-center px-4 py-12 text-center">
      <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
        WayLedger • Collaborative Trip &amp; Expense Ledger
      </span>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
        Collaborative Multi-Stop Trip &amp; Expense Ledger
      </h1>
      <p className="mt-3 max-w-xl text-sm text-slate-600 sm:text-base">
        Deterministic minor-unit expense splitting, membership-window controls,
        and live route planning.
      </p>
      <div className="mt-6">
        <HealthStatusPill />
      </div>
    </main>
  );
}
