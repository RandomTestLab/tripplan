import { resolveTripAuth } from "@/lib/auth";
import { handleRouteError, jsonOk } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/trips/[id]/sync?sinceVersion=N — Lightweight version check for multi-user polling.
 */
export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { trip } = await resolveTripAuth(req, id);

    const url = new URL(req.url);
    const sinceRaw = url.searchParams.get("sinceVersion");
    const sinceVersion =
      sinceRaw !== null && sinceRaw.trim() !== "" ? Number(sinceRaw) : null;

    const changed =
      sinceVersion === null || !Number.isInteger(sinceVersion)
        ? true
        : trip.dataVersion !== sinceVersion;

    return jsonOk(
      {
        changed,
        dataVersion: trip.dataVersion,
        routeVersion: trip.routeVersion,
        status: trip.status,
      },
      200
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
