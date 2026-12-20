import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { errors, jwtVerify, SignJWT } from "jose";
import { AppError } from "../lib/app-error.js";
import { sendMail } from "../lib/mailer.js";
import { endSessions, findSessionUser, findUserForLogin, setPassword, type PublicUser } from "../repositories/user.repository.js";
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
  mustChangePassword: boolean;
}

export const toSessionUser = ({ id, name, email, role, mustChangePassword }: PublicUser): SessionUser => ({
  id,
  name,
  email,
  role,
  areas: areasFor(role),
  mustChangePassword,
});

export const unauthenticated = () => new AppError(401, "UNAUTHENTICATED", "Please sign in.");

const secretKey = (secret: string) => new TextEncoder().encode(secret);

// Compared against when the email is unknown, so both cases take the same time (R-12).
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= bcrypt.hash("kanung-no-such-user", 12));

/**
 * HS256 token with only `sub`, `sv` (the user's sessionVersion) and `exp`: role and active
 * always come from the database.
 */
export function signSession(userId: string, sessionVersion: number, secret: string): Promise<string> {
  return new SignJWT({ sv: sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secretKey(secret));
}

/** Throws SESSION_EXPIRED / UNAUTHENTICATED (never saying which part was wrong). */
export async function verifySession(token: string, secret: string): Promise<{ userId: string; sessionVersion: number }> {
  let payload;
  try {
    ({ payload } = await jwtVerify(token, secretKey(secret), { algorithms: ["HS256"], requiredClaims: ["sub", "exp", "sv"] }));
  } catch (error) {
    if (error instanceof errors.JWTExpired) {
      throw new AppError(401, "SESSION_EXPIRED", "Your session has expired. Please sign in again.");
    }
    throw unauthenticated();
  }
  // Staff tokens have no audience; customer and reset tokens do and must never open a staff session.
  if (!Number.isInteger(payload.sv) || payload.aud !== undefined) throw unauthenticated();
  return { userId: payload.sub!, sessionVersion: payload.sv as number };
}

export const getSessionUser = (id: string) => findSessionUser(id);

/** Ends every session of the cookie's user. A missing, invalid, expired or stale token does nothing. */
export async function logout(token: string | undefined, secret: string): Promise<void> {
  if (!token) return;
  const session = await verifySession(token, secret).catch(() => null);
  if (session) await endSessions(session.userId, session.sessionVersion);
}

/**
 * Throws 429 when the key is blocked, otherwise counts this attempt as a failure. Call it
 * before the first await, so parallel requests cannot all pass check() (M-1).
 */
function countAttempt(limiter: LoginLimiter, key: string): void {
  const retryAfterSeconds = limiter.check(key);
  if (retryAfterSeconds > 0) {
    throw new AppError(429, "RATE_LIMITED", "Too many failed sign-in attempts. Please wait and try again.", {
      retryAfterSeconds,
    });
  }
  limiter.fail(key);
}

const fieldError = (field: string, reason: string) => new AppError(400, "VALIDATION_ERROR", "Invalid request.", [{ field, reason }]);

/** Changes the signed-in user's own password (L-5). Ends every other session; the new token keeps this one. */
export async function changePassword(
  { user, currentPassword, newPassword }: { user: PublicUser; currentPassword: string; newPassword: string },
  { jwtSecret, limiter }: { jwtSecret: string; limiter: LoginLimiter },
): Promise<{ user: SessionUser; token: string }> {
  const limitKey = `password|${user.id}`;
  countAttempt(limiter, limitKey);

  const found = await findUserForLogin(user.email);
  if (!found || !(await bcrypt.compare(currentPassword, found.passwordHash))) {
    throw fieldError("currentPassword", "Current password is incorrect");
  }
  limiter.reset(limitKey); // the right current password is not a failed attempt
  if (newPassword === currentPassword) throw fieldError("newPassword", "Choose a password different from the current one");

  // Conditional on the version read above: if an admin reset or logout ended the sessions
  // meanwhile, theirs wins and this session is over (m-2).
  const updated = await setPassword(user.id, await bcrypt.hash(newPassword, 12), {
    mustChangePassword: false,
    expectedSessionVersion: found.sessionVersion,
  });
  if (!updated) throw unauthenticated();
  return { user: toSessionUser(updated.user), token: await signSession(user.id, updated.sessionVersion, jwtSecret) };
}

const RESET_AUDIENCE = "password-reset";
// Ties a reset link to the current password, so it stops working once any new password is saved.
const passwordStamp = (passwordHash: string) => createHash("sha256").update(passwordHash).digest("base64url").slice(0, 16);

/**
 * Emails a one-time reset link valid for 1 hour, when `email` is an active staff account.
 * Says nothing either way: the caller answers the same for every email.
 */
export async function requestPasswordReset(email: string, { jwtSecret, clientUrl }: { jwtSecret: string; clientUrl: string }): Promise<void> {
  const found = await findUserForLogin(email);
  if (!found?.active) return;
  const token = await new SignJWT({ ph: passwordStamp(found.passwordHash) })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(found.id)
    .setAudience(RESET_AUDIENCE)
    .setExpirationTime("1h")
    .sign(secretKey(jwtSecret));
  const link = `${clientUrl}/admin/reset-password?token=${token}`;
  sendMail({
    to: [found.email],
    subject: "KANUNG: reset your password",
    text: `Hello ${found.name},\n\nTo choose a new password for the KANUNG back office, open this link within 1 hour:\n${link}\n\nIf you did not ask for this, ignore this email; your password stays the same.\n`,
  }).catch((error: unknown) => console.error("Reset email could not be sent:", error));
}

/** Sets a new password from a reset link and ends every session of that user. */
export async function resetPassword({ token, newPassword }: { token: string; newPassword: string }, jwtSecret: string): Promise<void> {
  const invalid = new AppError(400, "RESET_LINK_INVALID", "This reset link has expired or was already used. Ask for a new one.");
  const payload = await jwtVerify(token, secretKey(jwtSecret), { algorithms: ["HS256"], audience: RESET_AUDIENCE, requiredClaims: ["sub", "exp", "ph"] })
    .then((result) => result.payload)
    .catch(() => null);
  if (!payload) throw invalid;
  const found = await findUserForLogin(payload.sub!, "id");
  if (!found?.active || payload.ph !== passwordStamp(found.passwordHash)) throw invalid;
  const updated = await setPassword(found.id, await bcrypt.hash(newPassword, 12), {
    mustChangePassword: false,
    expectedSessionVersion: found.sessionVersion,
  });
  if (!updated) throw invalid;
}

/** `email` must already be normalised (trimmed, lower case). */
export async function login(
  { email, password, ip }: { email: string; password: string; ip: string },
  { jwtSecret, limiter }: { jwtSecret: string; limiter: LoginLimiter },
): Promise<{ user: SessionUser; token: string }> {
  const limitKey = `${ip}|${email}`;
  countAttempt(limiter, limitKey);

  const found = await findUserForLogin(email);
  const passwordOk = await bcrypt.compare(password, found?.passwordHash ?? (await getDummyHash()));
  if (!found || !passwordOk) throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  if (!found.active) {
    limiter.undo(limitKey); // the right password is not a failed attempt (PRD R-3)
    throw new AppError(403, "ACCOUNT_DISABLED", "This account is disabled. Please ask an administrator.");
  }

  limiter.reset(limitKey);
  return { user: toSessionUser(found), token: await signSession(found.id, found.sessionVersion, jwtSecret) };
}
