import type { OrderStatus, PaymentMethod, Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { findOrdersWithExpiredReservations } from "../repositories/stock.repository.js";
import { inTransaction, type Db } from "../repositories/transaction.js";
import { emailCustomerStep, emailLowStock, notifySale } from "./alert.service.js";
import { applyCode, pricedProduct, runningSales, salePrice } from "./discount.service.js";
import { commitReservations, holdStock, releaseReservations } from "./stock.service.js";

type Items = { variantId: string; quantity: number }[];

/** ORD-000041 -> ORD-000042 (and POS- the same way). */
export function nextOrderNumber(prefix: "ORD" | "POS", last: string | null): string {
  const number = last ? Number(last.slice(prefix.length + 1)) + 1 : 1;
  return `${prefix}-${String(number).padStart(6, "0")}`;
}

export async function newOrderNumber(db: Db, prefix: "ORD" | "POS") {
  const last = await db.order.findFirst({ where: { orderNumber: { startsWith: `${prefix}-` } }, orderBy: { orderNumber: "desc" }, select: { orderNumber: true } });
  // shortcut: two orders at the same instant can pick the same number; the unique index refuses one. Fine for one shop.
  return nextOrderNumber(prefix, last?.orderNumber ?? null);
}

/**
 * Turns cart lines into order lines with name and price snapshots. The same item twice
 * becomes one line. Throws 400 when an item is gone or (online) not on the website.
 * Prices include any running sale (step 16); `oldPrices` has the price before it, or null.
 */
export async function snapshotLines(db: Db, items: Items, onlineOnly: boolean) {
  const quantities = new Map<string, number>();
  for (const { variantId, quantity } of items) quantities.set(variantId, (quantities.get(variantId) ?? 0) + quantity);
  const variants = await db.variant.findMany({
    where: { id: { in: [...quantities.keys()] }, product: { status: onlineOnly ? "ACTIVE" : { not: "ARCHIVED" } } },
    select: { id: true, sku: true, size: true, color: true, price: true, costPrice: true, product: { select: { name: true, productCode: true, basePrice: true, ...pricedProduct } } },
  });
  const sales = await runningSales(db);
  const oldPrices: Record<string, number | null> = {};
  if (variants.length !== quantities.size) throw new AppError(400, "VALIDATION_ERROR", "An item in this order is no longer for sale.");
  const lines = variants.map((v) => {
    const { price, oldPrice } = salePrice(v.price ?? v.product.basePrice, v.product, sales);
    oldPrices[v.id] = oldPrice;
    return {
    variantId: v.id,
    productName: v.product.name,
    productCode: v.product.productCode,
    sku: v.sku,
    size: v.size,
    color: v.color,
    quantity: quantities.get(v.id)!,
    unitPrice: price,
    unitCost: v.costPrice > 0 ? v.costPrice : null,
    };
  });
  return { lines, oldPrices, total: lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0) };
}

export interface CheckoutInput {
  items: Items;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  shippingCity: string;
  paymentMethod: "COD" | "BANK_TRANSFER" | "FONEPAY";
  discountCode?: string;
}

/** Paid outside the shop: the customer sends a screenshot and a cashier checks the money before the order is confirmed. */
const needsProof = (method: PaymentMethod) => method === "BANK_TRANSFER" || method === "FONEPAY";

/** Places an online order (cash on delivery, bank transfer or Fonepay): the order and the stock hold, all or nothing. */
export async function placeOrder(input: CheckoutInput, customerId?: string) {
  const { items, discountCode: typed, ...customer } = input;
  const placed = await inTransaction(async (db) => {
    if (input.paymentMethod === "FONEPAY" && !(await db.siteSettings.findFirst({ where: { key: "default", fonepayQrUrl: { not: null } } }))) {
      throw new AppError(409, "CONFLICT", "Fonepay is not available right now. Please choose another way to pay.");
    }
    const { lines, total } = await snapshotLines(db, items, true);
    // Checked and counted here, in the order's own transaction, whatever the checkout page showed.
    const code = typed ? await applyCode(db, typed, total, { count: true }) : null;
    const discount = code?.discount ?? 0;
    const order = await db.order.create({
      data: { ...customer, customerId, orderNumber: await newOrderNumber(db, "ORD"), channel: "ONLINE", subtotal: total, discount, discountCode: code?.code, total: total - discount, items: { create: lines } },
      select: { id: true, orderNumber: true, total: true, paymentMethod: true },
    });
    await holdStock(db, order.id, lines);
    return order;
  });
  await notifySale("ORDER_PLACED", placed.id);
  await emailLowStock(items.map((item) => item.variantId)); // the hold takes them out of what can be sold
  return placed;
}

