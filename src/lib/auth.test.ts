import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { beforeAll, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const ORIGIN = "http://localhost:3000";
let signIn: (password: string, username?: string) => Promise<Response>;

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", `file:${join(mkdtempSync(join(tmpdir(), "nihongo-")), "test.db").replaceAll("\\", "/")}`);
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-test-secret-test-secret");
  vi.stubEnv("BETTER_AUTH_URL", ORIGIN);
  vi.stubEnv("ADMIN_USERNAME", "admin");
  vi.stubEnv("ADMIN_PASSWORD", "right-password");
  const { db } = await import("@/db/client");
  await migrate(db, { migrationsFolder: "drizzle" });
  const { auth } = await import("./auth");
  signIn = (password, username = "admin") =>
    auth.handler(
      new Request(`${ORIGIN}/api/auth/sign-in/username`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: ORIGIN },
        body: JSON.stringify({ username, password }),
      }),
    );
});

it("rate-limits failed sign-ins only", async () => {
  for (let i = 0; i < 12; i++) expect((await signIn("right-password")).status).toBe(200);
  // Correct sign-ins above used no attempts, and one in between does not reset the failures.
  for (let i = 0; i < 9; i++) expect((await signIn("wrong-password")).status).toBe(401);
  expect((await signIn("right-password")).status).toBe(200);
  expect((await signIn("wrong-password")).status).toBe(401);
  expect((await signIn("right-password")).status).toBe(429);
}, 60_000);

it("locks an account for one hour with its own error code, and records sign-ins", async () => {
  const { createAccount, listAccounts, setDisabled } = await import("@/db/queries/accounts");
  const { db } = await import("@/db/client");
  const { rateLimit } = await import("@/db/schema");
  await db.delete(rateLimit);
  await setDisabled(await createAccount({ username: "locked", name: "L", password: "right-password", role: "member" }), true);
  const res = await signIn("right-password", "locked");
  expect(res.status).toBe(403);
  expect(await res.json()).toMatchObject({ code: "ACCOUNT_LOCKED" });

  const find = async () => (await listAccounts()).find((a) => a.username === "locked");
  expect(await find()).toMatchObject({ lockedUntil: expect.any(Date), lastLoginAt: null });
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61 * 60 * 1000 });
  expect((await signIn("right-password", "locked")).status).toBe(200);
  expect(await find()).toMatchObject({ lockedUntil: null, lastLoginAt: expect.any(Date) });
  vi.useRealTimers();
});
