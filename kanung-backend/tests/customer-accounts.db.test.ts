import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const sendMail = vi.hoisted(() => vi.fn(async (_mail: { to: string[]; subject: string; text: string }) => "sent" as const));
vi.mock("../src/lib/mailer.js", () => ({ sendMail }));

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
const PASSWORD = "shop-pass-1234";
let shirt: string;

const cookieOf = (res: request.Response) => ([res.headers["set-cookie"]].flat() as string[]).find((c) => c.startsWith("kanung_customer="))!.split(";")[0];
const signUp = (email: string) =>
  request(app).post("/api/account/signup").send({ name: "Sita Rai", email, phone: "9800000000", password: PASSWORD });
const order = (cookie?: string) => {
  const req = request(app).post("/api/shop/orders");
  if (cookie) req.set("Cookie", cookie);
  return req.send({ customerName: "Sita Rai", customerPhone: "9800000000", shippingAddress: "Ward 4", shippingCity: "Pokhara", items: [{ variantId: shirt, quantity: 1 }] });
};

beforeEach(async () => {
  sendMail.mockClear();
  await resetDatabase(prisma);
  const category = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  const product = await prisma.product.create({
    data: {
      productCode: "KAN-000001",
      name: "Black T-Shirt",
      slug: "black-t-shirt",
      categoryId: category.id,
      basePrice: 999_00,
      status: "ACTIVE",
      variants: { create: [{ size: "M", color: "Black", sku: "KAN-000001-M-BLK", costPrice: 400_00, stockQuantity: 10, availableQuantity: 10 }] },
    },
    include: { variants: true },
  });
  shirt = product.variants[0].id;
});
afterAll(() => prisma.$disconnect());

describe("customer accounts", () => {
  it("signs up, signs in, saves an address and signs out", async () => {
    const created = await signUp("  Sita@Example.com ");
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: expect.any(String), name: "Sita Rai", email: "sita@example.com", phone: "9800000000", address: null, city: null });
    expect(created.body).not.toHaveProperty("passwordHash");
    expect((await signUp("sita@example.com")).body.error.code).toBe("EMAIL_TAKEN");

    expect((await request(app).post("/api/account/login").send({ email: "sita@example.com", password: "wrong-pass-1" })).status).toBe(401);
    const cookie = cookieOf(await request(app).post("/api/account/login").send({ email: "sita@example.com", password: PASSWORD }));

    const saved = await request(app).put("/api/account/address").set("Cookie", cookie).send({ name: "Sita Rai", phone: "9800000000", address: "Ward 4, Lakeside", city: "Pokhara" });
    expect(saved.body).toMatchObject({ address: "Ward 4, Lakeside", city: "Pokhara" });
    expect((await request(app).get("/api/account/me").set("Cookie", cookie)).body.city).toBe("Pokhara");

    expect((await request(app).post("/api/account/logout").set("Cookie", cookie)).status).toBe(204);
    expect((await request(app).get("/api/account/me").set("Cookie", cookie)).status).toBe(401);
  });

  it("links an order to the signed-in customer only, and guests still check out", async () => {
    const sita = cookieOf(await signUp("sita@example.com"));
    const ram = cookieOf(await signUp("ram@example.com"));

    const mine = await order(sita);
    expect(mine.status).toBe(201);
    expect((await order()).status).toBe(201); // guest
    // A customer id in the body is ignored: only the cookie decides.
    const other = await prisma.customer.findUniqueOrThrow({ where: { email: "ram@example.com" } });
    await request(app).post("/api/shop/orders").send({ customerName: "X", customerPhone: "9800000001", shippingAddress: "A", shippingCity: "B", customerId: other.id, items: [{ variantId: shirt, quantity: 1 }] });

    const sitaOrders = await request(app).get("/api/account/orders").set("Cookie", sita);
    expect(sitaOrders.body.items.map((o: { orderNumber: string }) => o.orderNumber)).toEqual([mine.body.orderNumber]);
    expect((await request(app).get("/api/account/orders").set("Cookie", ram)).body.items).toEqual([]);
    expect((await request(app).get("/api/account/orders")).status).toBe(401);
  });

  it("keeps customer and staff sessions apart", async () => {
    const customer = cookieOf(await signUp("sita@example.com"));
    const staff = await loginAs(app, await createStaffUser({ role: "ADMIN" }));

    // A customer token under the staff cookie name, and a staff cookie on customer routes.
    const asStaff = `kanung_session=${customer.split("=")[1]}`;
    expect((await request(app).get("/api/orders").set("Cookie", asStaff)).status).toBe(401);
    expect((await request(app).get("/api/orders").set("Cookie", customer)).status).toBe(401);
    expect((await request(app).get("/api/account/me").set("Cookie", `kanung_customer=${staff.split("=")[1]}`)).status).toBe(401);
  });

  it("resets a forgotten password with a one-time link, and says nothing about unknown emails", async () => {
    await signUp("sita@example.com");
    expect((await request(app).post("/api/account/forgot-password").send({ email: "nobody@example.com" })).status).toBe(204);
    expect(sendMail).not.toHaveBeenCalled();

    expect((await request(app).post("/api/account/forgot-password").send({ email: "sita@example.com" })).status).toBe(204);
    const token = new URL(/http\S+/.exec(sendMail.mock.calls[0][0].text)![0]).searchParams.get("token")!;
    expect(sendMail.mock.calls[0][0].text).toContain("http://localhost:5173/account/reset-password?token=");

    expect((await request(app).post("/api/account/reset-password").send({ token, newPassword: "brand-new-pass-9" })).status).toBe(204);
    expect((await request(app).post("/api/account/reset-password").send({ token, newPassword: "another-pass-77" })).body.error.code).toBe("RESET_LINK_INVALID");
    expect((await request(app).post("/api/account/login").send({ email: "sita@example.com", password: "brand-new-pass-9" })).status).toBe(200);
  });
});
