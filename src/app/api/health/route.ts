import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { withDbRetry } from "@/db";

export const dynamic = "force-dynamic";

/**
 * Health check endpoint verifying application and Neon Postgres connectivity.
 */
export async function GET() {
  try {
    await withDbRetry(async (db) => {
      await db.execute(sql`SELECT 1`);
    });

    return NextResponse.json(
      {
        ok: true,
        db: "up",
        ts: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Database connectivity check failed.";
    console.error("[GET /api/health] DB check failed:", message);

    return NextResponse.json(
      {
        error: {
          code: "DB_UNAVAILABLE",
          message: "Database is currently unavailable.",
        },
      },
      { status: 503 }
    );
  }
}
