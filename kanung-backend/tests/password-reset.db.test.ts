import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET, TEST_PASSWORD } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const sendMail = vi.hoisted(() => vi.fn(async (_mail: { to: string[]; subject: string; text: string }) => "sent" as const));
vi.mock("../src/lib/mailer.js", () => ({ sendMail }));

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
const NEW_PASSWORD = "a-brand-new-pass-9";

const forgot = (email: string) => request(app).post("/api/auth/forgot-password").send({ email });
const reset = (token: string, newPassword = NEW_PASSWORD) => request(app).post("/api/auth/reset-password").send({ token, newPassword });
const tokenFromMail = () => new URL(/http\S+/.exec(sendMail.mock.calls.at(-1)![0].text)![0]).searchParams.get("token")!;

beforeEach(async () => {
  sendMail.mockClear();
  await resetDatabase(prisma);
});
afterAll(() => prisma.$disconnect());

describe("forgot password", () => {
  it("emails a one-time link that sets a new password and ends old sessions", async () => {
    const user = await createStaffUser({ email: "cashier@kanung.test", role: "CASHIER" });
    const oldSession = await loginAs(app, { email: user.email, password: TEST_PASSWORD });

    const res = await forgot("  Cashier@Kanung.test ");
    expect(res.status).toBe(204);
    expect(sendMail).toHaveBeenCalledOnce();
    expect(sendMail.mock.calls[0][0].to).toEqual(["cashier@kanung.test"]);
    expect(sendMail.mock.calls[0][0].text).toContain("http://localhost:5173/admin/reset-password?token=");
    const token = tokenFromMail();

    expect((await reset(token)).status).toBe(204);
    expect((await request(app).post("/api/auth/login").send({ email: user.email, password: NEW_PASSWORD })).status).toBe(200);
    expect((await request(app).get("/api/auth/me").set("Cookie", oldSession)).status).toBe(401);

    // Used once: the same link no longer works.
    const again = await reset(token, "another-new-pass-7");
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe("RESET_LINK_INVALID");
  });

  it("answers the same for an unknown or disabled email and sends nothing", async () => {
    const disabled = await createStaffUser({ email: "gone@kanung.test" });
    await prisma.user.update({ where: { id: disabled.id }, data: { active: false } });

    for (const email of ["nobody@kanung.test", "gone@kanung.test"]) {
      const res = await forgot(email);
      expect(res.status).toBe(204);
      expect(res.body).toEqual({});
    }
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("refuses an expired, tampered or session token, and a short password", async () => {
    const user = await createStaffUser();
    await forgot(user.email);
    const token = tokenFromMail();

    expect((await reset(token, "short")).status).toBe(400);
    expect((await reset(`${token}x`)).body.error.code).toBe("RESET_LINK_INVALID");
    const session = (await loginAs(app, { email: user.email, password: TEST_PASSWORD })).split("=")[1];
    expect((await reset(session)).body.error.code).toBe("RESET_LINK_INVALID");

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 61 * 60_000);
    expect((await reset(token)).body.error.code).toBe("RESET_LINK_INVALID");
    vi.useRealTimers();
    expect((await request(app).post("/api/auth/login").send({ email: user.email, password: TEST_PASSWORD })).status).toBe(200);
  });
});
