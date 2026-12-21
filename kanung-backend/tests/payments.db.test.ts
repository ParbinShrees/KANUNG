import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { checkOpenPayments } from "../src/services/online-payment.service.js";
import { cancelExpiredOrders } from "../src/services/order.service.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
const PRICE = 99_950; // Rs 999.50, so rupee and paisa amounts are both exercised
const phone = "9800000000";
let shirt: string;

// Stands in for both providers: `says` is what their status check answers right now.
let says: { status: string; amount?: number } | "down";
let khaltiTries: number;
const provider = vi.fn(async (input: string | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  if (url.pathname.endsWith("/initiate/")) {
    const pidx = `pidx-${++khaltiTries}`;
    return Response.json({ pidx, payment_url: `https://test-pay.khalti.com/?pidx=${pidx}` });
  }
  if (says === "down") throw new TypeError("fetch failed");
  if (url.hostname.endsWith("esewa.com.np")) {
    const q = url.searchParams;
    const total = says.amount === undefined ? Number(q.get("total_amount")) : says.amount / 100;
    return Response.json({ product_code: q.get("product_code"), transaction_uuid: q.get("transaction_uuid"), total_amount: total, status: says.status, ref_id: "0007G36" });
  }
  const { pidx } = JSON.parse(String(init?.body)) as { pidx: string };
  return Response.json({ pidx, total_amount: says.amount ?? PRICE, status: says.status, transaction_id: "KH-1" }, { status: says.status === "User canceled" ? 400 : 200 });
});

beforeEach(async () => {
  await resetDatabase(prisma);
  Object.assign(process.env, { ESEWA_PRODUCT_CODE: "EPAYTEST", ESEWA_SECRET_KEY: "test-secret", KHALTI_SECRET_KEY: "test-key" });
  vi.stubGlobal("fetch", provider);
  vi.spyOn(console, "error").mockImplementation(() => {});
  says = { status: "PENDING" };
  khaltiTries = 0;
  const category = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  const product = await prisma.product.create({
    data: {
      productCode: "KAN-000001", name: "Black T-Shirt", slug: "black-t-shirt", categoryId: category.id, basePrice: PRICE, status: "ACTIVE",
      variants: { create: [{ size: "M", color: "Black", sku: "KAN-000001-M-BLK", costPrice: 0, stockQuantity: 3, availableQuantity: 3 }] },
    },
    include: { variants: true },
  });
  shirt = product.variants[0].id;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Object.assign(process.env, { ESEWA_PRODUCT_CODE: "", ESEWA_SECRET_KEY: "", KHALTI_SECRET_KEY: "" });
});
afterAll(() => prisma.$disconnect());

const place = (paymentMethod: string) =>
  request(app).post("/api/shop/orders").send({ customerName: "Sita Rai", customerPhone: phone, shippingAddress: "Lakeside", shippingCity: "Pokhara", paymentMethod, items: [{ variantId: shirt, quantity: 1 }] });
const pay = (orderNumber: string) => request(app).post(`/api/shop/orders/${orderNumber}/pay`).query({ phone });
const comeBack = (orderNumber: string) => request(app).get(`/api/shop/orders/${orderNumber}`).query({ phone });
const stock = () => prisma.variant.findUniqueOrThrow({ where: { id: shirt }, select: { stockQuantity: true, reservedQuantity: true, availableQuantity: true } });
const alerts = async () => (await prisma.alert.findMany({ orderBy: { createdAt: "asc" } })).map((a) => a.kind);
const tries = async () => (await prisma.onlinePayment.findMany({ orderBy: { createdAt: "asc" } })).map((p) => p.status);

