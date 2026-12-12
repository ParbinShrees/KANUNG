import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { AppError } from "../lib/app-error.js";
import { zodDetails } from "./error-handler.js";

interface Schemas {
  body?: ZodType;
  params?: ZodType;
  query?: ZodType;
}

/**
 * Checks the request before the handler runs. Parsed body replaces req.body; parsed params
 * and query go to res.locals.params / res.locals.query (Express 5's req.query is read-only).
 */
export function validate(schemas: Schemas) {
  return (req: Request, res: Response, next: NextFunction) => {
    const details: { field: string; reason: string }[] = [];
    const parsed: Partial<Record<keyof Schemas, unknown>> = {};
    for (const part of ["body", "params", "query"] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (result.success) parsed[part] = result.data;
      else details.push(...zodDetails(result.error));
    }
    if (details.length > 0) return next(new AppError(400, "VALIDATION_ERROR", "Invalid request.", details));

    if (schemas.body) req.body = parsed.body;
    if (schemas.params) res.locals.params = parsed.params;
    if (schemas.query) res.locals.query = parsed.query;
    next();
  };
}
