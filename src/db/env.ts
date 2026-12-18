import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Database connection settings, shared by the app, drizzle-kit and scripts.
 * Local:  DATABASE_URL=file:./data/nihongo.db  (a real SQLite file on disk)
 * Vercel: DATABASE_URL=libsql://<db>.turso.io + DATABASE_AUTH_TOKEN
 */
export function dbCredentials(): { url: string; authToken?: string } {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local.");

  if (url.startsWith("file:")) {
    if (process.env.VERCEL) {
      throw new Error("A file: DATABASE_URL does not persist on Vercel. Use a Turso libsql:// URL.");
    }
    mkdirSync(dirname(url.slice("file:".length)), { recursive: true });
    return { url };
  }

  const authToken = process.env.DATABASE_AUTH_TOKEN;
  if (!authToken) throw new Error("DATABASE_AUTH_TOKEN is required for a remote database.");
  return { url, authToken };
}
