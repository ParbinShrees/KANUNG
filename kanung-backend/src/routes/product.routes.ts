import express, { Router } from "express";
import { z } from "zod";
import {
  createProductHandler,
  getProductHandler,
  listCategoriesHandler,
  listProductsHandler,
  similarProductsHandler,
  updateProductHandler,
  uploadImageHandler,
} from "../controllers/product.controller.js";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ACCESS } from "../services/access.js";

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

const imageUrl = z.string().trim().min(1).max(500);
// A cut-out is always a WebP this server made: in /uploads, or on Cloudinary on free hosting (lib/storage.ts).
const cutoutUrl = z
  .string()
  .regex(/^(\/uploads\/[\w-]+|https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/[\w/.-]+)\.webp$/, "Upload the photo again");
const productImage = z.union([
  imageUrl.transform((url) => ({ url, cutoutUrl: null, color: null, useCutout: true })),
  z.object({
    url: imageUrl,
    cutoutUrl: cutoutUrl.nullable().default(null),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().default(null),
    useCutout: z.boolean().default(true),
  }),
]);

const productBody = z.object({
  name: text(150),
  categoryId: text(64),
  brand: optionalText(100),
  description: optionalText(5000),
  price: z.number().int().positive().max(100_000_000), // paisa
  costPrice: z.number().int().min(0).max(100_000_000).default(0),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).default("ACTIVE"),
  images: z.array(productImage).max(12).default([]),
  variants: z
    .array(z.object({ size: text(20), color: text(30), openingStock: z.number().int().min(0).max(100_000).default(0) }))
    .min(1, "Add at least one size and colour")
    .max(200),
});

const idParams = z.object({ id: z.string().min(1) });
const listQuery = z.object({
  search: optionalText(100),
  archived: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});
const similarQuery = z.object({ name: text(150), exclude: z.string().optional() });

export function productRouter(config: AuthConfig & { uploadDir: string }): Router {
  const router = Router();
  const guard = [requireAuth(config), requireRole(...ACCESS.products)];
  router.get("/categories", ...guard, listCategoriesHandler);
  router.get("/products", ...guard, validate({ query: listQuery }), listProductsHandler);
  router.get("/products/similar", ...guard, validate({ query: similarQuery }), similarProductsHandler);
  router.get("/products/:id", ...guard, validate({ params: idParams }), getProductHandler);
  router.post("/products", ...guard, validate({ body: productBody }), createProductHandler);
  router.put("/products/:id", ...guard, validate({ params: idParams, body: productBody }), updateProductHandler);
  router.post(
    "/uploads",
    ...guard,
    express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "5mb" }),
    uploadImageHandler(config.uploadDir),
  );
  return router;
}
