import { Role } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { createStaffHandler, listStaffHandler, setStaffPasswordHandler, updateStaffHandler } from "../controllers/staff.controller.js";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { newPasswordSchema } from "../lib/password-policy.js";
import { validate } from "../middleware/validate.js";
import { ACCESS } from "../services/access.js";
import { emailSchema } from "./auth.routes.js";

const role = z.enum(Role);

// Unknown keys (e.g. `active` or `passwordHash` on create) are stripped. Passwords are not trimmed.
const createBody = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: newPasswordSchema,
  role,
});

const updateBody = z
  .object({ role: role.optional(), active: z.boolean().optional() })
  .refine((body) => body.role !== undefined || body.active !== undefined, "Send role and/or active.");

const passwordBody = z.object({ password: newPasswordSchema });

const idParams = z.object({ id: z.string().min(1) });

export function staffRouter(config: AuthConfig): Router {
  const router = Router();
  router.use("/staff", requireAuth(config), requireRole(...ACCESS.staff));
  router.get("/staff", listStaffHandler);
  router.post("/staff", validate({ body: createBody }), createStaffHandler);
  router.patch("/staff/:id", validate({ params: idParams, body: updateBody }), updateStaffHandler);
  router.put("/staff/:id/password", validate({ params: idParams, body: passwordBody }), setStaffPasswordHandler);
  return router;
}
