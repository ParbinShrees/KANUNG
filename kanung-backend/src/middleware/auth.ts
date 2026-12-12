import type { Role } from "@prisma/client";
import type { CookieOptions, NextFunction, Request, Response } from "express";
import { AppError } from "../lib/app-error.js";
import type { PublicUser } from "../repositories/user.repository.js";
import { getSessionUser, SESSION_MAX_AGE_MS, unauthenticated, verifySession } from "../services/auth.service.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Locals {
      /** Set by requireAuth: the signed-in user, read fresh from the database. */
      user: PublicUser;
    }
  }
}

export const SESSION_COOKIE = "kanung_session";

export interface AuthConfig {
  jwtSecret: string;
  secureCookie: boolean;
}

/** Setting and clearing use the same options, so the browser drops the right cookie. */
export const sessionCookieOptions = (secure: boolean): CookieOptions => ({
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  maxAge: SESSION_MAX_AGE_MS,
  secure,
});

/** One cookie value from the Cookie header. Our token (base64url and dots) needs no decoding. */
export function readCookie(req: Request, name: string): string | undefined {
  for (const part of req.headers.cookie?.split(";") ?? []) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return undefined;
}

/**
 * Deny by default: a user who must change their password gets 403 PASSWORD_CHANGE_REQUIRED
 * everywhere, except routes that pass `allowPendingPasswordChange` (/me and change-password).
 */
export function requireAuth({ jwtSecret, secureCookie }: AuthConfig, { allowPendingPasswordChange = false } = {}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const token = readCookie(req, SESSION_COOKIE);
      if (!token) throw unauthenticated();
      const session = await verifySession(token, jwtSecret);
      const found = await getSessionUser(session.userId);
      if (!found) throw unauthenticated();
      // Before the sv check: deactivating also ends sessions, and must still say ACCOUNT_DISABLED (PRD R-9).
      if (!found.active) throw new AppError(401, "ACCOUNT_DISABLED", "This account is disabled. Please ask an administrator.");
      const { sessionVersion, ...user } = found;
      if (sessionVersion !== session.sessionVersion) throw unauthenticated();
      if (user.mustChangePassword && !allowPendingPasswordChange) {
        throw new AppError(403, "PASSWORD_CHANGE_REQUIRED", "Please change your password first.");
      }
      res.locals.user = user; // sessionVersion stays out of res.locals
      next();
    } catch (error) {
      // A database failure is not the user's fault, and a pending password change is a valid session: keep the cookie then.
      if (error instanceof AppError && error.status === 401) res.clearCookie(SESSION_COOKIE, sessionCookieOptions(secureCookie));
      next(error);
    }
  };
}

/** Use after requireAuth. The message never names the roles that would be allowed. */
export function requireRole(...roles: Role[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (roles.includes(res.locals.user.role)) return next();
    next(new AppError(403, "FORBIDDEN", "You do not have access to this area."));
  };
}
