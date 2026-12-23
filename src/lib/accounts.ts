import { z } from "zod";

/** How long an admin's lock lasts. */
export const LOCK_MS = 60 * 60 * 1000;

export type Role = "admin" | "member";

export const USERNAME_RE = /^[a-z0-9_.]{3,30}$/;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const normalizeUsername = (u: string) => u.trim().toLowerCase();

/** Better Auth needs a unique email per user; accounts here have none, so use a reserved .invalid address. */
export const placeholderEmail = (username: string) => `${normalizeUsername(username)}@users.invalid`;

export const usernameSchema = z
  .string()
  .transform(normalizeUsername)
  .pipe(z.string().regex(USERNAME_RE, "Tên đăng nhập 3–30 ký tự: chữ thường, số, dấu _ hoặc dấu chấm."));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Mật khẩu cần ít nhất ${PASSWORD_MIN} ký tự.`)
  .max(PASSWORD_MAX, `Mật khẩu tối đa ${PASSWORD_MAX} ký tự.`);

export const displayNameSchema = z.string().trim().min(1, "Hãy nhập tên hiển thị.").max(60);

export const roleSchema = z.enum(["admin", "member"]);

/**
 * The bootstrap admin from ADMIN_USERNAME / ADMIN_PASSWORD, or null when not configured.
 * Pure so it can be tested; reads process.env by default.
 */
export function bootstrapAdmin(env: Record<string, string | undefined> = process.env) {
  const username = usernameSchema.safeParse(env.ADMIN_USERNAME ?? "");
  const password = passwordSchema.safeParse(env.ADMIN_PASSWORD ?? "");
  if (!username.success || !password.success) return null;
  return { username: username.data, password: password.data };
}

/** The bootstrap admin's username, used to lock that account against demotion in the UI. */
export function bootstrapUsername(env: Record<string, string | undefined> = process.env) {
  const u = usernameSchema.safeParse(env.ADMIN_USERNAME ?? "");
  return u.success ? u.data : null;
}
