import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ACCESS } from "../services/access.js";
import { changeOrderStatus, getOrder, listOrders, placeOrder, type CheckoutInput, type OrderAction } from "../services/order.service.js";

const text = (max: number, message: string) => z.string().trim().min(1, message).max(max);

const checkoutBody = z.object({
  items: z
    .array(z.object({ variantId: z.string().min(1), quantity: z.number().int().min(1).max(20) }))
    .min(1, "Your cart is empty")
    .max(50),
  customerName: text(100, "Enter your name"),
  customerPhone: z.string().trim().regex(/^\+?[0-9 -]{7,20}$/, "Enter a phone number we can call"),
  customerEmail: z
    .union([z.literal(""), z.email("Enter a valid email or leave it empty").max(200)])
    .optional()
    .transform((value) => value || undefined),
  shippingAddress: text(300, "Enter your delivery address"),
  shippingCity: text(100, "Enter your city"),
});

const STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "COMPLETED", "CANCELLED", "RETURNED"] as const;
const idParams = z.object({ id: z.string().min(1) });

export function orderRouter(config: AuthConfig): Router {
  const router = Router();
  // Public: the storefront checkout.
  router.post("/shop/orders", validate({ body: checkoutBody }), async (req: Request, res: Response) => {
    res.status(201).json(await placeOrder(req.body as CheckoutInput));
  });

  router.use("/orders", requireAuth(config), requireRole(...ACCESS.orders));
  router.get(
    "/orders",
    validate({ query: z.object({ status: z.enum(STATUSES).optional(), search: z.string().trim().max(100).optional() }) }),
    async (_req: Request, res: Response) => {
      res.json({ items: await listOrders(res.locals.query as { status?: (typeof STATUSES)[number]; search?: string }) });
    },
  );
  router.get("/orders/:id", validate({ params: idParams }), async (_req: Request, res: Response) => {
    res.json(await getOrder((res.locals.params as { id: string }).id));
  });
  router.post(
    "/orders/:id/status",
    validate({ params: idParams, body: z.object({ action: z.enum(["confirm", "ship", "deliver", "cancel"]) }) }),
    async (req: Request, res: Response) => {
      const { id } = res.locals.params as { id: string };
      res.json(await changeOrderStatus(id, (req.body as { action: OrderAction }).action, res.locals.user.id));
    },
  );
  return router;
}
