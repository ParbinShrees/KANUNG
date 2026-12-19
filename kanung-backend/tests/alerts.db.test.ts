import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
let admin: string;
let manager: string;
let cashier: string;
let shirt: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  [admin, manager, cashier] = await Promise.all(
    (["ADMIN", "MANAGER", "CASHIER"] as const).map(async (role) => loginAs(app, await createStaffUser({ role }))),
  );
  const category = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  const product = await prisma.product.create({
    data: {
      productCode: "KAN-000001",
      name: "Black T-Shirt",
      slug: "black-t-shirt",
      categoryId: category.id,
      basePrice: 99_900,
      status: "ACTIVE",
      variants: { create: [{ size: "M", color: "Black", sku: "KAN-000001-M-BLK", costPrice: 0, stockQuantity: 5, availableQuantity: 5 }] },
    },
    include: { variants: true },
  });
  shirt = product.variants[0].id;
});
afterAll(() => prisma.$disconnect());

const customer = { customerName: "Sita Rai", customerPhone: "9800000000", shippingAddress: "Ward 4, Lakeside", shippingCity: "Pokhara" };
const alerts = (cookie: string) => request(app).get("/api/alerts").set("Cookie", cookie);

describe("Sale alerts", () => {
  it("a new order alerts admins and managers, not cashiers; a proof alerts cashiers; opening the list clears the count", async () => {
    const placed = await request(app)
      .post("/api/shop/orders")
      .send({ ...customer, paymentMethod: "BANK_TRANSFER", items: [{ variantId: shirt, quantity: 2 }] });
    expect(placed.status).toBe(201);

    const forAdmin = await alerts(admin);
    expect(forAdmin.body.unread).toBe(1);
    expect(forAdmin.body.items[0]).toMatchObject({
      kind: "ORDER_PLACED",
      paid: false,
      unread: true,
      order: { orderNumber: "ORD-000001", customerName: "Sita Rai", total: 2 * 99_900, items: [{ productName: "Black T-Shirt", quantity: 2 }] },
    });
    expect((await alerts(manager)).body.unread).toBe(1);
    expect((await alerts(cashier)).body).toMatchObject({ unread: 0, items: [] });

    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    await request(app).post("/api/shop/orders/ORD-000001/proof").query({ phone: customer.customerPhone, reference: "TXN-1" }).set("Content-Type", "image/png").send(png);
    expect((await alerts(cashier)).body.items.map((a: { kind: string }) => a.kind)).toEqual(["PROOF_SENT"]);
    expect((await alerts(manager)).body.unread).toBe(1);

    expect((await request(app).post("/api/alerts/seen").set("Cookie", admin)).status).toBe(204);
    const after = await alerts(admin);
    expect(after.body.unread).toBe(0);
    expect(after.body.items).toHaveLength(2);
    expect((await request(app).get("/api/alerts")).status).toBe(401);
  });

  it("a POS sale makes a paid alert", async () => {
    await request(app).post("/api/pos/sales").set("Cookie", cashier).send({ paymentMethod: "CASH", items: [{ variantId: shirt, quantity: 1 }] });
    expect((await alerts(admin)).body.items[0]).toMatchObject({ kind: "POS_SALE", paid: true });
  });
});

describe("Email settings", () => {
  it("an admin saves receiving addresses and the sale-email switch; bad addresses and other roles are refused", async () => {
    expect((await request(app).get("/api/settings/email").set("Cookie", admin)).body).toMatchObject({ alertEmails: [], saleEmailsOn: true, dailySummaryOn: true, dailySummaryTime: "20:00" });

    const saved = await request(app).put("/api/settings/email").set("Cookie", admin).send({ alertEmails: ["owner@example.com", "shop@example.com"], saleEmailsOn: false, dailySummaryOn: true, dailySummaryTime: "21:30" });
    expect(saved.body).toMatchObject({ alertEmails: ["owner@example.com", "shop@example.com"], saleEmailsOn: false, dailySummaryTime: "21:30" });

    expect((await request(app).put("/api/settings/email").set("Cookie", admin).send({ alertEmails: ["not an email"], saleEmailsOn: true, dailySummaryOn: true, dailySummaryTime: "20:00" })).status).toBe(400);
    expect((await request(app).put("/api/settings/email").set("Cookie", admin).send({ alertEmails: [], saleEmailsOn: true, dailySummaryOn: true, dailySummaryTime: "25:00" })).status).toBe(400);
    expect((await request(app).get("/api/settings/email").set("Cookie", manager)).status).toBe(403);

    // No Gmail login in the test environment, so the test email is printed, not sent.
    expect((await request(app).post("/api/settings/email/test").set("Cookie", admin)).body).toMatchObject({ result: "printed", to: ["owner@example.com", "shop@example.com"] });
  });
});
