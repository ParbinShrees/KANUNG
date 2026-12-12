import type { Request, Response } from "express";
import { readCookie, SESSION_COOKIE, sessionCookieOptions, type AuthConfig } from "../middleware/auth.js";
import { changePassword, login, logout, toSessionUser } from "../services/auth.service.js";
import type { LoginLimiter } from "../services/login-limiter.js";

export function createAuthController({ jwtSecret, secureCookie, limiter }: AuthConfig & { limiter: LoginLimiter }) {
  return {
    async login(req: Request, res: Response) {
      const { email, password } = req.body as { email: string; password: string };
      const { user, token } = await login({ email, password, ip: req.ip ?? "" }, { jwtSecret, limiter });
      res.cookie(SESSION_COOKIE, token, sessionCookieOptions(secureCookie));
      res.json(user);
    },

    async logout(req: Request, res: Response) {
      // Cleared first, so it is gone even if ending the sessions fails (500).
      res.clearCookie(SESSION_COOKIE, sessionCookieOptions(secureCookie));
      await logout(readCookie(req, SESSION_COOKIE), jwtSecret);
      res.status(204).end();
    },

    async changePassword(req: Request, res: Response) {
      const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
      const { user, token } = await changePassword(
        { user: res.locals.user, currentPassword, newPassword },
        { jwtSecret, limiter },
      );
      res.cookie(SESSION_COOKIE, token, sessionCookieOptions(secureCookie));
      res.json(user);
    },

    me(_req: Request, res: Response) {
      res.json(toSessionUser(res.locals.user));
    },
  };
}
