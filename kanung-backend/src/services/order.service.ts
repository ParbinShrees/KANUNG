import type { OrderStatus, Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { isWallet, KHALTI_MIN, walletsOn, type Wallet } from "../lib/wallets.js";
import { findOrdersWithExpiredReservations } from "../repositories/stock.repository.js";
import { inTransaction, type Db } from "../repositories/transaction.js";
import { notifySale } from "./alert.service.js";
import { checkOrderPayments, startWalletPayment } from "./online-payment.service.js";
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
 */
export async function snapshotLines(db: Db, items: Items, onlineOnly: boolean) {
  const quantities = new Map<string, number>();
  for (const { variantId, quantity } of items) quantities.set(variantId, (quantities.get(variantId) ?? 0) + quantity);
  const variants = await db.variant.findMany({
    where: { id: { in: [...quantities.keys()] }, product: { status: onlineOnly ? "ACTIVE" : { not: "ARCHIVED" } } },
    select: { id: true, sku: true, size: true, color: true, price: true, costPrice: true, product: { select: { name: true, productCode: true, basePrice: true } } },
  });
  if (variants.length !== quantities.size) throw new AppError(400, "VALIDATION_ERROR", "An item in this order is no longer for sale.");
  const lines = variants.map((v) => ({
    variantId: v.id,
    productName: v.product.name,
    productCode: v.product.productCode,
    sku: v.sku,
    size: v.size,
    color: v.color,
    quantity: quantities.get(v.id)!,
    unitPrice: v.price ?? v.product.basePrice,
    unitCost: v.costPrice > 0 ? v.costPrice : null,
  }));
  return { lines, total: lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0) };
}

export interface CheckoutInput {
  items: Items;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  shippingCity: string;
  paymentMethod: "COD" | "BANK_TRANSFER" | Wallet;
}

/** Places an online order: the order and the stock hold, all or nothing. */
export async function placeOrder(input: CheckoutInput, customerId?: string) {
  const { items, ...customer } = input;
  const method = input.paymentMethod;
  if (isWallet(method) && !walletsOn().includes(method)) throw new AppError(400, "VALIDATION_ERROR", "This way to pay is not available. Please choose another.");
  const placed = await inTransaction(async (db) => {
    const { lines, total } = await snapshotLines(db, items, true);
    if (method === "KHALTI" && total < KHALTI_MIN) throw new AppError(400, "VALIDATION_ERROR", "Khalti takes payments of Rs 10 or more. Please choose another way to pay.");
    const order = await db.order.create({
      data: { ...customer, customerId, orderNumber: await newOrderNumber(db, "ORD"), channel: "ONLINE", subtotal: total, total, items: { create: lines } },
      select: { id: true, orderNumber: true, total: true, paymentMethod: true },
    });
    await holdStock(db, order.id, lines);
    return order;
  });
  await notifySale("ORDER_PLACED", placed.id);
  return placed;
}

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
  total: true,
  createdAt: true,
  updatedAt: true,
  cashier: { select: { name: true } },
  paymentProofs: { orderBy: { uploadedAt: "desc" }, select: { id: true, imageUrl: true, bankReference: true, amount: true, uploadedAt: true, verifiedAt: true, rejectionReason: true, verifiedBy: { select: { name: true } } } },
  onlinePayments: { orderBy: { createdAt: "desc" }, select: { id: true, provider: true, amount: true, status: true, transactionId: true, createdAt: true } },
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
    select: { id: true, orderNumber: true, customerName: true, customerPhone: true, shippingCity: true, paymentMethod: true, paymentStatus: true, orderStatus: true, total: true, createdAt: true },
  });
}

export async function getOrder(id: string) {
  const order = await prisma.order.findUnique({ where: { id }, select: orderDetail }).catch(() => null);
  if (!order) throw new AppError(404, "NOT_FOUND", "Order not found.");
  return order;
}

export type OrderAction = "confirm" | "ship" | "deliver" | "cancel";

