import { Router } from "express";
import type { AuthConfig } from "../middleware/auth.js";
import { authRouter } from "./auth.routes.js";
import { healthRouter } from "./health.routes.js";
import { staffRouter } from "./staff.routes.js";

// Feature routers are added here as they are built (products, orders, stock, ...).
export function apiRouter(deps: { pingDatabase: () => Promise<void> } & AuthConfig): Router {
  const router = Router();
  router.use(healthRouter(deps.pingDatabase));
  const auth = { jwtSecret: deps.jwtSecret, secureCookie: deps.secureCookie };
  router.use(authRouter(auth));
  router.use(staffRouter(auth));
  return router;
}
