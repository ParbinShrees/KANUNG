import type { PaymentMethod } from "@prisma/client";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { createMovement } from "../repositories/stock.repository.js";
import { inTransaction } from "../repositories/transaction.js";
import { newOrderNumber, snapshotLines } from "./order.service.js";
import { emailLowStock, notifySale } from "./alert.service.js";
import { applyChange } from "./stock.service.js";

export type PosPaymentMethod = Extract<PaymentMethod, "CASH" | "FONEPAY" | "BANK_TRANSFER">;

export interface SaleInput {
  items: { variantId: string; quantity: number }[];
  paymentMethod: PosPaymentMethod;
  customerName?: string;
  customerPhone?: string;
}

/**
 * Records a walk-in sale in one transaction: the order (paid and completed at once), its
 * lines with name/price snapshots, and a SALE stock movement per line. Not enough stock on
 * any line means nothing is saved.
 */
export async function completeSale(cashierId: string, input: SaleInput) {
  const { id } = await inTransaction(async (db) => {
    const { lines, total } = await snapshotLines(db, input.items, false);
    const order = await db.order.create({
      data: {
        orderNumber: await newOrderNumber(db, "POS"),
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
  await notifySale("POS_SALE", id);
  await emailLowStock(input.items.map((item) => item.variantId));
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

