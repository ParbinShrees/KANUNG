import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { sendMail } from "../src/lib/mailer.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

vi.mock("../src/lib/mailer.js", async (original) => ({ ...(await original<object>()), sendMail: vi.fn() }));
const mail = vi.mocked(sendMail);
const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
let admin: string;
let variantId: string;

beforeEach(async () => {
  mail.mockReset().mockResolvedValue("printed");
  await resetDatabase(prisma);
  admin = await loginAs(app, await createStaffUser({ role: "ADMIN" }));
  await prisma.siteSettings.create({ data: { key: "default", storeName: "KANUNG", alertEmails: "owner@example.com" } });
  const category = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  const product = await prisma.product.create({
    data: {
      productCode: "KAN-000001",
      name: "Black T-Shirt",
      slug: "black-t-shirt",
      categoryId: category.id,
      basePrice: 99_900,
      status: "ACTIVE",
      variants: { create: [{ size: "M", color: "Black", sku: "KAN-000001-M-BLK", costPrice: 0, stockQuantity: 7, availableQuantity: 7, lowStockThreshold: 5 }] },
    },
    include: { variants: true },
  });
  variantId = product.variants[0].id;
});
afterAll(() => prisma.$disconnect());

const tillSale = (quantity: number) =>
  request(app).post("/api/pos/sales").set("Cookie", admin).send({ items: [{ variantId, quantity }], paymentMethod: "CASH" });
const onlineOrder = (quantity: number) =>
  request(app).post("/api/shop/orders").send({ customerName: "Sita Rai", customerPhone: "9800000000", shippingAddress: "Ward 4", shippingCity: "Pokhara", items: [{ variantId, quantity }] });
const lowEmails = () => mail.mock.calls.map(([m]) => m).filter((m) => /^(Low|Out of) stock/.test(m.subject));

describe("low-stock emails", () => {
  it("emails once when a till sale reaches the level, again only after a restock, and for online orders too", async () => {
    expect((await tillSale(1)).status).toBe(201); // 6 left: above the level
    expect(lowEmails()).toHaveLength(0);
    await tillSale(1); // 5 left
    await tillSale(1); // 4 left: still the same alert
    expect(lowEmails()).toEqual([expect.objectContaining({ to: ["owner@example.com"], subject: "Low stock: Black T-Shirt (M, Black), 5 left" })]);

    await request(app).post("/api/stock/movements").set("Cookie", admin).send({ direction: "IN", reason: "DELIVERY", variantId, quantity: 6 }); // 10
    expect((await prisma.variant.findUniqueOrThrow({ where: { id: variantId } })).lowStockAlertedAt).toBeNull();
    expect((await onlineOrder(10)).status).toBe(201); // held: 0 left to sell
    expect(lowEmails().at(-1)?.subject).toBe("Out of stock: Black T-Shirt (M, Black), 0 left");
    expect(lowEmails()).toHaveLength(2);
  });

  it("saves a size's low-stock level from the product page, and a level below the stock lets it email again", async () => {
    await tillSale(3); // 4 left: alerted
    const product = await prisma.product.findFirstOrThrow({ include: { category: true } });
    const save = (lowStockThreshold: number) =>
      request(app)
        .put(`/api/products/${product.id}`)
        .set("Cookie", admin)
        .send({ name: product.name, categoryId: product.categoryId, price: product.basePrice, variants: [{ size: "M", color: "Black", lowStockThreshold }] });
    const res = await save(2);
    expect(res.status).toBe(200);
    expect(res.body.variants[0].lowStockThreshold).toBe(2);
    expect((await prisma.variant.findUniqueOrThrow({ where: { id: variantId } })).lowStockAlertedAt).toBeNull();
    expect((await save(100_001)).status).toBe(400);
  });

  it("never stops a sale when the email fails, and sends nothing when switched off", async () => {
    mail.mockRejectedValue(new Error("Gmail is down"));
    expect((await tillSale(3)).status).toBe(201);
    expect(lowEmails()).toHaveLength(1);

    mail.mockReset().mockResolvedValue("printed");
    await prisma.variant.update({ where: { id: variantId }, data: { lowStockAlertedAt: null } });
    await prisma.siteSettings.update({ where: { key: "default" }, data: { lowStockEmailsOn: false } });
    expect((await tillSale(1)).status).toBe(201);
    expect(lowEmails()).toHaveLength(0);
    const settings = await request(app).get("/api/settings/email").set("Cookie", admin);
    expect(settings.body.lowStockEmailsOn).toBe(false);
  });
});
