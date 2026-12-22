import express, { Router } from "express";
import { z } from "zod";
import {
  addCategoryHandler,
  addProductPhotoHandler,
  checkCodesHandler,
  createProductHandler,
  getProductHandler,
  importProductHandler,
  listCategoriesHandler,
  listProductsHandler,
  missingPhotoPrintsHandler,
  publishHandler,
  savePhotoPrintHandler,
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
// A cut-out is a WebP (PNG from Safari) the admin's browser made and uploaded here: in /uploads, or on Cloudinary on free hosting (lib/storage.ts).
const cutoutUrl = z
  .string()
  .regex(/^(\/uploads\/[\w-]+|https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/[\w/.-]+)\.(webp|png)$/, "Upload the photo again");
const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
// A photo's fingerprint for "Find by photo" (step 25): 768 numbers of one byte each, as base64.
const photoVector = z.string().regex(/^[A-Za-z0-9+/]{1024}$/, "Not a photo fingerprint");
const productImage = z.union([
  imageUrl.transform((url) => ({ url, cutoutUrl: null, color: null, useCutout: true })),
  z.object({
    url: imageUrl,
    cutoutUrl: cutoutUrl.nullable().default(null),
    color: hexColor.nullable().default(null),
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
    .array(
      z.object({
        size: text(20),
        color: text(30),
        openingStock: z.number().int().min(0).max(100_000).default(0),
        lowStockThreshold: z.number().int().min(0).max(100_000).optional(), // admins and managers, on the product page
      }),
    )
    .min(1, "Add at least one size and colour")
    .max(200),
});

const paisa = z.number().int().min(0).max(100_000_000);
// One item of a bulk import. The browser has already checked the sheet; this is the check that counts.
const importBody = productBody.omit({ status: true, images: true }).extend({
  // KAN- is kept for the codes this system makes itself.
  code: z.string().trim().toUpperCase().regex(/^(?!KAN-)[A-Z0-9][A-Z0-9._-]{0,29}$/, "Use letters, numbers, - . or _ (not starting with KAN-)"),
  variants: z
    .array(
      z.object({
        size: text(20),
        color: text(30),
        openingStock: z.number().int().min(0).max(100_000).default(0),
        price: paisa.positive().optional(),
        costPrice: paisa.optional(),
        lowStockThreshold: z.number().int().min(0).max(100_000).optional(),
      }),
    )
    .min(1)
    .max(200),
});

const idParams = z.object({ id: z.string().min(1) });
const listQuery = z.object({
  search: optionalText(100),
  drafts: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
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
  router.post("/categories", ...guard, validate({ body: z.object({ name: text(60), parentId: text(64).optional() }) }), addCategoryHandler);
  router.post("/products/import/check", ...guard, validate({ body: z.object({ codes: z.array(text(200)).max(1000) }) }), checkCodesHandler);
  router.post("/products/import", ...guard, validate({ body: importBody }), importProductHandler);
  router.post("/products/publish", ...guard, validate({ body: z.object({ ids: z.array(text(64)).min(1).max(500) }) }), publishHandler);
  router.post("/products/photoprints", ...guard, validate({ body: z.object({ url: imageUrl.max(191), vector: photoVector }) }), savePhotoPrintHandler);
  router.get("/products/photoprints/missing", ...guard, missingPhotoPrintsHandler);
  router.get("/products", ...guard, validate({ query: listQuery }), listProductsHandler);
  router.get("/products/similar", ...guard, validate({ query: similarQuery }), similarProductsHandler);
  router.get("/products/:id", ...guard, validate({ params: idParams }), getProductHandler);
  router.post("/products", ...guard, validate({ body: productBody }), createProductHandler);
  router.put("/products/:id", ...guard, validate({ params: idParams, body: productBody }), updateProductHandler);
  const photoBody = express.raw({ type: ["image/jpeg", "image/png", "image/webp"], limit: "5mb" });
  router.post(
    "/products/:id/photos",
    ...guard,
    photoBody,
    validate({
      params: idParams,
      query: z
        .object({ position: z.coerce.number().int().min(0).max(11), cutoutUrl: cutoutUrl.optional(), color: hexColor.optional(), vector: photoVector.optional() })
        .refine((q) => !q.cutoutUrl === !q.color, "Send the cut-out and its colour together"),
    }),
    addProductPhotoHandler(config.uploadDir),
  );
  router.post(
    "/uploads",
    ...guard,
    photoBody,
    uploadImageHandler(config.uploadDir),
  );
  return router;
}
