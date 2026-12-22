import path from "node:path";
import express, { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { AppError } from "../lib/app-error.js";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { currentCustomer } from "./account.routes.js";
import { ACCESS } from "../services/access.js";
import { saveImage } from "../lib/upload.js";
import { proofUrl } from "../lib/storage.js";
import {
  changeOrderStatus,
  decidePayment,
  getCustomerOrder,
  getOrder,
  listOrders,
  listPaymentQueue,
  placeOrder,
  quoteOrder,
  submitPaymentProof,
  type CheckoutInput,
  type OrderAction,
} from "../services/order.service.js";

const text = (max: number, message: string) => z.string().trim().min(1, message).max(max);

const cartItems = z
  .array(z.object({ variantId: z.string().min(1), quantity: z.number().int().min(1).max(20) }))
  .min(1, "Your cart is empty")
  .max(50);
const discountCode = z
  .string()
  .trim()
  .max(40)
  .optional()
  .transform((value) => value || undefined);

const checkoutBody = z.object({
  items: cartItems,
  discountCode,
  customerName: text(100, "Enter your name"),
  customerPhone: z.string().trim().regex(/^\+?[0-9 -]{7,20}$/, "Enter a phone number we can call"),
  customerEmail: z
    .union([z.literal(""), z.email("Enter a valid email or leave it empty").max(200)])
    .optional()
    .transform((value) => value || undefined),
  shippingAddress: text(300, "Enter your delivery address"),
  shippingCity: text(100, "Enter your city"),
  paymentMethod: z.enum(["COD", "BANK_TRANSFER", "FONEPAY"]).default("COD"),
});

const customerOrder = {
  params: z.object({ orderNumber: z.string().trim().max(20) }),
  query: z.object({ phone: z.string().trim().min(1).max(30) }),
};

const STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "COMPLETED", "CANCELLED", "RETURNED"] as const;
const idParams = z.object({ id: z.string().min(1) });
// Cashiers check proofs on Payments; admins and managers see them on the order page.
const PROOF_ROLES = [...new Set([...ACCESS.payments, ...ACCESS.orders])];

export function orderRouter(config: AuthConfig & { proofDir: string }): Router {
  const router = Router();
  // Public: the storefront checkout.
  router.post("/shop/orders", validate({ body: checkoutBody }), async (req: Request, res: Response) => {
    // The account comes only from the customer's own cookie, never from the request body.
    const customer = await currentCustomer(req, config.jwtSecret);
    res.status(201).json(await placeOrder(req.body as CheckoutInput, customer?.id));
  });
  // Public: prices, sale prices and the code's discount, all worked out here (step 16).
  router.post("/shop/quote", validate({ body: z.object({ items: cartItems, discountCode }) }), async (req: Request, res: Response) => {
    const { items, discountCode: code } = req.body as { items: CheckoutInput["items"]; discountCode?: string };
    res.json(await quoteOrder(items, code));
  });
  router.get("/shop/orders/:orderNumber", validate(customerOrder), async (_req: Request, res: Response) => {
    const { orderNumber } = res.locals.params as { orderNumber: string };
    res.json(await getCustomerOrder(orderNumber, (res.locals.query as { phone: string }).phone));
  });
  // The transfer screenshot is the raw body; phone and reference ride in the query string.
  router.post(
    "/shop/orders/:orderNumber/proof",
    express.raw({ type: "image/*", limit: "5mb" }),
    validate({ params: customerOrder.params, query: customerOrder.query.extend({ reference: z.string().trim().min(1, "Enter the transaction reference").max(100) }) }),
    async (req: Request, res: Response) => {
      const { orderNumber } = res.locals.params as { orderNumber: string };
      const { phone, reference } = res.locals.query as { phone: string; reference: string };
      await getCustomerOrder(orderNumber, phone); // check the order before writing a file
      // Proofs show bank details, so they go to a folder that is not served publicly.
      const imageUrl = await saveImage(config.proofDir, req, "/api/proofs");
      res.status(201).json(await submitPaymentProof({ orderNumber, phone, reference, imageUrl }));
    },
  );
  router.get(
    "/proofs/:file",
    requireAuth(config),
    requireRole(...PROOF_ROLES),
    validate({ params: z.object({ file: z.string().regex(/^[\w-]+\.(jpg|png|webp)$/) }) }),
    (_req: Request, res: Response, next: NextFunction) => {
      res.set("Cache-Control", "private, no-store");
      // On Cloudinary (free hosting), send staff to a signed address for the private file.
      const signed = proofUrl((res.locals.params as { file: string }).file);
      if (signed) return res.redirect(302, signed);
      res.sendFile((res.locals.params as { file: string }).file, { root: path.resolve(config.proofDir) }, (err) => {
        if (err) next(new AppError(404, "NOT_FOUND", "Proof not found."));
      });
    },
  );

  router.use("/payments", requireAuth(config), requireRole(...ACCESS.payments));
  router.get("/payments", async (_req: Request, res: Response) => {
    res.json({ items: await listPaymentQueue() });
  });
  router.post(
    "/payments/:id",
    validate({ params: idParams, body: z.object({ decision: z.enum(["approve", "reject"]), reason: z.string().trim().max(200).optional() }) }),
    async (req: Request, res: Response) => {
      const { decision, reason } = req.body as { decision: "approve" | "reject"; reason?: string };
      res.json(await decidePayment((res.locals.params as { id: string }).id, decision, res.locals.user.id, reason || undefined));
    },
  );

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
    validate({ params: idParams, body: z.object({ action: z.enum(["confirm", "pack", "ship", "deliver", "cancel"]) }) }),
    async (req: Request, res: Response) => {
      const { id } = res.locals.params as { id: string };
      res.json(await changeOrderStatus(id, (req.body as { action: OrderAction }).action, res.locals.user.id));
    },
  );
  return router;
}
