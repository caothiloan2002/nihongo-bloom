import "server-only";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { bootstrapAdmin, bootstrapUsername, normalizeUsername, placeholderEmail, type Role } from "@/lib/accounts";
import { db } from "../client";
import { account, session, user } from "../schema";
import { seedSampleLessons } from "./lessons";

/** Role and lock state for a signed-in user, or null if the account is gone. */
export async function accountStatus(userId: string): Promise<{ role: Role; disabled: boolean } | null> {
  const [row] = await db
    .select({ role: user.role, disabled: user.disabled })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row ?? null;
}

export type AccountRow = {
  id: string;
  username: string;
  name: string;
  role: Role;
  disabled: boolean;
  /** The ADMIN_USERNAME account: cannot be demoted or locked from the UI. */
  locked: boolean;
  lastSeen: Date | null;
  createdAt: Date;
};

export async function listAccounts(): Promise<AccountRow[]> {
  const lastSeen = sql<number | null>`(select max(${session.updatedAt}) from ${session} where ${session.userId} = ${user.id})`;
  const rows = await db
    .select({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      disabled: user.disabled,
      createdAt: user.createdAt,
      lastSeen,
    })
    .from(user)
    .orderBy(asc(user.createdAt));
  const boot = bootstrapUsername();
  return rows.map((r) => ({
    ...r,
    username: r.username ?? "",
    locked: r.username === boot,
    lastSeen: r.lastSeen ? new Date(r.lastSeen) : null,
  }));
}

export async function usernameTaken(username: string, exceptUserId?: string) {
  const u = normalizeUsername(username);
  const [row] = await db
    .select({ id: user.id })
    .from(user)
    .where(exceptUserId ? and(eq(user.username, u), ne(user.id, exceptUserId)) : eq(user.username, u))
    .limit(1);
  return Boolean(row);
}

/**
 * Creates an account that signs in with username + password, plus the two sample lessons.
 * Stored the way Better Auth's credential provider expects: an account row with
 * providerId "credential" holding a scrypt hash.
 */
export async function createAccount(input: { username: string; name: string; password: string; role: Role }) {
  const username = normalizeUsername(input.username);
  const id = crypto.randomUUID();
  const hash = await hashPassword(input.password);
  await db.batch([
    db.insert(user).values({
      id,
      name: input.name,
      email: placeholderEmail(username),
      emailVerified: true,
      username,
      displayUsername: username,
      role: input.role,
    }),
    db.insert(account).values({ id: crypto.randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash }),
  ]);
  await seedSampleLessons(id);
  return id;
}

/** True if the password matches the account's current one. */
export async function checkPassword(userId: string, password: string) {
  const [row] = await db
    .select({ hash: account.password })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")))
    .limit(1);
  return row?.hash ? verifyPassword({ hash: row.hash, password }) : false;
}

/** Sets a new password and signs the account out everywhere (except keepSessionId, if given). */
export async function setPassword(userId: string, password: string, keepSessionId?: string) {
  const hash = await hashPassword(password);
  await db.batch([
    db
      .update(account)
      .set({ password: hash, updatedAt: new Date() })
      .where(and(eq(account.userId, userId), eq(account.providerId, "credential"))),
    keepSessionId
      ? db.delete(session).where(and(eq(session.userId, userId), ne(session.id, keepSessionId)))
      : db.delete(session).where(eq(session.userId, userId)),
  ]);
}

export async function setRole(userId: string, role: Role) {
  await db.update(user).set({ role }).where(eq(user.id, userId));
}

/** Locking keeps the account and its lessons but signs it out and blocks sign-in. */
export async function setDisabled(userId: string, disabled: boolean) {
  await db.batch([
    db.update(user).set({ disabled }).where(eq(user.id, userId)),
    ...(disabled ? [db.delete(session).where(eq(session.userId, userId))] : []),
  ]);
}

export async function getAccount(userId: string) {
  const [row] = await db
    .select({ id: user.id, username: user.username, role: user.role })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row ?? null;
}

/**
 * Creates the first admin from ADMIN_USERNAME / ADMIN_PASSWORD when that username does not
 * exist yet. Called before each password sign-in; a no-op once the account exists, so later
 * password changes made in the app are kept.
 */
export async function ensureBootstrapAdmin() {
  const boot = bootstrapAdmin();
  if (!boot || (await usernameTaken(boot.username))) return;
  try {
    await createAccount({ username: boot.username, name: boot.username, password: boot.password, role: "admin" });
  } catch {
    // Two sign-ins raced to create it; the unique username keeps only one.
  }
}
