/**
 * Adds the two sample lessons to an existing account again.
 * New accounts already get them when created.
 *
 *   npm run db:seed -- <username>
 *
 * Reads DATABASE_URL / DATABASE_AUTH_TOKEN from .env.local (or the environment).
 * Runs with the "react-server" condition (see package.json) so `server-only` imports resolve.
 */
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const username = process.argv[2]?.trim().toLowerCase();
  if (!username) {
    console.error("Usage: npm run db:seed -- <username>");
    process.exit(1);
  }

  // Imported after the env is loaded, because the db client reads it at import time.
  const { eq } = await import("drizzle-orm");
  const { db } = await import("../src/db/client");
  const { user } = await import("../src/db/schema");
  const { seedSampleLessons } = await import("../src/db/queries/lessons");

  const [owner] = await db.select({ id: user.id }).from(user).where(eq(user.username, username));
  if (!owner) {
    console.error(`No account named "${username}".`);
    process.exit(1);
  }

  const ids = await seedSampleLessons(owner.id);
  console.log(`Added ${ids.length} sample lessons for ${username}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
