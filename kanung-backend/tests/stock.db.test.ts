import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/config/database.js";
import {
  adjustStock,
  commitReservations,
  recordStockIn,
  recordStockOut,
  releaseExpiredReservations,
  releaseReservations,
  reserveStock,
  StockError,
} from "../src/services/stock.service.js";
import { resetDatabase } from "./helpers/db.js";

beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

const MISSING_ID = "000000000000000000000000";
const HOUR = 3_600_000;
let counter = 0;

/** A variant with the given opening stock (recorded through the stock service). */
async function createVariant(openingStock = 0) {
  counter++;
  const category = await prisma.category.create({ data: { name: "Test", slug: `test-${counter}` } });
  const product = await prisma.product.create({
    data: { productCode: `KAN-9${counter}`, name: "Black T-Shirt", slug: `p-${counter}`, categoryId: category.id, basePrice: 99900 },
  });
  const variant = await prisma.variant.create({
    data: { productId: product.id, size: "M", color: "Black", sku: `SKU-${counter}`, costPrice: 50000 },
  });
  if (openingStock > 0) await recordStockIn({ variantId: variant.id, quantity: openingStock, reason: "OPENING" });
  return variant;
}

async function createOrder() {
  counter++;
  return prisma.order.create({
    data: { orderNumber: `ORD-${counter}`, channel: "ONLINE", paymentMethod: "COD", subtotal: 99900, total: 99900 },
  });
}

/** Reads a variant and checks that all its counters still agree with each other. */
async function expectConsistent(variantId: string) {
  const variant = await prisma.variant.findUniqueOrThrow({
    where: { id: variantId },
    include: { movements: true, reservations: { where: { status: "ACTIVE" } } },
  });
  const movementTotal = variant.movements.reduce((sum, movement) => sum + movement.quantity, 0);
  const heldTotal = variant.reservations.reduce((sum, reservation) => sum + reservation.quantity, 0);
  expect(variant.stockQuantity, "stock equals the sum of movements").toBe(movementTotal);
  expect(variant.reservedQuantity, "reserved equals the active holds").toBe(heldTotal);
  expect(variant.availableQuantity, "available equals stock minus reserved").toBe(variant.stockQuantity - variant.reservedQuantity);
  expect(variant.availableQuantity).toBeGreaterThanOrEqual(0);
  return variant;
}

const rejectsWith = (code: StockError["code"]) => expect.objectContaining({ name: "StockError", code });

describe("recordStockIn", () => {
  it("adds stock and records who did it and why", async () => {
    const variant = await createVariant(2);
    const movement = await recordStockIn({ variantId: variant.id, quantity: 10, reason: "DELIVERY", note: "Supplier invoice 42" });

    expect(movement).toMatchObject({ type: "IN", reason: "DELIVERY", quantity: 10, note: "Supplier invoice 42" });
    expect((await expectConsistent(variant.id)).stockQuantity).toBe(12);
  });

  it("rejects zero, negative and fractional quantities, and unknown variants", async () => {
    const variant = await createVariant();
    for (const quantity of [0, -1, 1.5]) {
      await expect(recordStockIn({ variantId: variant.id, quantity, reason: "PURCHASE" })).rejects.toEqual(
        rejectsWith("INVALID_QUANTITY"),
      );
    }
    await expect(recordStockIn({ variantId: MISSING_ID, quantity: 1, reason: "PURCHASE" })).rejects.toEqual(
      rejectsWith("VARIANT_NOT_FOUND"),
    );
    expect(await prisma.stockMovement.count()).toBe(0);
  });
});

