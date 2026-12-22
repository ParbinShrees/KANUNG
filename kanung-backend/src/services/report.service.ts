import { prisma } from "../config/database.js";
import { findLowStock } from "../repositories/stock.repository.js";

// Revenue counts once money is confirmed: in-store sales are paid at once; an online order
// counts once it is delivered (COD) or its bank transfer or Fonepay payment is verified.
const PAID = ["PAID", "VERIFIED"] as const;

export function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
function startOfWeek(): Date {
  const d = startOfToday();
  d.setDate(d.getDate() - d.getDay());
  return d;
}
function startOfMonth(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

type ChannelRow = { channel: "ONLINE" | "IN_STORE"; _sum: { total: number | null }; _count: number };
const shapeChannels = (rows: ChannelRow[]) => {
  const pick = (channel: "ONLINE" | "IN_STORE") => {
    const row = rows.find((r) => r.channel === channel);
    return { total: row?._sum.total ?? 0, count: row?._count ?? 0 };
  };
  return { online: pick("ONLINE"), inStore: pick("IN_STORE") };
};

/**
 * Profit counts only items whose cost was known when sold; `costMissing` says how many items
 * were left out, so the screen never shows a made-up profit.
 */
export async function profitSince(since: Date) {
  const paid = { paymentStatus: { in: [...PAID] }, createdAt: { gte: since } };
  const [items, codes] = await Promise.all([
    prisma.orderItem.findMany({ where: { order: paid }, select: { quantity: true, unitPrice: true, unitCost: true } }),
    prisma.order.aggregate({ where: paid, _sum: { discount: true } }),
  ]);
  let cost = 0;
  let profit = 0;
  let itemsSold = 0;
  let costMissing = 0;
  for (const { quantity, unitPrice, unitCost } of items) {
    itemsSold += quantity;
    if (unitCost === null) costMissing += quantity;
    else {
      cost += quantity * unitCost;
      profit += quantity * (unitPrice - unitCost);
    }
  }
  // Item prices already include sales; discount codes come off the whole order (step 16).
  const discounts = codes._sum.discount ?? 0;
  return { itemsSold, cost, profit: profit - discounts, discounts, costMissing };
}

export async function salesSince(since: Date) {
  const [rows, profit] = await Promise.all([
    prisma.order.groupBy({
      by: ["channel"],
      where: { paymentStatus: { in: [...PAID] }, createdAt: { gte: since } },
      _sum: { total: true },
      _count: true,
    }),
    profitSince(since),
  ]);
  return { ...shapeChannels(rows), ...profit };
}

/** Sales totals for today, this week and this month, online vs in-store. */
export async function salesSummary() {
  const [today, week, month] = await Promise.all([salesSince(startOfToday()), salesSince(startOfWeek()), salesSince(startOfMonth())]);
  return { today, week, month };
}

/** Best-selling products this month, by quantity sold (paid sales only). */
export async function topProducts(limit = 5, since = startOfMonth()) {
  const items = await prisma.orderItem.findMany({
    where: { order: { paymentStatus: { in: [...PAID] }, createdAt: { gte: since } } },
    select: { productCode: true, productName: true, quantity: true, unitPrice: true },
  });
  const byProduct = new Map<string, { productCode: string; productName: string; quantity: number; revenue: number }>();
  for (const item of items) {
    const row = byProduct.get(item.productCode) ?? { productCode: item.productCode, productName: item.productName, quantity: 0, revenue: 0 };
    row.quantity += item.quantity;
    row.revenue += item.quantity * item.unitPrice;
    byProduct.set(item.productCode, row);
  }
  return [...byProduct.values()].sort((a, b) => b.quantity - a.quantity).slice(0, limit);
}

/** Stock at cost, and how many variants are low or out of stock (shared with the stock screen). */
export async function stockPosition() {
  const [variants, low] = await Promise.all([
    prisma.variant.findMany({ where: { product: { status: { not: "ARCHIVED" } } }, select: { stockQuantity: true, costPrice: true } }),
    findLowStock(),
  ]);
  const stockValue = variants.reduce((sum, v) => sum + v.stockQuantity * v.costPrice, 0);
  const outOfStock = low.filter((v) => v.availableQuantity <= 0).length;
  return { stockValue, lowStockCount: low.length, outOfStockCount: outOfStock };
}

/** How many bank transfers and Fonepay payments are waiting for a cashier right now. */
export function pendingVerifications() {
  return prisma.order.count({ where: { channel: "ONLINE", paymentStatus: "AWAITING_VERIFICATION" } });
}

export async function buildReport() {
  const [sales, products, stock, pending] = await Promise.all([salesSummary(), topProducts(), stockPosition(), pendingVerifications()]);
  return { sales, topProducts: products, stock, pendingVerifications: pending };
}
