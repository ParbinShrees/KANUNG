import type { Request, Response } from "express";
import { AppError } from "../lib/app-error.js";
import { checkDatabase } from "../services/health.service.js";

export function createHealthController(ping: () => Promise<void>) {
  return async (_req: Request, res: Response) => {
    const database = await checkDatabase(ping);
    if (database !== "connected") {
      throw new AppError(503, "SERVICE_UNAVAILABLE", "The database is not reachable.", { database });
    }
    res.json({ status: "ok", database, time: new Date().toISOString() });
  };
}
