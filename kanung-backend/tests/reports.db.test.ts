import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
let admin: string;
let shirt: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  admin = await loginAs(app, await createStaffUser({ role: "ADMIN" }));
  const category = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  const product = await prisma.product.create({
    data: {
      productCode: "KAN-000001",
      name: "Black T-Shirt",
      slug: "black-t-shirt",
      categoryId: category.id,
      basePrice: 1000_00,
      status: "ACTIVE",
      variants: { create: [{ size: "M", color: "Black", sku: "KAN-000001-M-BLK", costPrice: 400_00, stockQuantity: 10, availableQuantity: 10, lowStockThreshold: 20 }] },
    },
    include: { variants: true },
  });
  shirt = product.variants[0].id;
});
afterAll(() => prisma.$disconnect());

describe("Reports", () => {
  it("counts a POS sale and a delivered order as today's sales, and ranks the top product", async () => {
    const pos = await request(app).post("/api/pos/sales").set("Cookie", admin).send({ items: [{ variantId: shirt, quantity: 2 }], paymentMethod: "CASH" });
    expect(pos.status).toBe(201);

    const placed = await request(app)
      .post("/api/shop/orders")
      .send({ customerName: "Sita Rai", customerPhone: "9800000000", shippingAddress: "Ward 4", shippingCity: "Pokhara", items: [{ variantId: shirt, quantity: 1 }] });
    const id = placed.body.id as string;
    await request(app).post(`/api/orders/${id}/status`).set("Cookie", admin).send({ action: "confirm" });
    await request(app).post(`/api/orders/${id}/status`).set("Cookie", admin).send({ action: "pack" });
    await request(app).post(`/api/orders/${id}/status`).set("Cookie", admin).send({ action: "ship" });
    await request(app).post(`/api/orders/${id}/status`).set("Cookie", admin).send({ action: "deliver" });

    const report = await request(app).get("/api/reports").set("Cookie", admin);
    expect(report.status).toBe(200);
    expect(report.body.sales.today).toEqual({
      online: { total: 1000_00, count: 1 },
      inStore: { total: 2000_00, count: 1 },
      itemsSold: 3,
      cost: 3 * 400_00,
      profit: 3 * 600_00,
      discounts: 0,
      costMissing: 0,
    });
    expect(report.body.sales.month).toEqual(report.body.sales.today);
    expect(report.body.topProducts[0]).toMatchObject({ productCode: "KAN-000001", quantity: 3 });
    // 7 left at cost 400_00; not low (threshold 20 is wrong on purpose below, so this checks the real numbers).
    expect(report.body.stock.stockValue).toBe(7 * 400_00);
    expect(report.body.stock.lowStockCount).toBe(1);
    expect(report.body.pendingVerifications).toBe(0);

    // A later cost change keeps old profit; a sale with no cost is counted as missing, not as profit.
    await prisma.variant.update({ where: { id: shirt }, data: { costPrice: 0 } });
    await request(app).post("/api/pos/sales").set("Cookie", admin).send({ items: [{ variantId: shirt, quantity: 1 }], paymentMethod: "CASH" });
    const later = await request(app).get("/api/reports").set("Cookie", admin);
    expect(later.body.sales.today).toMatchObject({ itemsSold: 4, cost: 3 * 400_00, profit: 3 * 600_00, costMissing: 1 });
  });

  it("staff and cashiers cannot open reports, and an empty shop reports all zeros", async () => {
    await prisma.orderItem.deleteMany();
    await prisma.order.deleteMany();
    const staff = await loginAs(app, await createStaffUser({ role: "STAFF" }));
    expect((await request(app).get("/api/reports").set("Cookie", staff)).status).toBe(403);

    const cashier = await loginAs(app, await createStaffUser({ role: "CASHIER" }));
    expect((await request(app).get("/api/reports").set("Cookie", cashier)).status).toBe(403);

    const report = await request(app).get("/api/reports").set("Cookie", admin);
    expect(report.body.sales.today).toEqual({ online: { total: 0, count: 0 }, inStore: { total: 0, count: 0 }, itemsSold: 0, cost: 0, profit: 0, discounts: 0, costMissing: 0 });
    expect(report.body.topProducts).toEqual([]);
  });
});
