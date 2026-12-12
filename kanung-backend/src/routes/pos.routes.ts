import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { searchVariants } from "../repositories/stock.repository.js";
import { ACCESS } from "../services/access.js";
import { completeSale, getSale, type SaleInput } from "../services/pos.service.js";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined);

const saleBody = z.object({
  items: z
    .array(z.object({ variantId: z.string().min(1), quantity: z.number().int().min(1).max(1000) }))
    .min(1, "Add at least one item")
    .max(100),
  // shortcut: all four in-store methods are allowed; switches in store settings come with the settings screen.
  paymentMethod: z.enum(["CASH", "CARD", "WALLET", "BANK_TRANSFER"]),
  customerName: optionalText(100),
  customerPhone: optionalText(30),
});

export function posRouter(config: AuthConfig): Router {
  const router = Router();
  router.use("/pos", requireAuth(config), requireRole(...ACCESS.pos));
  router.get("/pos/variants", validate({ query: z.object({ search: z.string().trim().min(1).max(100) }) }), async (_req: Request, res: Response) => {
    res.json({ items: await searchVariants((res.locals.query as { search: string }).search) });
  });
  router.post("/pos/sales", validate({ body: saleBody }), async (req: Request, res: Response) => {
    res.status(201).json(await completeSale(res.locals.user.id, req.body as SaleInput));
  });
  router.get("/pos/sales/:id", validate({ params: z.object({ id: z.string().min(1) }) }), async (_req: Request, res: Response) => {
    res.json(await getSale((res.locals.params as { id: string }).id));
  });
  return router;
}