/** What checkout shows before the order is placed: the server's prices, and the code's discount or why it cannot be used. */
export async function quoteOrder(items: Items, typed?: string) {
  const { lines, oldPrices, total } = await snapshotLines(prisma, items, true);
  let code: { code: string; discount: number } | null = null;
  let codeError: string | null = null;
  let codeMinOrder: number | null = null;
  if (typed) {
    try {
      code = await applyCode(prisma, typed, total);
    } catch (err) {
      if (!(err instanceof AppError && err.code === "DISCOUNT_CODE")) throw err;
      codeError = err.message;
      codeMinOrder = (err.details as { minOrder?: number } | null)?.minOrder ?? null;
    }
  }
  const discount = code?.discount ?? 0;
  return {
    lines: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity, unitPrice: l.unitPrice, oldPrice: oldPrices[l.variantId] })),
    subtotal: total,
    discount,
    total: total - discount,
    code: code?.code ?? null,
    codeError,
    codeMinOrder,
  };
}

// When each step happened; empty on orders from before step 17.
const stepTimes = { confirmedAt: true, packedAt: true, shippedAt: true, deliveredAt: true, cancelledAt: true } as const;

const orderDetail = {
  id: true,
  orderNumber: true,
  channel: true,
  customerName: true,
  customerPhone: true,
  customerEmail: true,
  shippingAddress: true,
  shippingCity: true,
  paymentMethod: true,
  paymentStatus: true,
  orderStatus: true,
  subtotal: true,
  discount: true,
  discountCode: true,
  total: true,
  createdAt: true,
  updatedAt: true,
  ...stepTimes,
  cashier: { select: { name: true } },
  paymentProofs: { orderBy: { uploadedAt: "desc" }, select: { id: true, imageUrl: true, bankReference: true, amount: true, uploadedAt: true, verifiedAt: true, rejectionReason: true, verifiedBy: { select: { name: true } } } },
  items: { select: { id: true, productName: true, productCode: true, sku: true, size: true, color: true, quantity: true, unitPrice: true } },
} satisfies Prisma.OrderSelect;

export async function listOrders(filter: { status?: OrderStatus; search?: string }) {
  const where: Prisma.OrderWhereInput = { channel: "ONLINE", orderStatus: filter.status };
  if (filter.search) {
    where.OR = [
      { orderNumber: { contains: filter.search } },
      { customerName: { contains: filter.search } },
      { customerPhone: { contains: filter.search } },
    ];
  }
  // shortcut: newest 100 only, no paging; add paging when a shop has that many open orders.
  return prisma.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, orderNumber: true, customerName: true, customerPhone: true, shippingCity: true, paymentMethod: true, paymentStatus: true, orderStatus: true, packedAt: true, total: true, createdAt: true },
  });
}

export async function getOrder(id: string) {
  const order = await prisma.order.findUnique({ where: { id }, select: orderDetail }).catch(() => null);
  if (!order) throw new AppError(404, "NOT_FOUND", "Order not found.");
  return order;
}

export type OrderAction = "confirm" | "pack" | "ship" | "deliver" | "cancel";