describe("eSewa and Khalti payments", () => {
  it("offers a wallet only when its keys are set", async () => {
    process.env.KHALTI_SECRET_KEY = "";
    expect((await request(app).get("/api/shop/wallets")).body).toEqual({ wallets: ["ESEWA"], testMode: true });
    expect((await place("KHALTI")).status).toBe(400);
    expect(await prisma.order.count()).toBe(0);
  });

  it.each([
    ["ESEWA", "PENDING", "COMPLETE", "0007G36"],
    ["KHALTI", "Initiated", "Completed", "KH-1"],
  ])("%s: a paid return confirms the order once, however often the customer comes back", async (method, open, paid, transactionId) => {
    const { orderNumber, id } = (await place(method)).body;
    const page = await pay(orderNumber);
    expect(page.status).toBe(200);
    const row = await prisma.onlinePayment.findFirstOrThrow();
    if (method === "ESEWA") expect(page.body.fields).toMatchObject({ total_amount: "999.5", transaction_uuid: row.id, product_code: "EPAYTEST" });
    else expect(page.body.url).toContain(row.pidx);

    // The return address proves nothing: the provider still says "not paid".
    says = { status: open };
    expect((await comeBack(orderNumber).query({ status: "Completed", pidx: row.pidx ?? "x" })).body).toMatchObject({ paymentStatus: "UNPAID", orderStatus: "PENDING" });

    says = { status: paid };
    const [first, second] = await Promise.all([comeBack(orderNumber), comeBack(orderNumber)]);
    expect([first.status, second.status]).toEqual([200, 200]);
    expect((await comeBack(orderNumber)).body).toMatchObject({ paymentStatus: "PAID", orderStatus: "CONFIRMED" });
    expect(await stock()).toEqual({ stockQuantity: 2, reservedQuantity: 0, availableQuantity: 2 });
    expect(await alerts()).toEqual(["ORDER_PLACED", "ONLINE_PAID"]);
    expect(await prisma.onlinePayment.findFirstOrThrow()).toMatchObject({ status: "PAID", transactionId });
    expect((await pay(orderNumber)).status).toBe(409);

    const manager = await loginAs(app, await createStaffUser({ role: "MANAGER" }));
    expect((await request(app).get(`/api/orders/${id}`).set("Cookie", manager)).body.onlinePayments).toHaveLength(1);
  });

  it("refuses a wrong amount and flags it for staff", async () => {
    const { orderNumber } = (await place("ESEWA")).body;
    await pay(orderNumber);
    says = { status: "COMPLETE", amount: 1000 };
    expect((await comeBack(orderNumber)).body).toMatchObject({ paymentStatus: "UNPAID", orderStatus: "PENDING", moneyToCheck: true });
    expect(await tries()).toEqual(["REVIEW"]);
    expect(await alerts()).toEqual(["ORDER_PLACED", "PAYMENT_PROBLEM"]);
    expect(await stock()).toMatchObject({ stockQuantity: 3, reservedQuantity: 1 });
  });

  it("a cancelled payment leaves the order unpaid and can be paid again; staff cannot confirm it by hand", async () => {
    const { orderNumber, id } = (await place("KHALTI")).body;
    await pay(orderNumber);
    says = { status: "User canceled" };
    expect((await comeBack(orderNumber)).body).toMatchObject({ paymentStatus: "UNPAID", orderStatus: "PENDING", paymentTried: true, paymentUnclear: false });
    const manager = await loginAs(app, await createStaffUser({ role: "MANAGER" }));
    expect((await request(app).post(`/api/orders/${id}/status`).set("Cookie", manager).send({ action: "confirm" })).status).toBe(409);

    expect((await pay(orderNumber)).body.url).toContain("pidx-2");
    says = { status: "Completed" };
    expect((await comeBack(orderNumber)).body.paymentStatus).toBe("PAID");
    expect(await tries()).toEqual(["FAILED", "PAID"]);
  });

  it("does not take a second payment while the first is unclear, and flags one that arrives twice", async () => {
    const { orderNumber } = (await place("ESEWA")).body;
    await pay(orderNumber);
    says = "down";
    expect((await comeBack(orderNumber)).body).toMatchObject({ paymentStatus: "UNPAID", paymentUnclear: true });
    expect((await pay(orderNumber)).status).toBe(409);
    says = { status: "PENDING" };
    await pay(orderNumber); // two pages open at eSewa now
    says = { status: "COMPLETE" };
    expect((await comeBack(orderNumber)).body).toMatchObject({ paymentStatus: "PAID", moneyToCheck: true });
    expect((await tries()).sort()).toEqual(["PAID", "REVIEW"]);
    expect(await stock()).toMatchObject({ stockQuantity: 2, reservedQuantity: 0 });
  });

  it("the timer finds a payment whose customer closed the page, and money for a cancelled order", async () => {
    const paid = (await place("ESEWA")).body;
    await pay(paid.orderNumber);
    says = { status: "COMPLETE" };
    const soon = new Date(Date.now() + 10 * 60_000);
    await checkOpenPayments(soon);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: paid.id } })).orderStatus).toBe("CONFIRMED");

    const late = (await place("ESEWA")).body;
    await pay(late.orderNumber);
    const manager = await loginAs(app, await createStaffUser({ role: "MANAGER" }));
    await request(app).post(`/api/orders/${late.id}/status`).set("Cookie", manager).send({ action: "cancel" });
    await checkOpenPayments(soon);
    expect(await prisma.order.findUniqueOrThrow({ where: { id: late.id } })).toMatchObject({ orderStatus: "CANCELLED", paymentStatus: "UNPAID" });
    expect((await alerts()).at(-1)).toBe("PAYMENT_PROBLEM");
    expect(await stock()).toEqual({ stockQuantity: 2, reservedQuantity: 0, availableQuantity: 2 });
  });

  it("asks once more before an unpaid order expires, and waits up to a day for an answer", async () => {
    const hours = (n: number) => new Date(Date.now() + n * 3_600_000);
    const paid = (await place("KHALTI")).body;
    await pay(paid.orderNumber);
    says = { status: "Completed" };
    expect(await cancelExpiredOrders(hours(49))).toEqual([]);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: paid.id } })).paymentStatus).toBe("PAID");

    const unpaid = (await place("KHALTI")).body;
    await pay(unpaid.orderNumber);
    says = "down";
    expect(await cancelExpiredOrders(hours(49))).toEqual([]);
    expect(await cancelExpiredOrders(hours(73))).toEqual([unpaid.id]);
  });
});
