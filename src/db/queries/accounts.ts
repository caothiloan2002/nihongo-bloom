import "server-only";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import {
  bootstrapAdmin,
  bootstrapUsername,
  LOCK_MS,
  normalizeUsername,
  placeholderEmail,
  type Role,
} from "@/lib/accounts";
import { db } from "../client";
import { account, lessons, lessonShares, rateLimit, session, user } from "../schema";
import { seedSampleLessons } from "./lessons";

const isLocked = (until: Date | null) => until !== null && until.getTime() > Date.now();

/** Role and lock state for a signed-in user, or null if the account is gone. */
export async function accountStatus(userId: string): Promise<{ role: Role; disabled: boolean } | null> {
  const [row] = await db
    .select({ role: user.role, lockedUntil: user.lockedUntil })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return row ? { role: row.role, disabled: isLocked(row.lockedUntil) } : null;
}

export type AccountRow = {
  id: string;
  username: string;
  name: string;
  role: Role;
  /** Null when not locked, or when the lock has run out. */
  lockedUntil: Date | null;
  /** The ADMIN_USERNAME account: cannot be demoted or locked from the UI. */
  locked: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
};

export async function listAccounts(): Promise<AccountRow[]> {
  const rows = await db
    .select({
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      lockedUntil: user.lockedUntil,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    })
    .from(user)
    .orderBy(asc(user.createdAt));
  const boot = bootstrapUsername();
  return rows.map((r) => ({
    ...r,
    username: r.username ?? "",
    locked: r.username === boot,
    lockedUntil: isLocked(r.lockedUntil) ? r.lockedUntil : null,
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

/** Gives back one attempt on a rate-limit row (earlier failures stay counted). */
export async function refundSignInAttempt(key: string) {
  await db.update(rateLimit).set({ count: sql`${rateLimit.count} - 1` }).where(eq(rateLimit.key, key));
}

export async function recordSignIn(userId: string) {
  await db.update(user).set({ lastLoginAt: new Date() }).where(eq(user.id, userId));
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

/** Only admins share lessons, so demoting someone also stops sharing theirs. */
export async function setRole(userId: string, role: Role) {
  const theirs = db.select({ id: lessons.id }).from(lessons).where(eq(lessons.userId, userId));
  await db.batch([
    db.update(user).set({ role }).where(eq(user.id, userId)),
    ...(role === "member" ? [db.delete(lessonShares).where(inArray(lessonShares.lessonId, theirs))] : []),
  ]);
}

/** Locking signs the account out and blocks sign-in for LOCK_MS; it ends by itself. Lessons are kept. */
export async function setDisabled(userId: string, disabled: boolean) {
  await db.batch([
    db
      .update(user)
      .set({ lockedUntil: disabled ? new Date(Date.now() + LOCK_MS) : null })
      .where(eq(user.id, userId)),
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