// Which status each action needs first, what it leads to, and which time it records.
// Packed is not a status of its own: a confirmed order with packedAt (adding an enum value would change the column).
const STEPS: Record<OrderAction, { from: OrderStatus; to: OrderStatus; at: keyof typeof stepTimes }> = {
  confirm: { from: "PENDING", to: "CONFIRMED", at: "confirmedAt" },
  pack: { from: "CONFIRMED", to: "CONFIRMED", at: "packedAt" },
  ship: { from: "CONFIRMED", to: "SHIPPED", at: "shippedAt" },
  deliver: { from: "SHIPPED", to: "DELIVERED", at: "deliveredAt" },
  // shortcut: only a pending order can be cancelled; cancelling after confirm (putting stock back) comes with returns.
  cancel: { from: "PENDING", to: "CANCELLED", at: "cancelledAt" },
};

/**
 * Moves an online order one step. Confirm takes the held stock out (SALE); cancel gives it
 * back; deliver records the cash as collected for COD.
 */
export async function changeOrderStatus(id: string, action: OrderAction, userId: string) {
  const order = await getOrder(id);
  const { from, to, at } = STEPS[action];
  if (order.channel !== "ONLINE" || order.orderStatus !== from) {
    throw new AppError(409, "CONFLICT", `This order is ${order.orderStatus.toLowerCase()}, so it cannot be changed that way. Reload to see its status.`);
  }
  if (action === "confirm" && needsProof(order.paymentMethod)) {
    throw new AppError(409, "CONFLICT", "This order is confirmed when its payment is verified under Payments.");
  }
  if (action === "pack" && order.packedAt) throw new AppError(409, "CONFLICT", "This order is already packed. Reload to see its status.");
  if (action === "ship" && !order.packedAt) throw new AppError(409, "CONFLICT", "Mark this order as packed before it is shipped.");
  if (action === "confirm") await commitReservations({ orderId: id, userId });
  if (action === "cancel") await releaseReservations(id);
  const data: Prisma.OrderUpdateManyMutationInput = { orderStatus: to, [at]: new Date() };
  if (action === "deliver" && order.paymentMethod === "COD") data.paymentStatus = "PAID";
  const moved = await prisma.order.updateMany({ where: { id, orderStatus: from, ...(action === "pack" && { packedAt: null }) }, data });
  if (moved.count > 0 && data.paymentStatus === "PAID") await notifySale("COD_PAID", id);
  if (moved.count > 0) await emailCustomerStep(id);
  return getOrder(id);
}

// ---- Customer side: order page and payment proof ----

const digits = (phone: string) => phone.replace(/\D/g, "");

/** The order a customer may see: order number plus the phone used at checkout. */
async function findCustomerOrder(orderNumber: string, phone: string) {
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    select: { id: true, orderNumber: true, channel: true, customerPhone: true, paymentMethod: true, paymentStatus: true, orderStatus: true, subtotal: true, discount: true, discountCode: true, total: true, createdAt: true, ...stepTimes },
  });
  if (!order || order.channel !== "ONLINE" || !order.customerPhone || digits(order.customerPhone) !== digits(phone)) {
    throw new AppError(404, "NOT_FOUND", "We could not find an order with that number and phone.");
  }
  return order;
}

export async function getCustomerOrder(orderNumber: string, phone: string) {
  const { id, orderNumber: number, paymentMethod, paymentStatus, orderStatus, subtotal, discount, discountCode, total, createdAt, confirmedAt, packedAt, shippedAt, deliveredAt, cancelledAt } =
    await findCustomerOrder(orderNumber, phone);
  const order = { orderNumber: number, paymentMethod, paymentStatus, orderStatus, subtotal, discount, discountCode, total, createdAt, confirmedAt, packedAt, shippedAt, deliveredAt, cancelledAt };
  const [settings, hold] = await Promise.all([
    prisma.siteSettings.findUnique({ where: { key: "default" }, select: { bankName: true, bankAccountName: true, bankAccountNumber: true, fonepayQrUrl: true } }),
    prisma.stockReservation.findFirst({ where: { orderId: id, status: "ACTIVE" }, select: { expiresAt: true } }),
  ]);
  return { ...order, payBy: hold?.expiresAt ?? null, bank: settings ?? { bankName: null, bankAccountName: null, bankAccountNumber: null, fonepayQrUrl: null } };
}

