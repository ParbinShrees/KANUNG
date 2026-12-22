import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
let cookie: string;
let variantId: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  cookie = await loginAs(app, await createStaffUser({ role: "STAFF" }));
  const category = await prisma.category.create({ data: { name: "Kurtas", slug: "kurtas" } });
  const product = await prisma.product.create({
    data: {
      productCode: "KAN-000001",
      name: "Cotton Kurta",
      slug: "cotton-kurta",
      categoryId: category.id,
      basePrice: 99_900,
      status: "ACTIVE",
      variants: { create: [{ size: "M", color: "Red", sku: "KAN-000001-M-RED", costPrice: 0, stockQuantity: 3, availableQuantity: 3, lowStockThreshold: 5 }] },
    },
    include: { variants: true },
  });
  variantId = product.variants[0].id;
});
afterAll(() => prisma.$disconnect());

const move = (body: object) => request(app).post("/api/stock/movements").set("Cookie", cookie).send({ variantId, ...body });

describe("stock screen API", () => {
  it("finds a variant, records stock in and out, and lists the movements with who made them", async () => {
    const found = await request(app).get("/api/stock/variants").query({ search: "kurta" }).set("Cookie", cookie);
    expect(found.body.items[0]).toMatchObject({ id: variantId, productName: "Cotton Kurta", stockQuantity: 3 });

    expect((await move({ direction: "IN", reason: "DELIVERY", quantity: 10, note: "Supplier box" })).status).toBe(201);
    expect((await move({ direction: "OUT", reason: "DAMAGE", quantity: 2 })).status).toBe(201);

    const variant = await prisma.variant.findUniqueOrThrow({ where: { id: variantId } });
    expect(variant).toMatchObject({ stockQuantity: 11, availableQuantity: 11 });
    const history = await request(app).get("/api/stock/movements").query({ variantId }).set("Cookie", cookie);
    expect(history.body.items.map((m: { quantity: number }) => m.quantity)).toEqual([-2, 10]);
    expect(history.body.items[0].userName).toMatch(/^Staff/);
  });

  it("refuses taking out more than is in stock, and a reason that does not fit the direction", async () => {
    const res = await move({ direction: "OUT", reason: "DAMAGE", quantity: 4 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("INSUFFICIENT_STOCK");
    expect((await move({ direction: "OUT", reason: "PURCHASE", quantity: 1 })).status).toBe(400);
  });

  it("adds stock to several variants at once, each in the history, and saves nothing when one line is wrong", async () => {
    const second = await prisma.variant.create({
      data: { productId: (await prisma.variant.findUniqueOrThrow({ where: { id: variantId } })).productId, size: "L", color: "Red", sku: "KAN-000001-L-RED", costPrice: 0 },
    });
    const batch = (body: object) => request(app).post("/api/stock/movements/batch").set("Cookie", cookie).send(body);
    const res = await batch({ reason: "PURCHASE", items: [{ variantId, quantity: 4 }, { variantId: second.id, quantity: 6 }] });
    expect(res.status).toBe(201);
    expect(res.body.variants).toEqual(expect.arrayContaining([
      { id: variantId, stockQuantity: 7, availableQuantity: 7 },
      { id: second.id, stockQuantity: 6, availableQuantity: 6 },
    ]));
    expect(await prisma.stockMovement.count({ where: { reason: "PURCHASE", type: "IN" } })).toBe(2);

    expect((await batch({ reason: "PURCHASE", items: [{ variantId, quantity: 1 }, { variantId: "missing", quantity: 1 }] })).status).toBe(404);
    expect((await batch({ reason: "PURCHASE", items: [{ variantId, quantity: 1 }, { variantId, quantity: 1 }] })).status).toBe(400);
    expect((await batch({ reason: "OPENING", items: [{ variantId, quantity: 1 }] })).status).toBe(400);
    expect((await prisma.variant.findUniqueOrThrow({ where: { id: variantId } })).stockQuantity).toBe(7);

    const cashier = await loginAs(app, await createStaffUser({ role: "CASHIER", email: "till@kanung.test" }));
    const refused = await request(app).post("/api/stock/movements/batch").set("Cookie", cashier).send({ reason: "PURCHASE", items: [{ variantId, quantity: 1 }] });
    expect(refused.status).toBe(403);
  });

  it("lists variants at or below their low-stock level", async () => {
    const low = await request(app).get("/api/stock/low").set("Cookie", cookie);
    expect(low.body.items.map((v: { sku: string }) => v.sku)).toEqual(["KAN-000001-M-RED"]);
  });
});
