import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "./proxy";

const visit = (path: string, cookie?: string) =>
  proxy(new NextRequest(`http://localhost${path}`, { headers: cookie ? { cookie } : {} })).headers.get("location");

it("sends visitors without a cookie to /login, and never redirects away from /login", () => {
  expect(visit("/lessons/1")).toBe("http://localhost/login");
  expect(visit("/login")).toBeNull();
  // The cookie of a deleted session must still reach the form, or "/" and /login redirect to each other forever.
  expect(visit("/login", "better-auth.session_token=stale.stale")).toBeNull();
  expect(visit("/lessons/1", "better-auth.session_token=stale.stale")).toBeNull();
});
