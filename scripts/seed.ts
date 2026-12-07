import { config } from "dotenv";
import { getDb, getPool } from "../src/db";
import { DEMO_JOIN_CODE, DEMO_TRIP_ID, seedDemoGoaTrip } from "../src/lib/demo-seed";

config({ path: ".env.local" });
config({ path: ".env" });

async function main() {
  const db = getDb();
  await seedDemoGoaTrip(db);
  console.log(
    `Seeded demo trip ${DEMO_TRIP_ID} (join code: ${DEMO_JOIN_CODE}) idempotently.`
  );
  await getPool().end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
