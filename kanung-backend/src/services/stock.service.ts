import type { StockMovement, Variant } from "@prisma/client";
import {
  changeVariantStock,
  createMovement,
  createReservations,
  endReservation,
  findActiveReservations,
  findOrdersWithExpiredReservations,
  findVariantStock,
  getReservationHours,
  rearmLowStock,
  type StockChange,
} from "../repositories/stock.repository.js";
import { inTransaction, type Db } from "../repositories/transaction.js";

// Stock rules for the whole shop (back office, online orders, point of sale):
// - Every change of physical stock writes a StockMovement in the same transaction,
//   so a variant's stockQuantity always equals the sum of its movements.
// - Stock never goes below zero, and reserved stock cannot be sold to someone else.
// - availableQuantity = stockQuantity - reservedQuantity is what customers can buy.

export type StockErrorCode = "INVALID_QUANTITY" | "VARIANT_NOT_FOUND" | "INSUFFICIENT_STOCK" | "NO_ACTIVE_RESERVATION";

export class StockError extends Error {
  constructor(
    readonly code: StockErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "StockError";
  }
}

interface MovementContext {
  userId?: string; // staff member; empty for automatic actions
  note?: string;
  refOrderId?: string;
}

function assertWholePositive(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new StockError("INVALID_QUANTITY", `Quantity must be a whole number above zero (got ${quantity}).`);
  }
}

/** Applies a stock change or throws a clear error saying why it could not be applied. */
export async function applyChange(
  db: Db,
  variantId: string,
  change: StockChange,
  guard: { minAvailable?: number; minReserved?: number },
): Promise<void> {
  if (await changeVariantStock(db, variantId, change, guard)) {
    if ((change.available ?? 0) > 0) await rearmLowStock(db, [variantId]); // restocked: the next low point emails again
    return;
  }
  const variant = await findVariantStock(db, variantId);
  if (!variant) throw new StockError("VARIANT_NOT_FOUND", `Variant ${variantId} does not exist.`, { variantId });
  throw new StockError("INSUFFICIENT_STOCK", `Not enough stock for ${variant.sku}: ${variant.availableQuantity} available.`, {
    variantId,
    sku: variant.sku,
    requested: guard.minAvailable ?? guard.minReserved,
    available: variant.availableQuantity,
  });
}

/** Stock arriving: purchases, deliveries, customer returns, opening stock. */
export async function recordStockIn(
  input: { variantId: string; quantity: number; reason: "PURCHASE" | "DELIVERY" | "RETURN" | "OPENING" } & MovementContext,
): Promise<StockMovement> {
  const { variantId, quantity, reason, ...context } = input;
  assertWholePositive(quantity);
  return inTransaction(async (db) => {
    await applyChange(db, variantId, { stock: quantity, available: quantity }, {});
    return createMovement(db, { variantId, type: "IN", reason, quantity, ...context });
  });
}

/** Several stock-in lines saved together (the product page): all or none, each with its own movement. */
export async function recordStockInMany(
  input: { items: { variantId: string; quantity: number }[]; reason: "PURCHASE" | "DELIVERY" | "RETURN" } & MovementContext,
) {
  const { items, reason, ...context } = input;
  items.forEach((item) => assertWholePositive(item.quantity));
  return inTransaction(async (db) => {
    for (const { variantId, quantity } of items) {
      await applyChange(db, variantId, { stock: quantity, available: quantity }, {});
      await createMovement(db, { variantId, type: "IN", reason, quantity, ...context });
    }
    return db.variant.findMany({
      where: { id: { in: items.map((item) => item.variantId) } },
      select: { id: true, stockQuantity: true, availableQuantity: true },
    });
  });
}

/** Stock leaving straight away: in-store sales, damaged items. Never takes reserved stock. */
export async function recordStockOut(
  input: { variantId: string; quantity: number; reason: "SALE" | "DAMAGE" } & MovementContext,
): Promise<StockMovement> {
  const { variantId, quantity, reason, ...context } = input;
  assertWholePositive(quantity);
  return inTransaction(async (db) => {
    await applyChange(db, variantId, { stock: -quantity, available: -quantity }, { minAvailable: quantity });
    return createMovement(db, { variantId, type: "OUT", reason, quantity: -quantity, ...context });
  });
}

