import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
let manager: string;
let shirt: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  manager = await loginAs(app, await createStaffUser({ role: "MANAGER" }));
  const category = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  const product = await prisma.product.create({
    data: {
      productCode: "KAN-000001",
      name: "Black T-Shirt",
      slug: "black-t-shirt",
      categoryId: category.id,
      basePrice: 99_900,
      status: "ACTIVE",
      variants: { create: [{ size: "M", color: "Black", sku: "KAN-000001-M-BLK", costPrice: 0, stockQuantity: 3, availableQuantity: 3 }] },
    },
    include: { variants: true },
  });
  shirt = product.variants[0].id;
});
afterAll(() => prisma.$disconnect());

const customer = { customerName: "Sita Rai", customerPhone: "9800000000", shippingAddress: "Ward 4, Lakeside", shippingCity: "Pokhara" };
const checkout = (quantity: number) => request(app).post("/api/shop/orders").send({ ...customer, items: [{ variantId: shirt, quantity }] });
const act = (id: string, action: string) => request(app).post(`/api/orders/${id}/status`).set("Cookie", manager).send({ action });
const variant = () => prisma.variant.findUniqueOrThrow({ where: { id: shirt } });

describe("Cash on Delivery orders", () => {
  it("places an order with stock held, then confirm, ship and deliver it", async () => {
    const placed = await checkout(2);
    expect(placed.status).toBe(201);
    expect(placed.body).toMatchObject({ orderNumber: "ORD-000001", total: 2 * 99_900, paymentMethod: "COD" });
    expect(await variant()).toMatchObject({ stockQuantity: 3, reservedQuantity: 2, availableQuantity: 1 });

    const list = await request(app).get("/api/orders").query({ status: "PENDING" }).set("Cookie", manager);
    expect(list.body.items.map((o: { orderNumber: string }) => o.orderNumber)).toEqual(["ORD-000001"]);

    const id = placed.body.id as string;
    expect((await act(id, "confirm")).body.orderStatus).toBe("CONFIRMED");
    expect(await variant()).toMatchObject({ stockQuantity: 1, reservedQuantity: 0, availableQuantity: 1 });
    expect((await act(id, "ship")).body.orderStatus).toBe("SHIPPED");
    expect((await act(id, "deliver")).body).toMatchObject({ orderStatus: "DELIVERED", paymentStatus: "PAID" });
    expect((await act(id, "ship")).status).toBe(409);
  });

  it("refuses an order for more than is free, and cancel gives held stock back", async () => {
    const short = await checkout(4);
    expect(short.status).toBe(409);
    expect(await prisma.order.count()).toBe(0);

    const placed = await checkout(3);
    expect((await act(placed.body.id, "cancel")).body.orderStatus).toBe("CANCELLED");
    expect(await variant()).toMatchObject({ reservedQuantity: 0, availableQuantity: 3 });
  });

  it("checks the checkout form and keeps the orders list for managers", async () => {
    const bad = await request(app).post("/api/shop/orders").send({ ...customer, customerPhone: "call me", items: [{ variantId: shirt, quantity: 1 }] });
    expect(bad.status).toBe(400);
    expect((await request(app).get("/api/orders")).status).toBe(401);
  });
});
