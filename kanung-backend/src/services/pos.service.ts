import type { PaymentMethod } from "@prisma/client";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { createMovement } from "../repositories/stock.repository.js";
import { inTransaction } from "../repositories/transaction.js";
import { applyChange } from "./stock.service.js";

export type PosPaymentMethod = Extract<PaymentMethod, "CASH" | "CARD" | "WALLET" | "BANK_TRANSFER">;

export interface SaleInput {
  items: { variantId: string; quantity: number }[];
  paymentMethod: PosPaymentMethod;
  customerName?: string;
  customerPhone?: string;
}

/** POS-000041 -> POS-000042. */
export function nextSaleNumber(last: string | null): string {
  const number = last ? Number(last.slice(4)) + 1 : 1;
  return `POS-${String(number).padStart(6, "0")}`;
}

/**
 * Records a walk-in sale in one transaction: the order (paid and completed at once), its
 * lines with name/price snapshots, and a SALE stock movement per line. Not enough stock on
 * any line means nothing is saved.
 */
export async function completeSale(cashierId: string, input: SaleInput) {
  // The same item scanned twice becomes one line.
  const quantities = new Map<string, number>();
  for (const { variantId, quantity } of input.items) quantities.set(variantId, (quantities.get(variantId) ?? 0) + quantity);

  const { id } = await inTransaction(async (db) => {
    const variants = await db.variant.findMany({
      where: { id: { in: [...quantities.keys()] }, product: { status: { not: "ARCHIVED" } } },
      select: { id: true, sku: true, size: true, color: true, price: true, product: { select: { name: true, productCode: true, basePrice: true } } },
    });
    if (variants.length !== quantities.size) throw new AppError(400, "VALIDATION_ERROR", "An item in this sale is no longer for sale.");

    const lines = variants.map((v) => ({
      variantId: v.id,
      productName: v.product.name,
      productCode: v.product.productCode,
      sku: v.sku,
      size: v.size,
      color: v.color,
      quantity: quantities.get(v.id)!,
      unitPrice: v.price ?? v.product.basePrice,
    }));
    const total = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

    const last = await db.order.findFirst({ where: { orderNumber: { startsWith: "POS-" } }, orderBy: { orderNumber: "desc" }, select: { orderNumber: true } });
    // shortcut: two tills finishing at the same instant can pick the same number; the unique index refuses one. Fine for one shop.
    const order = await db.order.create({
      data: {
        orderNumber: nextSaleNumber(last?.orderNumber ?? null),
        channel: "IN_STORE",
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        paymentMethod: input.paymentMethod,
        paymentStatus: "PAID",
        orderStatus: "COMPLETED",
        subtotal: total,
        total,
        cashierId,
        items: { create: lines },
      },
      select: { id: true },
    });
    for (const line of lines) {
      await applyChange(db, line.variantId, { stock: -line.quantity, available: -line.quantity }, { minAvailable: line.quantity });
      await createMovement(db, { variantId: line.variantId, type: "OUT", reason: "SALE", quantity: -line.quantity, userId: cashierId, refOrderId: order.id });
    }
    return order;
  });
  return getSale(id);
}

export async function getSale(id: string) {
  const [order, settings] = await Promise.all([
    prisma.order
      .findFirst({
        where: { id, channel: "IN_STORE" },
        select: {
          id: true,
          orderNumber: true,
          paymentMethod: true,
          customerName: true,
          customerPhone: true,
          subtotal: true,
          discount: true,
          total: true,
          createdAt: true,
          cashier: { select: { name: true } },
          items: { select: { productName: true, productCode: true, sku: true, size: true, color: true, quantity: true, unitPrice: true } },
        },
      })
      .catch(() => null),
    prisma.siteSettings.findUnique({ where: { key: "default" }, select: { storeName: true, address: true, contactPhone: true } }),
  ]);
  if (!order) throw new AppError(404, "NOT_FOUND", "Sale not found.");
  return { ...order, store: settings ?? { storeName: "KANUNG", address: null, contactPhone: null } };
}