describe("recordStockOut", () => {
  it("removes stock and records the movement as negative", async () => {
    const variant = await createVariant(5);
    const movement = await recordStockOut({ variantId: variant.id, quantity: 2, reason: "SALE" });

    expect(movement).toMatchObject({ type: "OUT", reason: "SALE", quantity: -2 });
    expect((await expectConsistent(variant.id)).stockQuantity).toBe(3);
  });

  it("refuses to go below zero and changes nothing", async () => {
    const variant = await createVariant(1);
    await expect(recordStockOut({ variantId: variant.id, quantity: 2, reason: "DAMAGE" })).rejects.toEqual(
      expect.objectContaining({ code: "INSUFFICIENT_STOCK", details: expect.objectContaining({ available: 1 }) }),
    );
    const after = await expectConsistent(variant.id);
    expect(after.stockQuantity).toBe(1);
    expect(after.movements).toHaveLength(1); // only the opening stock
  });

  it("sells the last item to exactly one of two customers at the same moment", async () => {
    const variant = await createVariant(1);
    const results = await Promise.allSettled([
      recordStockOut({ variantId: variant.id, quantity: 1, reason: "SALE" }),
      recordStockOut({ variantId: variant.id, quantity: 1, reason: "SALE" }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({ reason: rejectsWith("INSUFFICIENT_STOCK") });
    expect((await expectConsistent(variant.id)).stockQuantity).toBe(0);
  });

  it("never oversells when many sales arrive at once", async () => {
    const variant = await createVariant(3);
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => recordStockOut({ variantId: variant.id, quantity: 1, reason: "SALE" })),
    );

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(3);
    expect((await expectConsistent(variant.id)).stockQuantity).toBe(0);
  });
});

describe("adjustStock", () => {
  it("corrects the count up or down with a CORRECTION movement", async () => {
    const variant = await createVariant(5);
    await adjustStock({ variantId: variant.id, change: 3, note: "Found in back room" });
    const down = await adjustStock({ variantId: variant.id, change: -6, note: "Stock check" });

    expect(down).toMatchObject({ type: "ADJUSTMENT", reason: "CORRECTION", quantity: -6 });
    expect((await expectConsistent(variant.id)).stockQuantity).toBe(2);
  });

  it("rejects a zero change, and a decrease below what is available", async () => {
    const variant = await createVariant(2);
    await expect(adjustStock({ variantId: variant.id, change: 0 })).rejects.toEqual(rejectsWith("INVALID_QUANTITY"));
    await expect(adjustStock({ variantId: variant.id, change: -3 })).rejects.toEqual(rejectsWith("INSUFFICIENT_STOCK"));
    expect((await expectConsistent(variant.id)).stockQuantity).toBe(2);
  });
});

describe("reservations for online orders", () => {
  it("holds stock so it cannot be sold in the shop, without changing physical stock", async () => {
    const variant = await createVariant(2);
    const order = await createOrder();
    await reserveStock({ orderId: order.id, items: [{ variantId: variant.id, quantity: 2 }] });

    const held = await expectConsistent(variant.id);
    expect(held).toMatchObject({ stockQuantity: 2, reservedQuantity: 2, availableQuantity: 0 });
    await expect(recordStockOut({ variantId: variant.id, quantity: 1, reason: "SALE" })).rejects.toEqual(
      rejectsWith("INSUFFICIENT_STOCK"),
    );
    await expect(adjustStock({ variantId: variant.id, change: -1 })).rejects.toEqual(rejectsWith("INSUFFICIENT_STOCK"));
  });

  it("reserves all lines of an order or none", async () => {
    const plenty = await createVariant(5);
    const scarce = await createVariant(1);
    const order = await createOrder();

    await expect(
      reserveStock({
        orderId: order.id,
        items: [
          { variantId: plenty.id, quantity: 2 },
          { variantId: scarce.id, quantity: 2 },
        ],
      }),
    ).rejects.toEqual(rejectsWith("INSUFFICIENT_STOCK"));

    expect((await expectConsistent(plenty.id)).reservedQuantity).toBe(0);
    expect(await prisma.stockReservation.count()).toBe(0);
  });

  it("gives the last item to only one of two orders placed at the same moment", async () => {
    const variant = await createVariant(1);
    const [first, second] = [await createOrder(), await createOrder()];
    const results = await Promise.allSettled([
      reserveStock({ orderId: first.id, items: [{ variantId: variant.id, quantity: 1 }] }),
      reserveStock({ orderId: second.id, items: [{ variantId: variant.id, quantity: 1 }] }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await expectConsistent(variant.id)).toMatchObject({ reservedQuantity: 1, availableQuantity: 0 });
  });

  it("expires after the store's reservationHours, or 48 hours when not set", async () => {
    const variant = await createVariant(5);
    const now = new Date("2026-12-12T10:00:00Z");

    const withDefault = await reserveStock({ orderId: (await createOrder()).id, items: [{ variantId: variant.id, quantity: 1 }], now });
    expect(withDefault.expiresAt.getTime() - now.getTime()).toBe(48 * HOUR);

    await prisma.siteSettings.create({ data: { storeName: "KANUNG", reservationHours: 24 } });
    const withSetting = await reserveStock({ orderId: (await createOrder()).id, items: [{ variantId: variant.id, quantity: 1 }], now });
    expect(withSetting.expiresAt.getTime() - now.getTime()).toBe(24 * HOUR);
  });

  it("releases held stock when an order is cancelled, and a second release does nothing", async () => {
    const variant = await createVariant(3);
    const order = await createOrder();
    await reserveStock({ orderId: order.id, items: [{ variantId: variant.id, quantity: 2 }] });

    expect(await releaseReservations(order.id)).toBe(1);
    expect(await releaseReservations(order.id)).toBe(0);
    expect(await expectConsistent(variant.id)).toMatchObject({ stockQuantity: 3, reservedQuantity: 0, availableQuantity: 3 });
  });

  it("turns held stock into a SALE when the order is confirmed", async () => {
    const variant = await createVariant(3);
    const order = await createOrder();
    await reserveStock({ orderId: order.id, items: [{ variantId: variant.id, quantity: 2 }] });

    const [sale] = await commitReservations({ orderId: order.id });
    expect(sale).toMatchObject({ type: "OUT", reason: "SALE", quantity: -2, refOrderId: order.id });
    expect(await expectConsistent(variant.id)).toMatchObject({ stockQuantity: 1, reservedQuantity: 0, availableQuantity: 1 });
    expect(await prisma.stockReservation.findFirstOrThrow({ where: { orderId: order.id } })).toMatchObject({ status: "CONSUMED" });
  });

  it("cannot confirm an order whose hold was already released", async () => {
    const variant = await createVariant(3);
    const order = await createOrder();
    await reserveStock({ orderId: order.id, items: [{ variantId: variant.id, quantity: 1 }] });
    await releaseReservations(order.id);

    await expect(commitReservations({ orderId: order.id })).rejects.toEqual(rejectsWith("NO_ACTIVE_RESERVATION"));
    expect((await expectConsistent(variant.id)).stockQuantity).toBe(3);
  });

  it("releases only the holds whose time ran out, and reports their orders", async () => {
    const variant = await createVariant(5);
    const placedAt = new Date("2026-12-12T10:00:00Z");
    const late = await createOrder();
    const recent = await createOrder();
    await reserveStock({ orderId: late.id, items: [{ variantId: variant.id, quantity: 2 }], now: placedAt });
    await reserveStock({ orderId: recent.id, items: [{ variantId: variant.id, quantity: 1 }], now: new Date(placedAt.getTime() + 47 * HOUR) });

    const released = await releaseExpiredReservations(new Date(placedAt.getTime() + 48 * HOUR));

    expect(released).toEqual([late.id]);
    expect(await expectConsistent(variant.id)).toMatchObject({ reservedQuantity: 1, availableQuantity: 4 });
  });
});