// Which status each action needs first, and what it leads to.
const STEPS: Record<OrderAction, { from: OrderStatus; to: OrderStatus }> = {
  confirm: { from: "PENDING", to: "CONFIRMED" },
  ship: { from: "CONFIRMED", to: "SHIPPED" },
  deliver: { from: "SHIPPED", to: "DELIVERED" },
  // shortcut: only a pending order can be cancelled; cancelling after confirm (putting stock back) comes with returns.
  cancel: { from: "PENDING", to: "CANCELLED" },
};

/**
 * Moves an online order one step. Confirm takes the held stock out (SALE); cancel gives it
 * back; deliver records the cash as collected for COD.
 */
export async function changeOrderStatus(id: string, action: OrderAction, userId: string) {
  const order = await getOrder(id);
  const { from, to } = STEPS[action];
  if (order.channel !== "ONLINE" || order.orderStatus !== from) {
    throw new AppError(409, "CONFLICT", `This order is ${order.orderStatus.toLowerCase()}, so it cannot be changed that way. Reload to see its status.`);
  }
  if (action === "confirm" && order.paymentMethod === "BANK_TRANSFER") {
    throw new AppError(409, "CONFLICT", "A bank transfer order is confirmed when its payment is verified under Payments.");
  }
  if (action === "confirm" && isWallet(order.paymentMethod)) {
    throw new AppError(409, "CONFLICT", "An eSewa or Khalti order is confirmed by itself when the customer has paid.");
  }
  if (action === "confirm") await commitReservations({ orderId: id, userId });
  if (action === "cancel") await releaseReservations(id);
  const data: Prisma.OrderUpdateManyMutationInput = { orderStatus: to };
  if (action === "deliver" && order.paymentMethod === "COD") data.paymentStatus = "PAID";
  const moved = await prisma.order.updateMany({ where: { id, orderStatus: from }, data });
  if (moved.count > 0 && data.paymentStatus === "PAID") await notifySale("COD_PAID", id);
  return getOrder(id);
}

// ---- Customer side: order page and bank transfer proof ----

const digits = (phone: string) => phone.replace(/\D/g, "");

/** The order a customer may see: order number plus the phone used at checkout. */
async function findCustomerOrder(orderNumber: string, phone: string) {
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    select: { id: true, orderNumber: true, channel: true, customerPhone: true, paymentMethod: true, paymentStatus: true, orderStatus: true, total: true, createdAt: true },
  });
  if (!order || order.channel !== "ONLINE" || !order.customerPhone || digits(order.customerPhone) !== digits(phone)) {
    throw new AppError(404, "NOT_FOUND", "We could not find an order with that number and phone.");
  }
  return order;
}

export async function getCustomerOrder(orderNumber: string, phone: string) {
  let found = await findCustomerOrder(orderNumber, phone);
  // Back from eSewa or Khalti, or a refresh: only the provider's own answer counts, never the return address.
  let paymentUnclear = false;
  if (isWallet(found.paymentMethod) && found.paymentStatus === "UNPAID") {
    paymentUnclear = await checkOrderPayments(found.id);
    found = await findCustomerOrder(orderNumber, phone);
  }
  const { id, orderNumber: number, paymentMethod, paymentStatus, orderStatus, total, createdAt } = found;
  const order = { orderNumber: number, paymentMethod, paymentStatus, orderStatus, total, createdAt };
  const [settings, hold, tries, toCheck] = await Promise.all([
    prisma.siteSettings.findUnique({ where: { key: "default" }, select: { bankName: true, bankAccountName: true, bankAccountNumber: true } }),
    prisma.stockReservation.findFirst({ where: { orderId: id, status: "ACTIVE" }, select: { expiresAt: true } }),
    prisma.onlinePayment.count({ where: { orderId: id } }),
    prisma.onlinePayment.count({ where: { orderId: id, status: "REVIEW" } }),
  ]);
  return { ...order, paymentTried: tries > 0, paymentUnclear, moneyToCheck: toCheck > 0, payBy: hold?.expiresAt ?? null, bank: settings ?? { bankName: null, bankAccountName: null, bankAccountNumber: null } };
}

