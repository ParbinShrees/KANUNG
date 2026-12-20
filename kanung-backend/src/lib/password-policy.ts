import { z } from "zod";

// Very common passwords and their bases, lower case. Plus the shop name.
// shortcut: a small built-in list (the owner asked for "a few very common passwords"); use a breach list such as HIBP if that ever needs to grow.
export const COMMON_PASSWORDS: readonly string[] = [
  "password", "passw0rd", "12345678", "123456789", "1234567890", "87654321", "11111111", "00000000",
  "qwerty", "qwertyuiop", "asdfghjkl", "abcdefgh", "abc", "iloveyou", "letmein", "welcome",
  "admin", "administrator", "monkey", "dragon", "sunshine", "football", "princess", "master",
  "changeme", "secret", "trustno1", "kanung", "nepal", "kathmandu",
];

const common = new Set(COMMON_PASSWORDS);

/** True for a list entry, ignoring case, also when digits or symbols are added at the end. */
export function isCommonPassword(password: string): boolean {
  const lower = password.toLowerCase();
  return common.has(lower) || common.has(lower.replace(/[^a-z]+$/, ""));
}

/** A password a person chooses: 8 to 128 characters, not trimmed, not common. Login keeps min(1). */
export const newPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters")
  .refine((password) => !isCommonPassword(password), "This password is too common. Choose another.");
