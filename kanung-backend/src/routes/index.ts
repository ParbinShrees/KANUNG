import { Router } from "express";
import { healthRouter } from "./health.routes.js";

// Feature routers are added here as they are built (products, orders, stock, ...).
export function apiRouter(deps: { pingDatabase: () => Promise<void> }): Router {
  const router = Router();
  router.use(healthRouter(deps.pingDatabase));
  return router;
}
