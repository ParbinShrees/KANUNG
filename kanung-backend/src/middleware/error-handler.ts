import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError, type ErrorDetails } from "../lib/app-error.js";
import { StockError, type StockErrorCode } from "../services/stock.service.js";

const stockErrorStatus: Record<StockErrorCode, number> = {
  INVALID_QUANTITY: 400,
  VARIANT_NOT_FOUND: 404,
  INSUFFICIENT_STOCK: 409,
  NO_ACTIVE_RESERVATION: 409,
};

function sendError(res: Response, status: number, code: string, message: string, details: ErrorDetails = null) {
  res.status(status).json({ error: { code, message, details } });
}

/** Zod issues as `[{ field, reason }]`, field being the path joined with ".". */
export const zodDetails = (err: ZodError) =>
  err.issues.map((issue) => ({ field: issue.path.join("."), reason: issue.message }));

export function notFound(_req: Request, res: Response) {
  sendError(res, 404, "NOT_FOUND", "Not found");
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    if (err.code === "RATE_LIMITED") res.set("Retry-After", String((err.details as { retryAfterSeconds: number }).retryAfterSeconds));
    return sendError(res, err.status, err.code, err.message, err.details);
  }
  if (err instanceof StockError) {
    return sendError(res, stockErrorStatus[err.code], err.code, err.message, err.details ?? null);
  }
  // body-parser errors (malformed JSON, body too large) carry `type` and a 4xx status.
  const parserError = err as { type?: unknown; status?: unknown };
  if (typeof parserError.type === "string" && typeof parserError.status === "number" && parserError.status < 500) {
    return sendError(res, 400, "VALIDATION_ERROR", "The request body could not be read.");
  }
  if (err instanceof ZodError) return sendError(res, 400, "VALIDATION_ERROR", "Invalid request.", zodDetails(err));
  console.error(err);
  sendError(res, 500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
}
