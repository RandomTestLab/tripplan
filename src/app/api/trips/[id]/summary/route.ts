import { withDbRetry } from "@/db";
import { resolveTripAuth } from "@/lib/auth";
import { handleRouteError, jsonOk } from "@/lib/http";
import { computeSummaryForTrip } from "@/lib/trip-summary";

export const dynamic = "force-dynamic";

/**
 * GET /api/trips/[id]/summary — Computes deterministic trip balances, analytics, and simplified settlements.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { trip } = await resolveTripAuth(req, id);

    const summary = await withDbRetry((db) => computeSummaryForTrip(db, trip));

    return jsonOk(summary, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
