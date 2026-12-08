"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Compass,
  MapPin,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import { HealthStatusPill } from "@/components/HealthStatusPill";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { ToastStack, type ToastMessage } from "@/components/ui/Toast";
import {
  ClientApiError,
  createTrip,
  getRecentTrips,
  setStoredMemberToken,
} from "@/lib/client/api";
import type { RecentTripEntry } from "@/lib/client/types";
import { CURRENCY_META, type CurrencyCode } from "@/lib/finance/types";

function todayPlusDays(offsetDays: number): string {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const CURRENCY_OPTIONS = Object.keys(CURRENCY_META) as CurrencyCode[];

export default function HomePage() {
  const router = useRouter();

  const [recentTrips, setRecentTrips] = useState<RecentTripEntry[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [joinCodeError, setJoinCodeError] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [createError, setCreateError] = useState("");

  const [tripName, setTripName] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState(() => todayPlusDays(0));
  const [endDate, setEndDate] = useState(() => todayPlusDays(3));
  const [baseCurrency, setBaseCurrency] = useState<CurrencyCode>("INR");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [creatorName, setCreatorName] = useState("");

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  function pushToast(tone: ToastMessage["tone"], text: string) {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }

  useEffect(() => {
    setRecentTrips(getRecentTrips());
    setLoadingRecent(false);
  }, []);

  async function handleTryDemo() {
    setDemoLoading(true);
    try {
      const demoRes = await fetch("/api/demo", { cache: "no-store" });
      if (!demoRes.ok) {
        pushToast(
          "info",
          "Live Goa demo trip (GOA2026) is not seeded yet. Create a new trip to explore now!"
        );
        return;
      }
      const demo = (await demoRes.json()) as { tripId: string };
      const impRes = await fetch(
        `/api/trips/${encodeURIComponent(demo.tripId)}/demo-impersonate`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ memberId: "mem_01_aarav" }),
        }
      );
      if (!impRes.ok) {
        pushToast("error", "Unable to start demo session right now.");
        return;
      }
      const imp = (await impRes.json()) as { memberToken: string };
      setStoredMemberToken(demo.tripId, imp.memberToken);
      router.push(`/t/${demo.tripId}`);
    } catch {
      pushToast("error", "Network error while loading demo trip.");
    } finally {
      setDemoLoading(false);
    }
  }

  function handleJoinSubmit(event: FormEvent) {
    event.preventDefault();
    const cleaned = joinCodeInput.trim().toUpperCase();
    if (!cleaned) {
      setJoinCodeError("Enter a join code (e.g. GOA2026).");
      return;
    }
    setJoinCodeError("");
    router.push(`/join/${encodeURIComponent(cleaned)}`);
  }

  async function handleCreateTrip(event: FormEvent) {
    event.preventDefault();
    setCreateError("");

    if (endDate < startDate) {
      setCreateError("End date must be on or after start date.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createTrip({
        name: tripName.trim(),
        origin: origin.trim(),
        destination: destination.trim(),
        startDate,
        endDate,
        baseCurrency,
        timezone: timezone.trim() || "Asia/Kolkata",
        creatorName: creatorName.trim(),
      });
      setCreateOpen(false);
      router.push(`/t/${created.trip.id}`);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setCreateError(err.message);
      } else {
        setCreateError("Failed to create trip. Please check your connection.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-2 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Compass className="h-5 w-5" />
            </div>
            <span className="truncate text-lg font-bold tracking-tight text-slate-900">
              WayLedger
            </span>
          </div>
          <HealthStatusPill />
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] px-4 py-6 sm:py-12">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-10">
          <div className="inline-flex max-w-full items-start gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs leading-snug font-semibold break-words whitespace-normal text-indigo-700">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>Collaborative Multi-Stop Trip &amp; Expense Ledger</span>
          </div>

          <h1 className="mt-4 max-w-2xl text-3xl leading-tight font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Plan multi-stop routes together. Settle every rupee to the exact
            paisa.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Build shared multi-stop itineraries with per-leg travel modes, split
            expenses with automatic late-joiner and early-leaver windows, and
            simplify group debts deterministically with zero spreadsheets.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button
              variant="primary"
              size="lg"
              disabled={demoLoading}
              onClick={() => void handleTryDemo()}
            >
              <Compass className="h-4 w-4" />
              {demoLoading ? "Opening Goa Demo..." : "Try Live Demo Trip (Goa)"}
            </Button>

            <Button
              variant="secondary"
              size="lg"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="h-4 w-4 text-indigo-600" />
              Create New Trip
            </Button>
          </div>

          <form
            onSubmit={handleJoinSubmit}
            className="mt-6 flex flex-col gap-2 border-t border-slate-100 pt-6 sm:max-w-md sm:flex-row sm:items-start"
          >
            <div className="flex-1">
              <Input
                aria-label="Join with Code"
                placeholder="Enter join code (e.g. GOA2026)"
                value={joinCodeInput}
                onChange={(e) => {
                  setJoinCodeInput(e.target.value.toUpperCase());
                  if (joinCodeError) setJoinCodeError("");
                }}
                error={joinCodeError}
                className="font-mono uppercase"
              />
            </div>
            <Button type="submit" variant="secondary" className="sm:shrink-0">
              Join with Code
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </section>

        <section className="mt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              Your Recent Trips
            </h2>
            <span className="text-xs text-slate-500">
              Saved locally in this browser
            </span>
          </div>

          {loadingRecent ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-28 w-full rounded-2xl" />
              <Skeleton className="h-28 w-full rounded-2xl" />
            </div>
          ) : recentTrips.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
              <p className="text-sm font-medium text-slate-600">
                No local trips yet — try the Goa Demo or create one
              </p>
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {recentTrips.map((item) => (
                <Link
                  key={item.tripId}
                  href={`/t/${item.tripId}`}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-colors hover:border-indigo-300 hover:bg-indigo-50/20"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-sm font-bold text-slate-900 group-hover:text-indigo-700">
                        {item.name}
                      </h3>
                      <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                        {item.joinCode}
                      </span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      {item.origin} → {item.destination}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {item.startDate}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-slate-700">
                      <Users className="h-3 w-3" />
                      {item.memberName}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Trip"
        subtitle="Starts with Origin → Destination route stops and makes you Trip Admin."
      >
        <form onSubmit={handleCreateTrip} className="flex flex-col gap-3.5">
          <Input
            label="Trip Name"
            placeholder="e.g. Coorg Weekend"
            value={tripName}
            onChange={(e) => setTripName(e.target.value)}
            required
            maxLength={120}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Origin"
              placeholder="e.g. Bengaluru"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              required
              maxLength={120}
            />
            <Input
              label="Destination"
              placeholder="e.g. Madikeri"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              required
              maxLength={120}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Start Date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
            <Input
              label="End Date"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="base-currency"
                className="text-xs font-semibold tracking-wide text-slate-700"
              >
                Base Currency
              </label>
              <select
                id="base-currency"
                value={baseCurrency}
                onChange={(e) =>
                  setBaseCurrency(e.target.value as CurrencyCode)
                }
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
              >
                {CURRENCY_OPTIONS.map((code) => (
                  <option key={code} value={code}>
                    {code} ({CURRENCY_META[code].symbol.trim()})
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="Asia/Kolkata"
              required
            />
          </div>

          <Input
            label="Your Name"
            placeholder="e.g. Alice"
            value={creatorName}
            onChange={(e) => setCreatorName(e.target.value)}
            required
            maxLength={60}
          />

          {createError ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {createError}
            </p>
          ) : null}

          <div className="mt-1 flex items-center justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => setCreateOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Creating Trip..." : "Create Trip"}
            </Button>
          </div>
        </form>
      </Modal>

      <ToastStack
        toasts={toasts}
        onDismiss={(id) =>
          setToasts((prev) => prev.filter((item) => item.id !== id))
        }
      />
    </div>
  );
}
