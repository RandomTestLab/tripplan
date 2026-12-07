import { Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type Database = NeonDatabase<typeof schema>;

const TRANSIENT_ERROR_CODES = new Set([
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EPIPE",
  "57P01",
]);

const TRANSIENT_MESSAGE_FRAGMENTS = [
  "ETIMEDOUT",
  "ECONNRESET",
  "Connection terminated",
  "timeout exceeded",
  "WebSocket",
];

let poolInstance: Pool | null = null;
let dbInstance: Database | null = null;

/**
 * Returns the singleton Neon serverless Pool configured for cold-wake resilience.
 */
export function getPool(): Pool {
  if (!poolInstance) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        "DATABASE_URL environment variable is not set. Check .env.local or deployment settings."
      );
    }
    poolInstance = new Pool({
      connectionString,
      connectionTimeoutMillis: 8000,
    });
  }
  return poolInstance;
}

/**
 * Returns the Drizzle ORM database instance backed by the singleton Pool.
 */
export function getDb(): Database {
  if (!dbInstance) {
    dbInstance = drizzle(getPool(), { schema });
  }
  return dbInstance;
}

function isTransientColdWakeError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; message?: unknown; cause?: unknown };

  if (typeof record.code === "string" && TRANSIENT_ERROR_CODES.has(record.code)) {
    return true;
  }
  if (typeof record.message === "string") {
    for (const fragment of TRANSIENT_MESSAGE_FRAGMENTS) {
      if (record.message.includes(fragment)) {
        return true;
      }
    }
  }
  if (record.cause && record.cause !== err) {
    return isTransientColdWakeError(record.cause);
  }
  return false;
}

/**
 * Executes a DB operation with a single retry on transient Neon cold-wake errors.
 */
export async function withDbRetry<T>(
  operation: (db: Database) => Promise<T>
): Promise<T> {
  const database = getDb();
  try {
    return await operation(database);
  } catch (err) {
    if (!isTransientColdWakeError(err)) {
      throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
    return await operation(getDb());
  }
}

export { schema };
