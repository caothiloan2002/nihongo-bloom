// TEMPORARY (delete after use): member + locked accounts for the sign-in check.
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

async function main() {
  const { like } = await import("drizzle-orm");
  const { db } = await import("../src/db/client");
  const s = await import("../src/db/schema");
  const A = await import("../src/db/queries/accounts");
  await db.delete(s.user).where(like(s.user.username, "smoke%"));
  await db.delete(s.rateLimit);
  if (process.argv[2] === "cleanup") return console.log("cleaned");
  await A.createAccount({ username: "smokemember", name: "Member", password: "member-pass-1", role: "member" });
  const locked = await A.createAccount({ username: "smokelocked", name: "Locked", password: "locked-pass-1", role: "member" });
  await A.setDisabled(locked, true);
  console.log("created");
}
main().catch((e) => { console.error(e); process.exit(1); });
