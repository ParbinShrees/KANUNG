import type { Request, Response } from "express";
import { checkDatabase } from "../services/health.service.js";

export function createHealthController(ping: () => Promise<void>) {
  return async (_req: Request, res: Response) => {
    const database = await checkDatabase(ping);
    const healthy = database === "connected";
    res.status(healthy ? 200 : 503).json({
      status: healthy ? "ok" : "error",
      database,
      time: new Date().toISOString(),
    });
  };
}
