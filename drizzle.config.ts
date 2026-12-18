import { defineConfig } from "drizzle-kit";
import { loadEnvConfig } from "@next/env";
import { dbCredentials } from "./src/db/env";

// Load .env.local / .env the same way Next.js does (no-op on Vercel, where env is already set).
loadEnvConfig(process.cwd());

export default defineConfig({
  dialect: "turso",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: dbCredentials(),
  strict: true,
  verbose: true,
});
