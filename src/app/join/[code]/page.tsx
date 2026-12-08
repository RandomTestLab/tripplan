"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Calendar, Compass, MapPin, Users } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  ClientApiError,
  getJoinInfo,
  getStoredMemberToken,
  joinTrip,
  saveRecentTrip,
  type JoinTripInfoResponse,
} from "@/lib/client/api";

export default function JoinTripPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const router = useRouter();
  const normalizedCode = decodeURIComponent(code).trim().toUpperCase();

  const [info, setInfo] = useState<JoinTripInfoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [hasLocalToken, setHasLocalToken] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);

    getJoinInfo(normalizedCode, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setInfo(res);
        setHasLocalToken(Boolean(getStoredMemberToken(res.trip.id)));
      })
      .catch((err: unknown) => {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        if (err instanceof ClientApiError) {
          setLoadError(err.message);
        } else {
          setLoadError(`No trip found for code ${normalizedCode}.`);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [normalizedCode]);

  async function handleJoin(event: FormEvent) {
    event.preventDefault();
    if (!info) return;

    const trimmed = name.trim();
    if (!trimmed) {
      setSubmitError("Please enter your name.");
      return;
    }

    setSubmitError("");
    setSubmitting(true);
    try {
      const joined = await joinTrip(normalizedCode, trimmed);
      saveRecentTrip({
        tripId: joined.tripId,
        name: info.trip.name,
        joinCode: normalizedCode,
        origin: info.trip.origin,
        destination: info.trip.destination,
        startDate: info.trip.startDate,
        endDate: info.trip.endDate,
        memberName: joined.member.name,
        lastVisitedAt: new Date().toISOString(),
      });
      router.push(`/t/${joined.tripId}`);
    } catch (err) {
      if (err instanceof ClientApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError("Failed to join trip. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:py-16">
      <div className="mx-auto max-w-md">
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to WayLedger
        </Link>

        <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 text-indigo-600">
            <Compass className="h-5 w-5" />
            <span className="font-mono text-xs font-bold tracking-wider uppercase">
              Join Code: {normalizedCode}
            </span>
          </div>

          {loading ? (
            <div className="mt-5 flex flex-col gap-3">
              <Skeleton className="h-7 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : loadError || !info ? (
            <div className="mt-5">
              <h1 className="text-xl font-bold text-slate-900">
                Trip Not Found
              </h1>
              <p className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {loadError ?? `No trip found for code ${normalizedCode}.`}
              </p>
              <Link href="/" className="mt-4 block">
                <Button variant="secondary" fullWidth>
                  Return Home
                </Button>
              </Link>
            </div>
          ) : (
            <div className="mt-4">
              <div className="flex items-start justify-between gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {info.trip.name}
                </h1>
                <Badge
                  tone={info.trip.status === "OPEN" ? "emerald" : "neutral"}
                >
                  {info.trip.status}
                </Badge>
              </div>

              <div className="mt-3 flex flex-col gap-1.5 text-xs text-slate-600">
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {info.trip.origin} → {info.trip.destination}
                </p>
                <p className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {info.trip.startDate} to {info.trip.endDate} (
                  {info.trip.baseCurrency})
                </p>
                <p className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  {info.trip.memberCount}{" "}
                  {info.trip.memberCount === 1 ? "member" : "members"} already
                  in trip
                </p>
              </div>

              {info.existingMember || hasLocalToken ? (
                <div className="mt-5 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
                  <p className="text-xs font-medium text-indigo-800">
                    You already have a session for this trip.
                  </p>
                  <Button
                    variant="primary"
                    fullWidth
                    className="mt-2.5"
                    onClick={() => router.push(`/t/${info.trip.id}`)}
                  >
                    Continue as{" "}
                    {info.existingMember ? info.existingMember.name : "Member"}
                  </Button>
                </div>
              ) : null}

              {info.trip.status === "CLOSED" ? (
                <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-medium text-amber-800">
                  This trip is closed and no longer accepting new members.
                </p>
              ) : (
                <form
                  onSubmit={handleJoin}
                  className="mt-5 flex flex-col gap-3.5 border-t border-slate-100 pt-5"
                >
                  <Input
                    label="Your Name"
                    placeholder="Enter your display name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    required
                    autoFocus={!info.existingMember && !hasLocalToken}
                  />

                  {submitError ? (
                    <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                      {submitError}
                    </p>
                  ) : null}

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    disabled={submitting}
                  >
                    {submitting ? "Joining Trip..." : "Join Trip"}
                  </Button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
