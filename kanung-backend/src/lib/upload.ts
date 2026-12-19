import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Request } from "express";
import { AppError } from "./app-error.js";

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Saves one image sent as the raw request body to a folder; returns its URL path under urlPrefix. */
export async function saveImage(uploadDir: string, req: Request, urlPrefix = "/uploads"): Promise<string> {
  const extension = IMAGE_TYPES[req.headers["content-type"] ?? ""];
  if (!extension || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "Send a JPEG, PNG or WebP photo up to 5 MB.");
  }
  const fileName = `${randomUUID()}.${extension}`;
  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, fileName), req.body);
  return `${urlPrefix}/${fileName}`;
}
