/**
 * Recovery tool: sets a new password for any account, e.g. when the only admin forgot theirs.
 * Also unlocks the account. Signs it out everywhere.
 *
 *   npm run user:password -- <username>
 *
 * Asks for the password without echoing it. Uses DATABASE_URL / DATABASE_AUTH_TOKEN from
 * .env.local (point them at Turso to fix the Vercel app).
 */
import { loadEnvConfig } from "@next/env";
import { createInterface } from "node:readline";

loadEnvConfig(process.cwd());

function askHidden(question: string): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const out = rl as unknown as { _writeToOutput: (s: string) => void; output: NodeJS.WriteStream };
    let prompted = false;
    out._writeToOutput = (s: string) => {
      if (!prompted) {
        out.output.write(s);
        prompted = true;
      }
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function main() {
  const username = process.argv[2]?.trim().toLowerCase();
  if (!username) {
    console.error("Usage: npm run user:password -- <username>");
    process.exit(1);
  }

  const { eq } = await import("drizzle-orm");
  const { db } = await import("../src/db/client");
  const { user } = await import("../src/db/schema");
  const { setDisabled, setPassword } = await import("../src/db/queries/accounts");
  const { passwordSchema } = await import("../src/lib/accounts");

  const [acc] = await db.select({ id: user.id }).from(user).where(eq(user.username, username)).limit(1);
  if (!acc) throw new Error(`No account named "${username}".`);

  const password = await askHidden("Mật khẩu mới (≥ 8 ký tự): ");
  if ((await askHidden("Nhập lại: ")) !== password) throw new Error("Hai mật khẩu không khớp.");
  const valid = passwordSchema.safeParse(password);
  if (!valid.success) throw new Error(valid.error.issues[0]?.message);

  await setPassword(acc.id, password);
  await setDisabled(acc.id, false);
  console.log(`Done. "${username}" can sign in with the new password.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
