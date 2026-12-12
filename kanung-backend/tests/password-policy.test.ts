import { describe, expect, it } from "vitest";
import { COMMON_PASSWORDS, isCommonPassword, newPasswordSchema } from "../src/lib/password-policy.js";

describe("isCommonPassword", () => {
  it("refuses every entry of the list", () => {
    for (const password of COMMON_PASSWORDS) expect(isCommonPassword(password), password).toBe(true);
  });

  it.each(["password", "12345678", "kanung", "Kanung@123", "KANUNG", "PassWord", "password123!", "Qwerty12345", "admin@2024", "kanung!!"])(
    "refuses %s",
    (password) => {
      expect(isCommonPassword(password)).toBe(true);
    },
  );

  it.each(["initial-pass", "blue-tiger-river", "Sita$Till7", "123password", "kanungshop", "pass word123"])("allows %s", (password) => {
    expect(isCommonPassword(password)).toBe(false);
  });
});

describe("newPasswordSchema", () => {
  it("accepts an ordinary password of 8 to 128 characters, without trimming", () => {
    expect(newPasswordSchema.parse(" river-stone ")).toBe(" river-stone ");
    expect(newPasswordSchema.safeParse("x".repeat(7) + "y").success).toBe(true);
    expect(newPasswordSchema.safeParse("ab-cd-ef".repeat(16)).success).toBe(true);
  });

  it("refuses a short, a too long and a common password", () => {
    expect(newPasswordSchema.safeParse("seven77").success).toBe(false);
    expect(newPasswordSchema.safeParse("ab-cd-ef".repeat(16) + "x").success).toBe(false);
    const common = newPasswordSchema.safeParse("Kanung@123");
    expect(common.success).toBe(false);
    expect(common.error?.issues[0].message).toBe("This password is too common. Choose another.");
  });
});
