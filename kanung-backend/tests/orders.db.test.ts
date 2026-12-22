import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { cancelExpiredOrders } from "../src/services/order.service.js";
import { prisma } from "../src/config/database.js";
import { sendMail } from "../src/lib/mailer.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

vi.mock("../src/lib/mailer.js", async (original) => ({ ...(await original<object>()), sendMail: vi.fn() }));
const mail = vi.mocked(sendMail);

const proofDir = await mkdtemp(path.join(tmpdir(), "kanung-proofs-"));
const uploadDir = await mkdtemp(path.join(tmpdir(), "kanung-uploads-"));
const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET, uploadDir, proofDir });
let manager: string;
let shirt: string;

beforeEach(async () => {
  mail.mockReset().mockResolvedValue("printed");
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
afterAll(async () => {
  await rm(uploadDir, { recursive: true, force: true });
  await rm(proofDir, { recursive: true, force: true });
  await prisma.$disconnect();
});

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
    expect((await act(id, "ship")).status).toBe(409); // packed first
    expect((await act(id, "pack")).body).toMatchObject({ orderStatus: "CONFIRMED", packedAt: expect.any(String) });
    expect((await act(id, "pack")).status).toBe(409);
    expect((await act(id, "ship")).body.orderStatus).toBe("SHIPPED");
    expect((await act(id, "deliver")).body).toMatchObject({ orderStatus: "DELIVERED", paymentStatus: "PAID" });
    expect((await act(id, "ship")).status).toBe(409);
    const seen = await request(app).get("/api/shop/orders/ORD-000001").query({ phone: "980-0000000" });
    for (const at of ["confirmedAt", "packedAt", "shippedAt", "deliveredAt"]) expect(seen.body[at]).toEqual(expect.any(String));
    expect(seen.body.cancelledAt).toBeNull();
  });

  it("emails the customer at each step, and a failing email never stops the change", async () => {
    const placed = await request(app).post("/api/shop/orders").send({ ...customer, customerEmail: "sita@example.com", items: [{ variantId: shirt, quantity: 1 }] });
    const id = placed.body.id as string;
    await act(id, "confirm");
    expect(mail).toHaveBeenCalledWith(expect.objectContaining({ to: ["sita@example.com"], subject: expect.stringContaining("ORD-000001 confirmed") }));
    mail.mockRejectedValue(new Error("Gmail is down"));
    expect((await act(id, "pack")).status).toBe(200);
    expect(mail).toHaveBeenLastCalledWith(expect.objectContaining({ subject: expect.stringContaining("packed") }));
    expect((await prisma.order.findUniqueOrThrow({ where: { id } })).packedAt).not.toBeNull();

    // No address given: no customer email.
    mail.mockClear().mockResolvedValue("printed");
    const other = await checkout(1);
    await act(other.body.id, "cancel");
    expect(mail.mock.calls.some(([m]) => m.subject.includes("cancelled"))).toBe(false);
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

describe("Bank transfer orders", () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const placeTransfer = (paymentMethod = "BANK_TRANSFER") => request(app).post("/api/shop/orders").send({ ...customer, paymentMethod, items: [{ variantId: shirt, quantity: 1 }] });
  const sendProof = (orderNumber: string, phone = "980-000-0000") =>
    request(app).post(`/api/shop/orders/${orderNumber}/proof`).query({ phone, reference: "TXN-123" }).set("Content-Type", "image/png").send(png);
  let cashier: string;
  beforeEach(async () => {
    cashier = await loginAs(app, await createStaffUser({ role: "CASHIER" }));
  });
  const decide = (id: string, decision: string) => request(app).post(`/api/payments/${id}`).set("Cookie", cashier).send({ decision });

  it("customer sends proof, cashier approves, stock goes out", async () => {
    const placed = await placeTransfer();
    expect((await request(app).get(`/api/shop/orders/${placed.body.orderNumber}`).query({ phone: "1111111" })).status).toBe(404);
    const seen = await request(app).get(`/api/shop/orders/${placed.body.orderNumber}`).query({ phone: "9800000000" });
    expect(seen.body).toMatchObject({ paymentMethod: "BANK_TRANSFER", paymentStatus: "UNPAID" });
    expect(seen.body.payBy).toBeTruthy();

    const proof = await sendProof(placed.body.orderNumber);
    expect(proof.status).toBe(201);
    expect(proof.body.paymentStatus).toBe("AWAITING_VERIFICATION");
    expect((await sendProof(placed.body.orderNumber)).status).toBe(409);
    expect((await act(placed.body.id, "confirm")).status).toBe(409);

    const queue = await request(app).get("/api/payments").set("Cookie", cashier);
    expect(queue.body.items[0].paymentProofs[0]).toMatchObject({ bankReference: "TXN-123", amount: 99_900 });

    // The screenshot is private: staff who check payments or orders can open it, nobody else.
    const imageUrl: string = queue.body.items[0].paymentProofs[0].imageUrl;
    expect(imageUrl).toMatch(/^\/api\/proofs\/[\w-]+\.png$/);
    expect((await request(app).get(imageUrl)).status).toBe(401);
    expect((await request(app).get(imageUrl.replace("/api/proofs", "/uploads"))).status).toBe(404);
    const opened = await request(app).get(imageUrl).set("Cookie", cashier);
    expect(opened.status).toBe(200);
    expect(opened.headers["content-type"]).toBe("image/png");
    expect((await request(app).get(imageUrl).set("Cookie", manager)).status).toBe(200);
    const staff = await loginAs(app, await createStaffUser({ role: "STAFF" }));
    expect((await request(app).get(imageUrl).set("Cookie", staff)).status).toBe(403);
    expect((await request(app).get("/api/proofs/..%2F..%2Fpackage.json").set("Cookie", cashier)).status).toBe(400);

    expect((await decide(placed.body.id, "approve")).body).toMatchObject({ paymentStatus: "VERIFIED", orderStatus: "CONFIRMED" });
    expect(await variant()).toMatchObject({ stockQuantity: 2, reservedQuantity: 0, availableQuantity: 2 });
    expect((await decide(placed.body.id, "reject")).status).toBe(409);
  });

  it("Fonepay needs an uploaded QR, then goes from proof to approval or rejection like a bank transfer", async () => {
    expect((await placeTransfer("FONEPAY")).status).toBe(409);
    expect((await request(app).get("/api/shop/theme")).body.fonepay).toBe(false);
    const fonepayQrUrl = "/uploads/fonepay-qr.png";
    await prisma.siteSettings.upsert({ where: { key: "default" }, update: { fonepayQrUrl }, create: { key: "default", storeName: "KANUNG", fonepayQrUrl } });
    expect((await request(app).get("/api/shop/theme")).body.fonepay).toBe(true);

    const [good, bad] = [await placeTransfer("FONEPAY"), await placeTransfer("FONEPAY")];
    const seen = await sendProof(good.body.orderNumber);
    expect(seen.body).toMatchObject({ paymentMethod: "FONEPAY", paymentStatus: "AWAITING_VERIFICATION", bank: { fonepayQrUrl } });
    await sendProof(bad.body.orderNumber);
    expect((await act(good.body.id, "confirm")).status).toBe(409);
    const queue = await request(app).get("/api/payments").set("Cookie", cashier);
    expect(queue.body.items.map((o: { paymentMethod: string }) => o.paymentMethod)).toEqual(["FONEPAY", "FONEPAY"]);

    expect((await decide(good.body.id, "approve")).body).toMatchObject({ paymentStatus: "VERIFIED", orderStatus: "CONFIRMED" });
    expect((await decide(bad.body.id, "reject")).body).toMatchObject({ paymentStatus: "REJECTED", orderStatus: "CANCELLED" });
    expect(await variant()).toMatchObject({ stockQuantity: 2, reservedQuantity: 0, availableQuantity: 2 });
  });

  it("reject cancels the order; expiry cancels unpaid orders but not ones waiting for the cashier", async () => {
    const rejected = await placeTransfer();
    await sendProof(rejected.body.orderNumber);
    expect((await decide(rejected.body.id, "reject")).body).toMatchObject({ paymentStatus: "REJECTED", orderStatus: "CANCELLED" });
    expect(await variant()).toMatchObject({ reservedQuantity: 0, availableQuantity: 3 });

    const unpaid = await placeTransfer();
    const waiting = await placeTransfer();
    await sendProof(waiting.body.orderNumber);
    const later = new Date(Date.now() + 49 * 3_600_000);
    expect(await cancelExpiredOrders(later)).toEqual([unpaid.body.id]);
    expect(await variant()).toMatchObject({ reservedQuantity: 1, availableQuantity: 2 });
  });
});
