import { Prisma } from "@prisma/client";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ACCESS } from "../services/access.js";
import { nepalDay } from "../services/discount.service.js";

// Back office: discount codes and sales (step 16), for those who look after products.

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");
const offer = {
  kind: z.enum(["PERCENT", "AMOUNT"]),
  value: z.number().int().min(1),
  startsOn: day,
  endsOn: day,
  active: z.boolean().default(true),
};
// A percent is 1 to 90; an amount is at least Rs 1. The end day may be the start day, not before it.
const checked = <T extends { kind: "PERCENT" | "AMOUNT"; value: number; startsOn: string; endsOn: string }>(schema: z.ZodType<T>) =>
  schema
    .refine((o) => (o.kind === "PERCENT" ? o.value <= 90 : o.value >= 100 && o.value <= 100_000_000), { message: "Enter 1 to 90 percent, or at least Rs 1", path: ["value"] })
    .refine((o) => o.endsOn >= o.startsOn, { message: "The end date is before the start date", path: ["endsOn"] });

const codeBody = checked(
  z.object({
    ...offer,
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,30}$/, "Use 3 to 30 letters, numbers, - or _"),
    minOrder: z.number().int().min(0).max(100_000_000).default(0),
    maxUses: z.number().int().min(1).max(1_000_000).nullable().default(null),
  }),
);
const saleBody = checked(
  z.object({
    ...offer,
    name: z.string().trim().min(1, "Enter a name").max(100),
    productIds: z.array(z.string().min(1)).max(500).default([]),
    categoryIds: z.array(z.string().min(1)).max(100).default([]),
  }),
).refine((s) => s.productIds.length + s.categoryIds.length > 0, { message: "Choose at least one product or category", path: ["productIds"] });

const idParams = z.object({ id: z.string().min(1) });
const dates = (o: { startsOn: string; endsOn: string }) => ({ startsAt: nepalDay(o.startsOn), endsAt: nepalDay(o.endsOn, true) });
const ids = (list: string[]) => list.map((id) => ({ id }));

/** A repeated code is a 409; an unknown product or category (the link table refuses it) is a 400. */
async function saving<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new AppError(409, "CONFLICT", "This code already exists.");
    if (err instanceof Prisma.PrismaClientKnownRequestError && (err.code === "P2025" || err.code === "P2018")) throw new AppError(400, "VALIDATION_ERROR", "A chosen product or category no longer exists.");
    throw err;
  }
}

export function discountRouter(config: AuthConfig): Router {
  const router = Router();
  router.use("/discounts", requireAuth(config), requireRole(...ACCESS.products));

  router.get("/discounts", async (_req: Request, res: Response) => {
    const [codes, sales] = await Promise.all([
      prisma.discountCode.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.sale.findMany({
        orderBy: { createdAt: "desc" },
        include: { products: { select: { id: true, name: true, productCode: true } }, categories: { select: { id: true, name: true } } },
      }),
    ]);
    res.json({ codes, sales });
  });

  router.post("/discounts/codes", validate({ body: codeBody }), async (req: Request, res: Response) => {
    const { startsOn, endsOn, ...data } = req.body as z.infer<typeof codeBody>;
    res.status(201).json(await saving(prisma.discountCode.create({ data: { ...data, ...dates({ startsOn, endsOn }) } })));
  });
  router.put("/discounts/codes/:id", validate({ params: idParams, body: codeBody }), async (req: Request, res: Response) => {
    const { startsOn, endsOn, ...data } = req.body as z.infer<typeof codeBody>;
    const { id } = res.locals.params as { id: string };
    res.json(await saving(prisma.discountCode.update({ where: { id }, data: { ...data, ...dates({ startsOn, endsOn }) } })));
  });

  router.post("/discounts/sales", validate({ body: saleBody }), async (req: Request, res: Response) => {
    const { startsOn, endsOn, productIds, categoryIds, ...data } = req.body as z.infer<typeof saleBody>;
    const sale = { ...data, ...dates({ startsOn, endsOn }), products: { connect: ids(productIds) }, categories: { connect: ids(categoryIds) } };
    res.status(201).json(await saving(prisma.sale.create({ data: sale })));
  });
  router.put("/discounts/sales/:id", validate({ params: idParams, body: saleBody }), async (req: Request, res: Response) => {
    const { startsOn, endsOn, productIds, categoryIds, ...data } = req.body as z.infer<typeof saleBody>;
    const { id } = res.locals.params as { id: string };
    const sale = { ...data, ...dates({ startsOn, endsOn }), products: { set: ids(productIds) }, categories: { set: ids(categoryIds) } };
    res.json(await saving(prisma.sale.update({ where: { id }, data: sale })));
  });
  return router;
}
