import type { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { Express } from "express";
import request from "supertest";
import { createUser } from "../../src/repositories/user.repository.js";

export const TEST_JWT_SECRET = "test-only-secret-that-is-at-least-32-chars";
export const TEST_PASSWORD = "correct horse battery";

let counter = 0;

/** Creates a staff user straight in the database (low bcrypt cost: test speed only). */
export async function createStaffUser(data: { role?: Role; active?: boolean; email?: string; password?: string } = {}) {
  counter++;
  const password = data.password ?? TEST_PASSWORD;
  const user = await createUser({
    name: `Staff ${counter}`,
    email: data.email ?? `staff${counter}@kanung.test`,
    passwordHash: await bcrypt.hash(password, 4),
    role: data.role ?? "STAFF",
    active: data.active ?? true,
  });
  if (!user) throw new Error("createStaffUser: email already taken");
  return { ...user, password };
}

/** The `Set-Cookie` value for the session cookie ("kanung_session=..."), or undefined. */
export function sessionCookie(res: { headers: Record<string, unknown> }): string | undefined {
  const cookies = (res.headers["set-cookie"] as string[] | undefined) ?? [];
  return cookies.find((cookie) => cookie.startsWith("kanung_session="));
}

/** Signs in through the real login route and returns the Cookie header value to send back. */
export async function loginAs(app: Express, user: { email: string; password: string }): Promise<string> {
  const res = await request(app).post("/api/auth/login").send({ email: user.email, password: user.password });
  const cookie = sessionCookie(res);
  if (res.status !== 200 || !cookie) throw new Error(`loginAs failed with ${res.status}`);
  return cookie.split(";")[0];
}
