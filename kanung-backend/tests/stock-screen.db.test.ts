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

  it("lists variants at or below their low-stock level", async () => {
    const low = await request(app).get("/api/stock/low").set("Cookie", cookie);
    expect(low.body.items.map((v: { sku: string }) => v.sku)).toEqual(["KAN-000001-M-RED"]);
  });
});
