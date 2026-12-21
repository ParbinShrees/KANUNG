import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { nextOrderNumber } from "../src/services/order.service.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
let cookie: string;
let shirt: string;
let jeans: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  cookie = await loginAs(app, await createStaffUser({ role: "CASHIER" }));
  const category = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  const product = await prisma.product.create({
    data: {
      productCode: "KAN-000001",
      name: "Black T-Shirt",
      slug: "black-t-shirt",
      categoryId: category.id,
      basePrice: 99_900,
      status: "ACTIVE",
      variants: {
        create: [
          { size: "M", color: "Black", sku: "KAN-000001-M-BLK", costPrice: 0, stockQuantity: 5, availableQuantity: 5 },
          { size: "L", color: "Black", sku: "KAN-000001-L-BLK", costPrice: 0, price: 120_000, stockQuantity: 1, availableQuantity: 1 },
        ],
      },
    },
    include: { variants: { orderBy: { sku: "asc" } } },
  });
  [jeans, shirt] = product.variants.map((v) => v.id); // L sorts before M
});
afterAll(() => prisma.$disconnect());

const sell = (body: object) => request(app).post("/api/pos/sales").set("Cookie", cookie).send(body);

describe("POS sales", () => {
  it("completes a paid in-store sale, takes the stock out at once and returns a receipt", async () => {
    const res = await sell({ paymentMethod: "CASH", items: [{ variantId: shirt, quantity: 2 }, { variantId: jeans, quantity: 1 }] });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ orderNumber: "POS-000001", paymentMethod: "CASH", total: 2 * 99_900 + 120_000 });
    expect(res.body.cashier.name).toMatch(/^Staff/);
    expect(res.body.items).toHaveLength(2);
    const order = await prisma.order.findFirstOrThrow();
    expect(order).toMatchObject({ channel: "IN_STORE", paymentStatus: "PAID", orderStatus: "COMPLETED" });
    expect((await prisma.variant.findUniqueOrThrow({ where: { id: shirt } })).stockQuantity).toBe(3);
    const movements = await prisma.stockMovement.findMany({ where: { refOrderId: order.id } });
    expect(movements.map((m) => m.reason)).toEqual(["SALE", "SALE"]);

    expect((await sell({ paymentMethod: "FONEPAY", items: [{ variantId: shirt, quantity: 1 }] })).body.orderNumber).toBe("POS-000002");
    expect((await sell({ paymentMethod: "CARD", items: [{ variantId: shirt, quantity: 1 }] })).status).toBe(400);
  });

  it("saves nothing when one line lacks stock", async () => {
    const res = await sell({ paymentMethod: "CASH", items: [{ variantId: shirt, quantity: 1 }, { variantId: jeans, quantity: 2 }] });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("INSUFFICIENT_STOCK");
    expect(await prisma.order.count()).toBe(0);
    expect((await prisma.variant.findUniqueOrThrow({ where: { id: shirt } })).stockQuantity).toBe(5);
  });

  it("finds items by SKU for a cashier, with the selling price", async () => {
    const res = await request(app).get("/api/pos/variants").query({ search: "KAN-000001-L" }).set("Cookie", cookie);
    expect(res.body.items[0]).toMatchObject({ sku: "KAN-000001-L-BLK", price: 120_000 });
    expect(nextOrderNumber("POS", "POS-000099")).toBe("POS-000100");
  });
});
