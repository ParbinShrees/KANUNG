import { Router } from "express";
import { z } from "zod";
import { createAuthController } from "../controllers/auth.controller.js";
import { requireAuth, type AuthConfig } from "../middleware/auth.js";
import { newPasswordSchema } from "../lib/password-policy.js";
import { validate } from "../middleware/validate.js";
import { AppError } from "../lib/app-error.js";
import { requestPasswordReset, resetPassword } from "../services/auth.service.js";
import { createLoginLimiter } from "../services/login-limiter.js";

/** Emails are stored and compared trimmed and in lower case. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

// Unknown keys (e.g. a `role`) are stripped. The password is not trimmed.
const loginBody = z.object({ email: emailSchema, password: z.string().min(1).max(128) });

const forgotBody = z.object({ email: emailSchema });
const resetBody = z.object({ token: z.string().min(1).max(2000), newPassword: newPasswordSchema });

const passwordBody = z.object({ currentPassword: z.string().min(1).max(128), newPassword: newPasswordSchema });

export function authRouter(config: AuthConfig & { clientUrl: string }): Router {
  const controller = createAuthController({ ...config, limiter: createLoginLimiter({ max: 5, windowMs: 60_000 }) });
  const router = Router();
  router.post("/auth/login", validate({ body: loginBody }), controller.login);
  router.post("/auth/logout", controller.logout);
  // shortcut: per-process memory, like the login limit; the same "Later" item covers both.
  const forgotLimiter = createLoginLimiter({ max: 5, windowMs: 15 * 60_000 });
  // Same answer for every email, so it never tells whether someone is staff.
  router.post("/auth/forgot-password", validate({ body: forgotBody }), async (req, res) => {
    const key = req.ip ?? "";
    const retryAfterSeconds = forgotLimiter.check(key);
    if (retryAfterSeconds > 0) {
      throw new AppError(429, "RATE_LIMITED", "Too many reset requests. Please wait and try again.", { retryAfterSeconds });
    }
    forgotLimiter.fail(key);
    await requestPasswordReset(req.body.email, { jwtSecret: config.jwtSecret, clientUrl: config.clientUrl });
    res.status(204).end();
  });
  router.post("/auth/reset-password", validate({ body: resetBody }), async (req, res) => {
    await resetPassword(req.body, config.jwtSecret);
    res.status(204).end();
  });
  // The two routes a user who must change their password may still use (L-6).
  const pendingAllowed = requireAuth(config, { allowPendingPasswordChange: true });
  router.get("/auth/me", pendingAllowed, controller.me);
  router.post("/auth/password", pendingAllowed, validate({ body: passwordBody }), controller.changePassword);
  return router;
}
