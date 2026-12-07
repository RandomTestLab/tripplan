import { withDbRetry } from "@/db";
import {
  DEMO_JOIN_CODE,
  DEMO_TRIP_ID,
  seedDemoGoaTrip,
} from "@/lib/demo-seed";
import { ApiError, handleRouteError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * POST /api/demo/reset — Idempotently restores the GOA2026 demo trip.
 */
export async function POST(req: Request) {
  try {
    const configuredSecret = process.env.DEMO_RESET_SECRET?.trim();
    if (configuredSecret) {
      const provided = req.headers.get("x-demo-reset-secret")?.trim();
      if (provided !== configuredSecret) {
        throw new ApiError(
          401,
          "UNAUTHORIZED",
          "Valid x-demo-reset-secret header is required."
        );
      }
    } else if (process.env.NODE_ENV === "production") {
      throw new ApiError(
        403,
        "FORBIDDEN",
        "DEMO_RESET_SECRET must be configured in production."
      );
    }

    await withDbRetry((db) => seedDemoGoaTrip(db));

    return jsonOk(
      {
        ok: true,
        tripId: DEMO_TRIP_ID,
        joinCode: DEMO_JOIN_CODE,
      },
      200
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
