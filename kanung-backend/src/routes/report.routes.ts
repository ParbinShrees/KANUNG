import { Router, type Request, type Response } from "express";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { buildReport } from "../services/report.service.js";
import { ACCESS } from "../services/access.js";

// Reports screen: sales today/this week/this month, top products, stock value, pending payments.
export function reportRouter(config: AuthConfig): Router {
  const router = Router();
  router.get("/reports", requireAuth(config), requireRole(...ACCESS.reports), async (_req: Request, res: Response) => {
    res.json(await buildReport());
  });
  return router;
}
