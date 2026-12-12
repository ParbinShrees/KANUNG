import { Router } from "express";
import { z } from "zod";
import { createAuthController } from "../controllers/auth.controller.js";
import { requireAuth, type AuthConfig } from "../middleware/auth.js";
import { newPasswordSchema } from "../lib/password-policy.js";
import { validate } from "../middleware/validate.js";
import { createLoginLimiter } from "../services/login-limiter.js";

/** Emails are stored and compared trimmed and in lower case. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

// Unknown keys (e.g. a `role`) are stripped. The password is not trimmed.
const loginBody = z.object({ email: emailSchema, password: z.string().min(1).max(128) });

const passwordBody = z.object({ currentPassword: z.string().min(1).max(128), newPassword: newPasswordSchema });

export function authRouter(config: AuthConfig): Router {
  const controller = createAuthController({ ...config, limiter: createLoginLimiter({ max: 5, windowMs: 60_000 }) });
  const router = Router();
  router.post("/auth/login", validate({ body: loginBody }), controller.login);
  router.post("/auth/logout", controller.logout);
  // The two routes a user who must change their password may still use (L-6).
  const pendingAllowed = requireAuth(config, { allowPendingPasswordChange: true });
  router.get("/auth/me", pendingAllowed, controller.me);
  router.post("/auth/password", pendingAllowed, validate({ body: passwordBody }), controller.changePassword);
  return router;
}
