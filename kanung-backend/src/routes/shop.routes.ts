import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../lib/app-error.js";
import { validate } from "../middleware/validate.js";
import { findShopProduct, listShopCategories, listShopProducts } from "../repositories/shop.repository.js";

// Public storefront API: no sign-in, read only.

const listQuery = z.object({
  category: z.string().trim().max(100).optional(),
  search: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => value || undefined),
  limit: z.coerce.number().int().min(1).max(100).default(48),
});
const slugParams = z.object({ slug: z.string().min(1).max(200) });

export function shopRouter(): Router {
  const router = Router();
  router.get("/shop/categories", async (_req: Request, res: Response) => {
    res.json({ items: await listShopCategories() });
  });
  router.get("/shop/products", validate({ query: listQuery }), async (_req: Request, res: Response) => {
    res.json({ items: await listShopProducts(res.locals.query as z.infer<typeof listQuery>) });
  });
  router.get("/shop/products/:slug", validate({ params: slugParams }), async (_req: Request, res: Response) => {
    const product = await findShopProduct((res.locals.params as { slug: string }).slug);
    if (!product) throw new AppError(404, "NOT_FOUND", "This product is not available.");
    res.json(product);
  });
  return router;
}