/** Starts a try at paying an unpaid eSewa or Khalti order. Earlier tries are checked first, so nobody pays twice. */
export async function payOrder(orderNumber: string, phone: string, clientUrl: string) {
  const { payBy, paymentUnclear, moneyToCheck } = await getCustomerOrder(orderNumber, phone);
  const order = await findCustomerOrder(orderNumber, phone);
  if (!isWallet(order.paymentMethod) || order.orderStatus !== "PENDING" || order.paymentStatus !== "UNPAID" || !payBy || payBy <= new Date()) {
    throw new AppError(409, "CONFLICT", "This order is not waiting for a payment.");
  }
  if (moneyToCheck) throw new AppError(409, "CONFLICT", "We received a payment that we need to check. We will call you; please do not pay again.");
  if (paymentUnclear) throw new AppError(409, "CONFLICT", "We are still checking your last payment. Please wait a few minutes before paying again.");
  return startWalletPayment(order, order.paymentMethod, clientUrl);
}

/** Saves the customer's transfer screenshot and puts the order in the cashier's queue. */
export async function submitPaymentProof(input: { orderNumber: string; phone: string; reference: string; imageUrl: string }) {
  const order = await findCustomerOrder(input.orderNumber, input.phone);
  if (order.paymentMethod !== "BANK_TRANSFER" || order.orderStatus !== "PENDING" || order.paymentStatus !== "UNPAID") {
    throw new AppError(409, "CONFLICT", "This order is not waiting for a bank transfer.");
  }
  await inTransaction(async (db) => {
    const moved = await db.order.updateMany({ where: { id: order.id, paymentStatus: "UNPAID", orderStatus: "PENDING" }, data: { paymentStatus: "AWAITING_VERIFICATION" } });
    if (moved.count === 0) throw new AppError(409, "CONFLICT", "This order is not waiting for a bank transfer.");
    await db.paymentProof.create({ data: { orderId: order.id, imageUrl: input.imageUrl, bankReference: input.reference, amount: order.total } });
  });
  await notifySale("PROOF_SENT", order.id);
  return getCustomerOrder(input.orderNumber, input.phone);
}

// ---- Cashier side: verify bank transfers ----

export function listPaymentQueue() {
  return prisma.order.findMany({
    where: { channel: "ONLINE", paymentMethod: "BANK_TRANSFER", paymentStatus: "AWAITING_VERIFICATION" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      customerPhone: true,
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
    data: decision === "approve" ? { paymentStatus: "VERIFIED", orderStatus: "CONFIRMED" } : { paymentStatus: "REJECTED", orderStatus: "CANCELLED" },
  });
  if (claimed.count === 0) throw new AppError(409, "CONFLICT", "This payment has already been handled. Reload the list.");
  await prisma.paymentProof.update({
    where: { id: proof.id },
    data: { verifiedById: userId, verifiedAt: new Date(), rejectionReason: decision === "reject" ? (reason ?? "Payment not received") : null },
  });
  if (decision === "approve") await commitReservations({ orderId: id, userId });
  else await releaseReservations(id);
  await notifySale(decision === "approve" ? "PAYMENT_APPROVED" : "PAYMENT_REJECTED", id);
  return getOrder(id);
}

/**
 * Cancels online orders whose stock hold ran out before staff confirmed them or the customer
 * paid or sent payment proof. Orders whose proof waits for the cashier keep their hold. eSewa and Khalti are
 * asked once more first; while they cannot answer, the order waits, for up to a day. Runs on a timer.
 */
export async function cancelExpiredOrders(now: Date = new Date()): Promise<string[]> {
  const cancelled: string[] = [];
  const waitedADay = new Set(await findOrdersWithExpiredReservations(new Date(now.getTime() - 24 * 3_600_000)));
  for (const orderId of await findOrdersWithExpiredReservations(now)) {
    if ((await checkOrderPayments(orderId)) && !waitedADay.has(orderId)) continue;
    const claimed = await prisma.order.updateMany({
      where: { id: orderId, orderStatus: "PENDING", paymentStatus: "UNPAID" },
      data: { orderStatus: "CANCELLED" },
    });
    if (claimed.count === 0) continue;
    await releaseReservations(orderId, now);
    cancelled.push(orderId);
  }
  return cancelled;
}
