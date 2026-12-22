import type { DiscountKind } from "@prisma/client";
import { AppError } from "../lib/app-error.js";
import { rupees } from "../lib/email-html.js";
import type { Db } from "../repositories/transaction.js";

// Step 16: every discount is worked out here, on the server. The browser only shows the result.

export interface Off {
  kind: DiscountKind;
  value: number; // percent, or paisa
}

/** What `off` takes from `amount` (paisa): a percent is rounded to whole rupees, and never more than the amount itself. */
export function amountOff(amount: number, { kind, value }: Off): number {
  return Math.min(amount, kind === "PERCENT" ? Math.round((amount * value) / 100 / 100) * 100 : value);
}

/** The day "2026-10-01" in Nepal starts at 00:00 Nepal time; an end day runs to the start of the next day. */
export function nepalDay(day: string, end = false): Date {
  const start = new Date(`${day}T00:00:00+05:45`);
  return end ? new Date(start.getTime() + 24 * 60 * 60 * 1000) : start;
}

export interface RunningSale extends Off {
  productIds: Set<string>;
  categoryIds: Set<string>;
}

/** Sales that are on and running now, with what they cover. */
export async function runningSales(db: Db, now = new Date()): Promise<RunningSale[]> {
  const rows = await db.sale.findMany({
    where: { active: true, startsAt: { lte: now }, endsAt: { gt: now } },
    select: { kind: true, value: true, products: { select: { id: true } }, categories: { select: { id: true } } },
  });
  return rows.map((s) => ({ kind: s.kind, value: s.value, productIds: new Set(s.products.map((p) => p.id)), categoryIds: new Set(s.categories.map((c) => c.id)) }));
}

export interface Priced {
  id: string;
  categoryId: string;
  category?: { parentId: string | null } | null;
}

/**
 * The price after the best sale that covers this product (by itself, its category, or the category's main group),
 * and the price before it; `oldPrice` is null when no sale applies.
 */
export function salePrice(price: number, product: Priced, sales: RunningSale[]) {
  const groups = [product.categoryId, product.category?.parentId].filter((id): id is string => !!id);
  let best = 0;
  for (const sale of sales) {
    if (sale.productIds.has(product.id) || groups.some((id) => sale.categoryIds.has(id))) best = Math.max(best, amountOff(price, sale));
  }
  return { price: price - best, oldPrice: best > 0 ? price : null };
}

/** Select this with a product to price it with `salePrice`. */
export const pricedProduct = { id: true, categoryId: true, category: { select: { parentId: true } } } as const;

/**
 * Checks a code against an order of `subtotal` paisa and gives its discount. Throws 400 with a message for the customer
 * when it cannot be used. `count` (inside the order's transaction) also takes one use, or refuses when the last one is gone.
 */
export async function applyCode(db: Db, typed: string, subtotal: number, { count = false, now = new Date() } = {}) {
  const code = typed.trim().toUpperCase();
  const found = await db.discountCode.findUnique({ where: { code } });
  const refuse = (message: string, details: Record<string, number> | null = null) => {
    throw new AppError(400, "DISCOUNT_CODE", message, details);
  };
  if (!found || !found.active) return refuse("This code does not exist.");
  if (found.startsAt > now) return refuse("This code cannot be used yet.");
  if (found.endsAt <= now) return refuse("This code has ended.");
  if (found.maxUses !== null && found.usedCount >= found.maxUses) return refuse("This code has been used up.");
  if (subtotal < found.minOrder) return refuse(`This code needs an order of at least ${rupees(found.minOrder)}.`, { minOrder: found.minOrder });
  if (count) {
    // Only counts while a use is left, so two orders cannot both take the last one.
    const taken = await db.discountCode.updateMany({
      where: { id: found.id, ...(found.maxUses !== null && { usedCount: { lt: found.maxUses } }) },
      data: { usedCount: { increment: 1 } },
    });
    if (taken.count === 0) refuse("This code has been used up.");
  }
  return { code, discount: amountOff(subtotal, found) };
}
