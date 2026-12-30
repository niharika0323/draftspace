import { ensureDbReady } from "@/lib/db";
import { SEED_DOCUMENTS, SEED_USERS } from "@/lib/seed-data";

async function main() {
  const db = await ensureDbReady();
  console.log(
    `Database initialized and seeded with ${SEED_USERS.length} demo users and ${SEED_DOCUMENTS.length} sample documents.`
  );
  db.close();
}

main().catch((err) => {
  console.error("Failed to seed database:", err);
  process.exit(1);
});
