import { Router } from "express";
import { createHealthController } from "../controllers/health.controller.js";

export function healthRouter(ping: () => Promise<void>): Router {
  const router = Router();
  router.get("/health", createHealthController(ping));
  return router;
}
