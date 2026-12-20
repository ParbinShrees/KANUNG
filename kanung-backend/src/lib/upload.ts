import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { AppError } from "./app-error.js";
import { storeFile } from "./storage.js";

const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/**
 * Saves one image sent as the raw request body and returns the URL to store. Files under an /api/ prefix are private
 * (payment proofs); the rest are public photos. Where it is kept (local folder or Cloudinary) is decided in storage.ts.
 */
export async function saveImage(uploadDir: string, req: Request, urlPrefix = "/uploads"): Promise<string> {
  const extension = IMAGE_TYPES[req.headers["content-type"] ?? ""];
  if (!extension || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "Send a JPEG, PNG or WebP photo up to 5 MB.");
  }
  const kind = urlPrefix.startsWith("/api/") ? "proof" : "photo";
  return storeFile({ kind, fileName: `${randomUUID()}.${extension}`, data: req.body, dir: uploadDir }, urlPrefix);
}
