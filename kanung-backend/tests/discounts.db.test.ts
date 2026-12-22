import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { profitSince } from "../src/services/report.service.js";
import { amountOff, nepalDay } from "../src/services/discount.service.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const proofDir = await mkdtemp(path.join(tmpdir(), "kanung-proofs-"));
const uploadDir = await mkdtemp(path.join(tmpdir(), "kanung-uploads-"));
const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET, uploadDir, proofDir });
let manager: string;
let shirt: { id: string; productId: string };
let kurta: { id: string; productId: string };
let women: string;

const today = (days = 0) => new Date(Date.now() + days * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Kathmandu" });

beforeEach(async () => {
  await resetDatabase(prisma);
  manager = await loginAs(app, await createStaffUser({ role: "MANAGER" }));
  const men = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  women = (await prisma.category.create({ data: { name: "Women", slug: "women" } })).id;
  const kurtas = await prisma.category.create({ data: { name: "Kurtas", slug: "women-kurtas", parentId: women } });
  const make = async (code: string, categoryId: string, basePrice: number) => {
    const p = await prisma.product.create({
      data: {
        productCode: code,
        name: code,
        slug: code.toLowerCase(),
        categoryId,
        basePrice,
        status: "ACTIVE",
        variants: { create: [{ size: "M", color: "Red", sku: `${code}-M`, costPrice: 40_000, stockQuantity: 9, availableQuantity: 9 }] },
      },
      include: { variants: true },
    });
    return { id: p.variants[0].id, productId: p.id };
  };
  shirt = await make("KAN-000001", men.id, 100_000);
  kurta = await make("KAN-000002", kurtas.id, 200_000);
});
afterAll(async () => {
  await rm(uploadDir, { recursive: true, force: true });
  await rm(proofDir, { recursive: true, force: true });
  await prisma.$disconnect();
});

const send = (url: string, body: object, method: "post" | "put" = "post") => request(app)[method](`/api/discounts${url}`).set("Cookie", manager).send(body);
const runs = { startsOn: today(-1), endsOn: today(1) };
const customer = { customerName: "Sita Rai", customerPhone: "9800000000", shippingAddress: "Ward 4", shippingCity: "Pokhara" };
const order = (discountCode?: string) =>
  request(app)
    .post("/api/shop/orders")
    .send({ ...customer, discountCode, items: [{ variantId: shirt.id, quantity: 1 }, { variantId: kurta.id, quantity: 2 }] });

it("works out amounts and Nepal days", () => {
  expect(amountOff(99_950, { kind: "PERCENT", value: 10 })).toBe(10_000); // Rs 99.95, rounded to Rs 100
  expect(amountOff(349_900, { kind: "PERCENT", value: 20 })).toBe(70_000);
  expect(amountOff(5_000, { kind: "AMOUNT", value: 9_000 })).toBe(5_000);
  expect(nepalDay("2026-10-01").toISOString()).toBe("2026-09-30T18:15:00.000Z");
  expect(nepalDay("2026-10-01", true).toISOString()).toBe("2026-10-01T18:15:00.000Z");
});

describe("sales", () => {
  it("lowers the price in the shop, at the till and in the order; a main group covers its subgroups; the best sale wins", async () => {
    expect((await send("/sales", { name: "Dashain", kind: "PERCENT", value: 10, ...runs, categoryIds: [women] })).status).toBe(201);
    await send("/sales", { name: "Kurta day", kind: "AMOUNT", value: 50_000, ...runs, productIds: [kurta.productId] });
    // Ended yesterday: does nothing.
    await send("/sales", { name: "Old", kind: "PERCENT", value: 50, startsOn: today(-3), endsOn: today(-1), productIds: [shirt.productId] });

    const shop = (await request(app).get("/api/shop/products")).body.items;
    expect(shop.find((p: { name: string }) => p.name === "KAN-000002")).toMatchObject({ price: 150_000, oldPrice: 200_000 });
    expect(shop.find((p: { name: string }) => p.name === "KAN-000001")).toMatchObject({ price: 100_000, oldPrice: null });
    expect((await request(app).get("/api/shop/products/kan-000002")).body.variants[0]).toMatchObject({ price: 150_000, oldPrice: 200_000 });
    const till = await request(app).get("/api/pos/variants").query({ search: "KAN-000002" }).set("Cookie", manager);
    expect(till.body.items[0]).toMatchObject({ price: 150_000, oldPrice: 200_000 });

    const placed = await order();
    expect(placed.body.total).toBe(100_000 + 2 * 150_000);
    const lines = await prisma.orderItem.findMany({ orderBy: { sku: "asc" } });
    expect(lines.map((l) => l.unitPrice)).toEqual([100_000, 150_000]);
  });

  it("must cover something, and stops when switched off", async () => {
    expect((await send("/sales", { name: "Empty", kind: "PERCENT", value: 10, ...runs })).status).toBe(400);
    const sale = (await send("/sales", { name: "Shirts", kind: "PERCENT", value: 20, ...runs, productIds: [shirt.productId] })).body;
    expect((await request(app).get("/api/shop/products/kan-000001")).body.price).toBe(80_000);
    await send(`/sales/${sale.id}`, { name: "Shirts", kind: "PERCENT", value: 20, ...runs, productIds: [shirt.productId], active: false }, "put");
    expect((await request(app).get("/api/shop/products/kan-000001")).body).toMatchObject({ price: 100_000, oldPrice: null });
  });
});

describe("discount codes", () => {
  it("is quoted, then taken off the order and counted; the last use cannot be taken twice", async () => {
    expect((await send("/codes", { code: "dashain10", kind: "PERCENT", value: 10, ...runs, maxUses: 1 })).body.code).toBe("DASHAIN10");
    expect((await send("/codes", { code: "DASHAIN10", kind: "AMOUNT", value: 100, ...runs })).status).toBe(409);

    const quote = await request(app).post("/api/shop/quote").send({ items: [{ variantId: kurta.id, quantity: 2 }], discountCode: " dashain10 " });
    expect(quote.body).toMatchObject({ subtotal: 400_000, discount: 40_000, total: 360_000, code: "DASHAIN10", codeError: null });

    const placed = await order("dashain10");
    expect(placed.status).toBe(201);
    expect(await prisma.order.findFirstOrThrow()).toMatchObject({ subtotal: 500_000, discount: 50_000, total: 450_000, discountCode: "DASHAIN10" });
    expect((await prisma.discountCode.findFirstOrThrow()).usedCount).toBe(1);

    const again = await order("DASHAIN10");
    expect(again.body.error).toMatchObject({ code: "DISCOUNT_CODE", message: "This code has been used up." });
    expect(await prisma.order.count()).toBe(1);
    expect((await prisma.variant.findUniqueOrThrow({ where: { id: kurta.id } })).reservedQuantity).toBe(2); // the refused order held nothing
  });

  it("explains why a code cannot be used, and never takes off more than the order", async () => {
    await send("/codes", { code: "BIG", kind: "PERCENT", value: 10, ...runs, minOrder: 1_000_000 });
    await send("/codes", { code: "SOON", kind: "PERCENT", value: 10, startsOn: today(2), endsOn: today(3) });
    await send("/codes", { code: "GONE", kind: "PERCENT", value: 10, startsOn: today(-3), endsOn: today(-1) });
    await send("/codes", { code: "HUGE", kind: "AMOUNT", value: 9_000_000, ...runs });
    expect((await send("/codes", { code: "BAD", kind: "PERCENT", value: 95, ...runs })).status).toBe(400);
    const why = async (code: string) => (await request(app).post("/api/shop/quote").send({ items: [{ variantId: shirt.id, quantity: 1 }], discountCode: code })).body;
    expect((await why("BIG")).codeError).toBe("This code needs an order of at least Rs 10,000.");
    expect((await why("SOON")).codeError).toBe("This code cannot be used yet.");
    expect((await why("GONE")).codeError).toBe("This code has ended.");
    expect((await why("NOPE")).codeError).toBe("This code does not exist.");
    expect(await why("HUGE")).toMatchObject({ discount: 100_000, total: 0 });
  });

  it("comes off the profit, and only staff who look after products can make codes", async () => {
    await send("/codes", { code: "TEN", kind: "AMOUNT", value: 10_000, ...runs });
    const { id } = (await order("TEN")).body;
    await prisma.order.update({ where: { id }, data: { paymentStatus: "PAID" } });
    // Items: 1 × (1,000 - 400) + 2 × (2,000 - 400) = 3,800 rupees, less the 100 rupee code.
    expect(await profitSince(new Date(0))).toMatchObject({ profit: 370_000, discounts: 10_000 });
    const cashier = await loginAs(app, await createStaffUser({ role: "CASHIER" }));
    expect((await request(app).get("/api/discounts").set("Cookie", cashier)).status).toBe(403);
  });
});
