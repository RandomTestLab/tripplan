import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { NextResponse } from "next/server";
import { withDbRetry } from "@/db";
import {
  tripMembers,
  trips,
  type TripMemberRow,
  type TripRow,
} from "@/db/schema";
import { ApiError } from "@/lib/http";

export const SESSION_COOKIE_NAME = "wl_sessions";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface PublicMember {
  id: string;
  tripId: string;
  name: string;
  role: "ADMIN" | "MEMBER";
  joinedAt: Date;
  leftAt: Date | null;
  avatarColor: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export function sanitizeMember(member: TripMemberRow): PublicMember {
  return {
    id: member.id,
    tripId: member.tripId,
    name: member.name,
    role: member.role as "ADMIN" | "MEMBER",
    joinedAt: member.joinedAt,
    leftAt: member.leftAt,
    avatarColor: member.avatarColor,
    version: member.version,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  };
}

export function generateMemberToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashMemberToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Parses the wl_sessions JSON map from the Cookie header safely.
 */
export function readSessionCookieMap(req: Request): Record<string, string> {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) return {};

  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const eqIndex = pair.indexOf("=");
    if (eqIndex === -1) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key !== SESSION_COOKIE_NAME) continue;

    const rawValue = pair.slice(eqIndex + 1).trim();
    try {
      const decoded = decodeURIComponent(rawValue);
      const parsed: unknown = JSON.parse(decoded);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const result: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === "string" && v.length > 0) {
            result[k] = v;
          }
        }
        return result;
      }
    } catch {
      return {};
    }
  }
  return {};
}

/**
 * Extracts raw member token from X-Member-Token header first, falling back to wl_sessions cookie.
 */
export function extractMemberToken(req: Request, tripId: string): string | null {
  const headerToken = req.headers.get("x-member-token")?.trim();
  if (headerToken) {
    return headerToken;
  }
  const cookieMap = readSessionCookieMap(req);
  return cookieMap[tripId] ?? null;
}

/**
 * Merges the trip's member token into the HttpOnly wl_sessions cookie on the response.
 */
export function attachSessionCookie<T>(
  res: NextResponse<T>,
  req: Request,
  tripId: string,
  rawToken: string
): NextResponse<T> {
  const existing = readSessionCookieMap(req);
  const updated = { ...existing, [tripId]: rawToken };

  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: JSON.stringify(updated),
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });

  return res;
}

export interface TripAuthContext {
  trip: TripRow;
  currentMember: TripMemberRow;
}

/**
 * Resolves and authenticates the caller's trip_members record for a trip-scoped endpoint.
 * Returns 401 when unauthenticated/invalid, 403 for cross-trip tokens, and 404 for unknown trips.
 */
export async function resolveTripAuth(
  req: Request,
  tripId: string
): Promise<TripAuthContext> {
  const rawToken = extractMemberToken(req, tripId);
  if (!rawToken) {
    throw new ApiError(401, "UNAUTHORIZED", "Authentication token is required.");
  }

  const tokenHash = hashMemberToken(rawToken);

  return withDbRetry(async (db) => {
    const [row] = await db
      .select({
        trip: trips,
        member: tripMembers,
      })
      .from(trips)
      .leftJoin(
        tripMembers,
        and(
          eq(tripMembers.tripId, trips.id),
          eq(tripMembers.tokenHash, tokenHash)
        )
      )
      .where(eq(trips.id, tripId))
      .limit(1);

    if (!row) {
      throw new ApiError(404, "TRIP_NOT_FOUND", "Trip not found.");
    }

    if (!row.member) {
      const [otherTripMember] = await db
        .select({ id: tripMembers.id })
        .from(tripMembers)
        .where(eq(tripMembers.tokenHash, tokenHash))
        .limit(1);

      if (otherTripMember) {
        throw new ApiError(
          403,
          "FORBIDDEN",
          "Token does not belong to this trip."
        );
      }
      throw new ApiError(401, "UNAUTHORIZED", "Invalid member token.");
    }

    return { trip: row.trip, currentMember: row.member };
  });
}

export function requireAdmin(member: TripMemberRow): void {
  if (member.role !== "ADMIN") {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Trip Admin role is required for this action."
    );
  }
}

export function requireActiveOrAdmin(member: TripMemberRow): void {
  if (member.role !== "ADMIN" && member.leftAt !== null) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      "Left members cannot modify trip expenses or route stops."
    );
  }
}

export function requireTripOpen(trip: TripRow): void {
  if (trip.status === "CLOSED") {
    throw new ApiError(
      409,
      "TRIP_CLOSED",
      "Trip is closed. Reopen the trip to make changes."
    );
  }
}
