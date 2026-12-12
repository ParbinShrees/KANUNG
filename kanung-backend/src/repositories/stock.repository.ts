import { Prisma, type ReservationStatus } from "@prisma/client";
import { prisma } from "../config/database.js";

// All database access for stock. The stock service holds the rules; this file only reads and writes.

/** A database handle: the shared client, or the client of a running transaction. */
export type Db = Prisma.TransactionClient;

const MAX_ATTEMPTS = 5;

const isWriteConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";

/**
 * Runs `work` in one transaction: everything in it is saved, or nothing is. When two
 * requests change the same variant at the same moment, MongoDB aborts one of them with a
 * write conflict; that one is retried, and then sees the other's change.
 */
export async function inTransaction<T>(work: (db: Db) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await prisma.$transaction(work);
    } catch (error) {
      if (attempt >= MAX_ATTEMPTS || !isWriteConflict(error)) throw error;
      // Random back-off so the retries of competing requests do not collide again.
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 * attempt));
    }
  }
}

export interface StockChange {
  stock?: number;
  reserved?: number;
  available?: number;
}

/**
 * Adds the given amounts (negative to subtract) to a variant's counters in one atomic
 * update, but only if it has at least `minAvailable` available and `minReserved` reserved.
 * Returns false when it has too little, or does not exist.
 */
export async function changeVariantStock(
  db: Db,
  variantId: string,
  change: StockChange,
  guard: { minAvailable?: number; minReserved?: number } = {},
): Promise<boolean> {
  const { count } = await db.variant.updateMany({
    where: {
      id: variantId,
      ...(guard.minAvailable !== undefined && { availableQuantity: { gte: guard.minAvailable } }),
      ...(guard.minReserved !== undefined && { reservedQuantity: { gte: guard.minReserved } }),
    },
    data: {
      stockQuantity: { increment: change.stock ?? 0 },
      reservedQuantity: { increment: change.reserved ?? 0 },
      availableQuantity: { increment: change.available ?? 0 },
    },
  });
  return count === 1;
}

export function findVariantStock(db: Db, variantId: string) {
  return db.variant.findUnique({
    where: { id: variantId },
    select: { id: true, sku: true, stockQuantity: true, reservedQuantity: true, availableQuantity: true, lowStockThreshold: true },
  });
}

export function createMovement(db: Db, data: Prisma.StockMovementUncheckedCreateInput) {
  return db.stockMovement.create({ data });
}

/** Hours an unpaid online order keeps its stock (store settings; 48 when not set up yet). */
export async function getReservationHours(db: Db): Promise<number> {
  const settings = await db.siteSettings.findUnique({ where: { key: "default" }, select: { reservationHours: true } });
  return settings?.reservationHours ?? 48;
}

export function createReservations(db: Db, data: Prisma.StockReservationCreateManyInput[]) {
  return db.stockReservation.createMany({ data });
}

export function findActiveReservations(db: Db, orderId: string) {
  return db.stockReservation.findMany({ where: { orderId, status: "ACTIVE" } });
}

/** Ends an ACTIVE reservation. Returns false if it was already ended (by another request). */
export async function endReservation(db: Db, id: string, status: Exclude<ReservationStatus, "ACTIVE">, endedAt: Date) {
  const { count } = await db.stockReservation.updateMany({
    where: { id, status: "ACTIVE" },
    data: { status, endedAt },
  });
  return count === 1;
}

/** Orders that still hold stock whose time ran out at `now`. */
export async function findOrdersWithExpiredReservations(now: Date): Promise<string[]> {
  const rows = await prisma.stockReservation.findMany({
    where: { status: "ACTIVE", expiresAt: { lte: now } },
    select: { orderId: true },
    distinct: ["orderId"],
  });
  return rows.map((row) => row.orderId);
}
