import "server-only";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { username } from "better-auth/plugins";
import { db } from "@/db/client";
import { accountStatus, ensureBootstrapAdmin } from "@/db/queries/accounts";
import * as schema from "@/db/schema";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/**
 * Sign-in is username + password only. There is no self sign-up: admins create accounts
 * at /admin, and the first admin comes from ADMIN_USERNAME / ADMIN_PASSWORD.
 */
export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: requiredEnv("BETTER_AUTH_SECRET"),
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
  }),
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8, maxPasswordLength: 128 },
  // Endpoints this app does not use. Accounts, usernames and passwords change only
  // through admin-checked Server Actions, never through Better Auth's own routes.
  disabledPaths: [
    "/sign-up/email",
    "/sign-in/email",
    "/sign-in/social",
    "/request-password-reset",
    "/reset-password",
    "/change-password",
    "/set-password",
    "/change-email",
    "/update-user",
    "/delete-user",
    "/send-verification-email",
    "/is-username-available",
    "/link-social",
  ],
  // Brute-force protection, stored in the DB so it holds across serverless instances.
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "rateLimit",
    window: 60,
    max: 100,
    customRules: { "/sign-in/username": { window: 15 * 60, max: 5 } },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh expiry at most once a day
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  hooks: {
    // Create the first admin from env on the first sign-in attempt.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/username") await ensureBootstrapAdmin();
    }),
  },
  databaseHooks: {
    session: {
      create: {
        // Locked accounts cannot sign in.
        before: async (s) => {
          const status = await accountStatus(s.userId);
          if (!status || status.disabled) {
            throw new APIError("FORBIDDEN", { message: "Tài khoản này đang bị khoá." });
          }
        },
      },
    },
  },
  // nextCookies must be last: lets Server Actions set auth cookies.
  plugins: [username({ minUsernameLength: 3, maxUsernameLength: 30 }), nextCookies()],
});
