import type { Request, Response } from "express";
import { SESSION_COOKIE, sessionCookieOptions, type AuthConfig } from "../middleware/auth.js";
import { login, toSessionUser } from "../services/auth.service.js";
import type { LoginLimiter } from "../services/login-limiter.js";

export function createAuthController({ jwtSecret, secureCookie, limiter }: AuthConfig & { limiter: LoginLimiter }) {
  return {
    async login(req: Request, res: Response) {
      const { email, password } = req.body as { email: string; password: string };
      const { user, token } = await login({ email, password, ip: req.ip ?? "" }, { jwtSecret, limiter });
      res.cookie(SESSION_COOKIE, token, sessionCookieOptions(secureCookie));
      res.json(user);
    },

    logout(_req: Request, res: Response) {
      res.clearCookie(SESSION_COOKIE, sessionCookieOptions(secureCookie));
      res.status(204).end();
    },

    me(_req: Request, res: Response) {
      res.json(toSessionUser(res.locals.user));
    },
  };
}
