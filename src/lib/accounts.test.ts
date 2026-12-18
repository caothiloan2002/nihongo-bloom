import { describe, expect, it } from "vitest";
import { bootstrapAdmin, bootstrapUsername, passwordSchema, placeholderEmail, usernameSchema } from "./accounts";

describe("usernameSchema", () => {
  it("trims and lowercases", () => {
    expect(usernameSchema.parse("  Loan.Cao_1 ")).toBe("loan.cao_1");
  });
  it("rejects short, long and odd characters", () => {
    for (const bad of ["ab", "a".repeat(31), "có dấu", "a b", "x@y", ""]) {
      expect(usernameSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe("passwordSchema", () => {
  it("needs 8–128 characters", () => {
    expect(passwordSchema.safeParse("1234567").success).toBe(false);
    expect(passwordSchema.safeParse("12345678").success).toBe(true);
    expect(passwordSchema.safeParse("x".repeat(129)).success).toBe(false);
  });
});

describe("bootstrapAdmin", () => {
  it("reads a valid username and password", () => {
    expect(bootstrapAdmin({ ADMIN_USERNAME: "Admin", ADMIN_PASSWORD: "đủ dài rồi nhé" })).toEqual({
      username: "admin",
      password: "đủ dài rồi nhé",
    });
  });
  it("is off when either value is missing or invalid", () => {
    expect(bootstrapAdmin({ ADMIN_USERNAME: "admin" })).toBeNull();
    expect(bootstrapAdmin({ ADMIN_USERNAME: "admin", ADMIN_PASSWORD: "short" })).toBeNull();
    expect(bootstrapAdmin({ ADMIN_USERNAME: "a", ADMIN_PASSWORD: "long enough pw" })).toBeNull();
    expect(bootstrapAdmin({})).toBeNull();
  });
  it("exposes the username even without a password", () => {
    expect(bootstrapUsername({ ADMIN_USERNAME: "Boss" })).toBe("boss");
    expect(bootstrapUsername({})).toBeNull();
  });
});

describe("placeholderEmail", () => {
  it("uses the reserved .invalid domain", () => {
    expect(placeholderEmail("Loan")).toBe("loan@users.invalid");
  });
});
