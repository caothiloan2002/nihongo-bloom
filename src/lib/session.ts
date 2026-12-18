import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { accountStatus } from "@/db/queries/accounts";
import type { Role } from "./accounts";
import { auth } from "./auth";

export type CurrentUser = {
  id: string;
  name: string;
  username: string;
  role: Role;
  sessionId: string;
};

/**
 * The signed-in user, or null. Re-reads role and lock state on every request, so locking an
 * account at /admin takes effect immediately. Deduplicated per request with React cache().
 * Reads the request, so call it behind <Suspense>.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const status = await accountStatus(session.user.id);
  if (!status || status.disabled) return null;
  const u = session.user as typeof session.user & { username?: string | null };
  return { id: u.id, name: u.name, username: u.username ?? "", role: status.role, sessionId: session.session.id };
});

/**
 * Data Access Layer guard. Every Server Component, Server Action and Route Handler
 * that touches user data must call this; proxy.ts is only a first, optimistic check.
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Like requireUser, but only for admins. Others get a 404 so the page's existence is not revealed. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") notFound();
  return user;
}
