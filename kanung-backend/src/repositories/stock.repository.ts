import { salePrice, type RunningSale } from "../services/discount.service.js";
import type { Prisma, ReservationStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import type { Db } from "./transaction.js";

// All database access for stock. The stock service holds the rules; this file only reads and writes.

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

/** Lets the low-stock email go out again once the item is above its low-stock level (step 18). */
export function rearmLowStock(db: Db, variantIds: string[]) {
  return db.variant.updateMany({
    where: { id: { in: variantIds }, lowStockAlertedAt: { not: null }, availableQuantity: { gt: prisma.variant.fields.lowStockThreshold } },
    data: { lowStockAlertedAt: null },
  });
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

// ---- Stock screen (admin) ----

const variantRow = {
  id: true,
  sku: true,
  size: true,
  color: true,
  stockQuantity: true,
  availableQuantity: true,
  lowStockThreshold: true,
  price: true,
  product: { select: { id: true, categoryId: true, category: { select: { parentId: true } }, name: true, productCode: true, basePrice: true, images: { select: { url: true }, orderBy: { sortOrder: "asc" as const }, take: 1 } } },
} satisfies Prisma.VariantSelect;

type VariantRow = Prisma.VariantGetPayload<{ select: typeof variantRow }>;
const flatten = ({ product, price, ...variant }: VariantRow, sales: RunningSale[] = []) => ({
  ...variant,
  // The till's price includes a running sale, the same as the sale itself (step 16).
  ...salePrice(price ?? product.basePrice, product, sales),
  productName: product.name,
  productCode: product.productCode,
  image: product.images[0]?.url ?? null,
});

/** Variants of non-archived products whose product name, product code or SKU matches. */
export async function searchVariants(search: string, sales?: RunningSale[]) {
  const rows = await prisma.variant.findMany({
    where: {
      product: { status: { not: "ARCHIVED" } },
      OR: [
        { sku: { contains: search } },
        { barcode: search },
        { product: { name: { contains: search } } },
        { product: { productCode: { contains: search } } },
      ],
    },
    select: variantRow,
    orderBy: { sku: "asc" },
    take: 50,
  });
  return rows.map((row) => flatten(row, sales));
}

/** Products with fingerprinted photos, each with its photos' fingerprints and its sizes at till prices, for "Find by photo" (step 25). */
export async function photoSearchItems(sales?: RunningSale[]) {
  // shortcut: sends every fingerprint (about 1 KB a photo) and size at once; fine for one shop's few thousand photos. Page it past that.
  const vectors = new Map((await prisma.photoPrint.findMany({ select: { url: true, vector: true } })).map((p) => [p.url, p.vector]));
  const products = await prisma.product.findMany({
    where: { status: { not: "ARCHIVED" }, images: { some: { url: { in: [...vectors.keys()] } } } },
    select: { id: true, images: { select: { url: true } }, variants: { select: variantRow, orderBy: { sku: "asc" } } },
  });
  return products.map(({ id, images, variants }) => ({
    id,
    photos: images.filter((i) => vectors.has(i.url)).map((i) => ({ url: i.url, vector: vectors.get(i.url)! })),
    variants: variants.map((row) => flatten(row, sales)),
  }));
}

/** Variants at or below their low-stock threshold (out of stock first). */
export async function findLowStock() {
  // shortcut: compares two columns in code, since Prisma cannot on MongoDB; fine for one shop's few hundred variants. Use a raw WHERE on MySQL.
  const rows = await prisma.variant.findMany({ where: { product: { status: { not: "ARCHIVED" } } }, select: variantRow });
  return rows
    .filter((v) => v.availableQuantity <= v.lowStockThreshold)
    .sort((a, b) => a.availableQuantity - b.availableQuantity)
    .map((row) => flatten(row));
}

export async function recentMovements(variantId?: string) {
  const rows = await prisma.stockMovement.findMany({
    where: variantId ? { variantId } : {},
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      type: true,
      reason: true,
      quantity: true,
      note: true,
      createdAt: true,
      user: { select: { name: true } },
      variant: { select: { sku: true, size: true, color: true, product: { select: { name: true } } } },
    },
  });
  return rows.map(({ user, variant, ...m }) => ({
    ...m,
    userName: user?.name ?? null,
    sku: variant.sku,
    size: variant.size,
    color: variant.color,
    productName: variant.product.name,
  }));
}