/** Corrects the count after a stock check: `change` is the signed difference (+3 or -2). */
export async function adjustStock(input: { variantId: string; change: number } & MovementContext): Promise<StockMovement> {
  const { variantId, change, ...context } = input;
  if (!Number.isInteger(change) || change === 0) {
    throw new StockError("INVALID_QUANTITY", `An adjustment must be a whole number other than zero (got ${change}).`);
  }
  return inTransaction(async (db) => {
    // A decrease can only remove stock that is not reserved for an order.
    await applyChange(db, variantId, { stock: change, available: change }, change < 0 ? { minAvailable: -change } : {});
    return createMovement(db, { variantId, type: "ADJUSTMENT", reason: "CORRECTION", quantity: change, ...context });
  });
}

/**
 * Holds stock for a newly placed online order, all lines or none: if one line lacks
 * stock, nothing is reserved. The hold ends after the store's reservationHours.
 */
export async function reserveStock(input: {
  orderId: string;
  items: { variantId: string; quantity: number }[];
  now?: Date;
}): Promise<{ expiresAt: Date }> {
  const { orderId, items, now = new Date() } = input;
  if (items.length === 0) throw new StockError("INVALID_QUANTITY", "An order needs at least one item to reserve.");
  items.forEach((item) => assertWholePositive(item.quantity));

  return inTransaction((db) => holdStock(db, orderId, items, now));
}

/** The body of reserveStock, for callers that already run a transaction (placing an order). */
export async function holdStock(db: Db, orderId: string, items: { variantId: string; quantity: number }[], now: Date = new Date()) {
  const expiresAt = new Date(now.getTime() + (await getReservationHours(db)) * 3_600_000);
  for (const { variantId, quantity } of items) {
    await applyChange(db, variantId, { reserved: quantity, available: -quantity }, { minAvailable: quantity });
  }
  await createReservations(
    db,
    items.map(({ variantId, quantity }) => ({ orderId, variantId, quantity, expiresAt })),
  );
  return { expiresAt };
}

/**
 * Gives an order's held stock back (order cancelled, bank transfer rejected, or not paid
 * in time). Safe to call twice: already ended holds are skipped. Returns how many were released.
 */
export async function releaseReservations(orderId: string, now: Date = new Date()): Promise<number> {
  return inTransaction(async (db) => {
    let released = 0;
    for (const reservation of await findActiveReservations(db, orderId)) {
      if (!(await endReservation(db, reservation.id, "RELEASED", now))) continue;
      const { variantId, quantity } = reservation;
      await applyChange(db, variantId, { reserved: -quantity, available: quantity }, { minReserved: quantity });
      released++;
    }
    return released;
  });
}

/**
 * Turns an order's held stock into a sale once it is confirmed (COD confirmed by staff,
 * or bank transfer verified by a cashier): stock goes out with reason SALE.
 */
export async function commitReservations(input: { orderId: string; userId?: string; now?: Date }): Promise<StockMovement[]> {
  const { orderId, userId, now = new Date() } = input;
  return inTransaction(async (db) => {
    const reservations = await findActiveReservations(db, orderId);
    if (reservations.length === 0) {
      throw new StockError("NO_ACTIVE_RESERVATION", `Order ${orderId} holds no stock (it may have expired).`, { orderId });
    }
    const movements: StockMovement[] = [];
    for (const { id, variantId, quantity } of reservations) {
      if (!(await endReservation(db, id, "CONSUMED", now))) continue;
      await applyChange(db, variantId, { stock: -quantity, reserved: -quantity }, { minReserved: quantity });
      movements.push(
        await createMovement(db, { variantId, type: "OUT", reason: "SALE", quantity: -quantity, userId, refOrderId: orderId }),
      );
    }
    return movements;
  });
}

/**
 * Releases the stock of every order whose hold ran out. Returns those order ids, so the
 * order service can cancel the orders (Task 7). Meant to run on a timer.
 */
export async function releaseExpiredReservations(now: Date = new Date()): Promise<string[]> {
  const released: string[] = [];
  for (const orderId of await findOrdersWithExpiredReservations(now)) {
    if ((await releaseReservations(orderId, now)) > 0) released.push(orderId);
  }
  return released;
}

type StockLevel = Pick<Variant, "availableQuantity" | "lowStockThreshold">;

/** Still for sale, but at or below the low-stock threshold ("Only N left"). */
export const isLowStock = (variant: StockLevel): boolean =>
  variant.availableQuantity > 0 && variant.availableQuantity <= variant.lowStockThreshold;

/** Nothing left that a customer can buy. */
export const isOutOfStock = (variant: StockLevel): boolean => variant.availableQuantity <= 0;