/** Saves the customer's transfer screenshot and puts the order in the cashier's queue. */
export async function submitPaymentProof(input: { orderNumber: string; phone: string; reference: string; imageUrl: string }) {
  const order = await findCustomerOrder(input.orderNumber, input.phone);
  if (!needsProof(order.paymentMethod) || order.orderStatus !== "PENDING" || order.paymentStatus !== "UNPAID") {
    throw new AppError(409, "CONFLICT", "This order is not waiting for a payment.");
  }
  await inTransaction(async (db) => {
    const moved = await db.order.updateMany({ where: { id: order.id, paymentStatus: "UNPAID", orderStatus: "PENDING" }, data: { paymentStatus: "AWAITING_VERIFICATION" } });
    if (moved.count === 0) throw new AppError(409, "CONFLICT", "This order is not waiting for a payment.");
    await db.paymentProof.create({ data: { orderId: order.id, imageUrl: input.imageUrl, bankReference: input.reference, amount: order.total } });
  });
  await notifySale("PROOF_SENT", order.id);
  return getCustomerOrder(input.orderNumber, input.phone);
}

// ---- Cashier side: verify bank transfers and Fonepay payments ----

export function listPaymentQueue() {
  return prisma.order.findMany({
    where: { channel: "ONLINE", paymentStatus: "AWAITING_VERIFICATION" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      customerPhone: true,
      paymentMethod: true,
      total: true,
      createdAt: true,
      paymentProofs: { orderBy: { uploadedAt: "desc" }, take: 1, select: { id: true, imageUrl: true, bankReference: true, amount: true, uploadedAt: true } },
    },
  });
}

/**
 * Approve: payment verified, order confirmed, held stock goes out. Reject: order cancelled
 * and its stock goes back on sale, with the reason kept on the proof.
 */
export async function decidePayment(id: string, decision: "approve" | "reject", userId: string, reason?: string) {
  const order = await getOrder(id);
  const proof = order.paymentProofs[0];
  if (order.paymentStatus !== "AWAITING_VERIFICATION" || !proof) throw new AppError(409, "CONFLICT", "This payment has already been handled. Reload the list.");
  const claimed = await prisma.order.updateMany({
    where: { id, paymentStatus: "AWAITING_VERIFICATION" },
    data:
      decision === "approve"
        ? { paymentStatus: "VERIFIED", orderStatus: "CONFIRMED", confirmedAt: new Date() }
        : { paymentStatus: "REJECTED", orderStatus: "CANCELLED", cancelledAt: new Date() },
  });
  if (claimed.count === 0) throw new AppError(409, "CONFLICT", "This payment has already been handled. Reload the list.");
  await prisma.paymentProof.update({
    where: { id: proof.id },
    data: { verifiedById: userId, verifiedAt: new Date(), rejectionReason: decision === "reject" ? (reason ?? "Payment not received") : null },
  });
  if (decision === "approve") await commitReservations({ orderId: id, userId });
  else await releaseReservations(id);
  await notifySale(decision === "approve" ? "PAYMENT_APPROVED" : "PAYMENT_REJECTED", id);
  await emailCustomerStep(id);
  return getOrder(id);
}

/**
 * Cancels online orders whose stock hold ran out before staff confirmed them or the customer
 * sent payment proof. Orders whose proof waits for the cashier keep their hold. Runs on a timer.
 */
export async function cancelExpiredOrders(now: Date = new Date()): Promise<string[]> {
  const cancelled: string[] = [];
  for (const orderId of await findOrdersWithExpiredReservations(now)) {
    const claimed = await prisma.order.updateMany({
      where: { id: orderId, orderStatus: "PENDING", paymentStatus: { not: "AWAITING_VERIFICATION" } },
      data: { orderStatus: "CANCELLED", cancelledAt: now },
    });
    if (claimed.count === 0) continue;
    await releaseReservations(orderId, now);
    await emailCustomerStep(orderId);
    cancelled.push(orderId);
  }
  return cancelled;
}
