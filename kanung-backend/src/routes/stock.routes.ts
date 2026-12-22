import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { findLowStock, recentMovements, searchVariants } from "../repositories/stock.repository.js";
import { ACCESS } from "../services/access.js";
import { recordStockIn, recordStockInMany, recordStockOut } from "../services/stock.service.js";

// Stock screen: find a variant, record stock in or out, see recent movements and low stock.

const searchQuery = z.object({ search: z.string().trim().min(1).max(100) });
const movementsQuery = z.object({ variantId: z.string().min(1).optional() });
const movementBody = z.discriminatedUnion("direction", [
  z.object({ direction: z.literal("IN"), reason: z.enum(["PURCHASE", "DELIVERY", "RETURN"]), variantId: z.string().min(1), quantity: z.number().int().min(1).max(100_000), note: z.string().trim().max(300).optional() }),
  z.object({ direction: z.literal("OUT"), reason: z.enum(["DAMAGE"]), variantId: z.string().min(1), quantity: z.number().int().min(1).max(100_000), note: z.string().trim().max(300).optional() }),
]);
// Same rules as one IN movement, for several sizes and colours of a product at once.
const batchBody = z.object({
  reason: z.enum(["PURCHASE", "DELIVERY", "RETURN"]),
  note: z.string().trim().max(300).optional(),
  items: z
    .array(z.object({ variantId: z.string().min(1), quantity: z.number().int().min(1).max(100_000) }))
    .min(1)
    .max(200)
    .refine((items) => new Set(items.map((item) => item.variantId)).size === items.length, "Each size and colour once"),
});

export function stockRouter(config: AuthConfig): Router {
  const router = Router();
  router.use("/stock", requireAuth(config), requireRole(...ACCESS.stockMove));
  router.get("/stock/variants", validate({ query: searchQuery }), async (_req: Request, res: Response) => {
    res.json({ items: await searchVariants((res.locals.query as { search: string }).search) });
  });
  router.get("/stock/low", async (_req: Request, res: Response) => {
    res.json({ items: await findLowStock() });
  });
  router.get("/stock/movements", validate({ query: movementsQuery }), async (_req: Request, res: Response) => {
    res.json({ items: await recentMovements((res.locals.query as { variantId?: string }).variantId) });
  });
  router.post("/stock/movements", validate({ body: movementBody }), async (req: Request, res: Response) => {
    const { direction, reason, variantId, quantity, note } = req.body as z.infer<typeof movementBody>;
    const input = { variantId, quantity, note: note || undefined, userId: res.locals.user.id as string };
    const movement = direction === "IN" ? await recordStockIn({ ...input, reason }) : await recordStockOut({ ...input, reason });
    res.status(201).json(movement);
  });
  router.post("/stock/movements/batch", validate({ body: batchBody }), async (req: Request, res: Response) => {
    const { reason, note, items } = req.body as z.infer<typeof batchBody>;
    const variants = await recordStockInMany({ items, reason, note: note || undefined, userId: res.locals.user.id as string });
    res.status(201).json({ variants });
  });
  return router;
}
