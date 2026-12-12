import bcrypt from "bcryptjs";
import { errors, jwtVerify, SignJWT } from "jose";
import { AppError } from "../lib/app-error.js";
import { findSessionUser, findUserForLogin, type PublicUser } from "../repositories/user.repository.js";
import { areasFor, type Area } from "./access.js";
import type { LoginLimiter } from "./login-limiter.js";

export const SESSION_HOURS = 8;
export const SESSION_MAX_AGE_MS = SESSION_HOURS * 60 * 60 * 1000;

/** What login and /me return. The token is never in a body. */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: PublicUser["role"];
  areas: Area[];
}

export const toSessionUser = ({ id, name, email, role }: PublicUser): SessionUser => ({
  id,
  name,
  email,
  role,
  areas: areasFor(role),
});

export const unauthenticated = () => new AppError(401, "UNAUTHENTICATED", "Please sign in.");

const secretKey = (secret: string) => new TextEncoder().encode(secret);

// Compared against when the email is unknown, so both cases take the same time (R-12).
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash("kanung-no-such-user", 12));

/** HS256 token with only `sub` (and `exp`): role and active always come from the database. */
export function signSession(userId: string, secret: string): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secretKey(secret));
}

/** Returns the user id, or throws SESSION_EXPIRED / UNAUTHENTICATED (never saying which part was wrong). */
export async function verifySession(token: string, secret: string): Promise<string> {
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), { algorithms: ["HS256"], requiredClaims: ["sub", "exp"] });
    return payload.sub!;
  } catch (error) {
    if (error instanceof errors.JWTExpired) {
      throw new AppError(401, "SESSION_EXPIRED", "Your session has expired. Please sign in again.");
    }
    throw unauthenticated();
  }
}

export const getSessionUser = (id: string) => findSessionUser(id);

/** `email` must already be normalised (trimmed, lower case). */
export async function login(
  { email, password, ip }: { email: string; password: string; ip: string },
  { jwtSecret, limiter }: { jwtSecret: string; limiter: LoginLimiter },
): Promise<{ user: SessionUser; token: string }> {
  const limitKey = `${ip}|${email}`;
  const retryAfterSeconds = limiter.check(limitKey);
  if (retryAfterSeconds > 0) {
    throw new AppError(429, "RATE_LIMITED", "Too many failed sign-in attempts. Please wait and try again.", {
      retryAfterSeconds,
    });
  }
  // Count the attempt before the first await, so parallel requests cannot all pass check() (M-1).
  limiter.fail(limitKey);

  const found = await findUserForLogin(email);
  const passwordOk = await bcrypt.compare(password, found?.passwordHash ?? (await getDummyHash()));
  if (!found || !passwordOk) throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  if (!found.active) {
    limiter.undo(limitKey); // the right password is not a failed attempt (PRD R-3)
    throw new AppError(403, "ACCOUNT_DISABLED", "This account is disabled. Please ask an administrator.");
  }

  limiter.reset(limitKey);
  return { user: toSessionUser(found), token: await signSession(found.id, jwtSecret) };
}
