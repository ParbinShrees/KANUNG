import type { Role } from "@prisma/client";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { AppError } from "../src/lib/app-error.js";
import { updateStaff } from "../src/services/staff.service.js";
import { createStaffUser, loginAs, sessionCookie, TEST_JWT_SECRET } from "./helpers/auth.js";
import { expectApiConventions } from "./helpers/conventions.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });

const STAFF_KEYS = ["active", "createdAt", "email", "id", "mustChangePassword", "name", "role"];

async function signedInAdmin() {
  const admin = await createStaffUser({ role: "ADMIN" });
  return { admin, cookie: await loginAs(app, admin) };
}

const patch = (cookie: string, id: string, body: object) => request(app).patch(`/api/staff/${id}`).set("Cookie", cookie).send(body);

const newStaff = (overrides: object = {}) => ({
  name: "  Sita Sharma  ",
  email: "sita@kanung.test",
  password: "initial-pass",
  role: "CASHIER",
  ...overrides,
});

beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

describe("access to /api/staff", () => {
  it.each([
    ["GET", "/api/staff"],
    ["POST", "/api/staff"],
    ["PATCH", "/api/staff/000000000000000000000000"],
  ])("%s %s without a cookie gives 401 UNAUTHENTICATED", async (method, path) => {
    const res = await request(app)[method.toLowerCase() as "get" | "post" | "patch"](path).send(newStaff());

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it.each<Role>(["MANAGER", "CASHIER", "STAFF"])("a %s gets 403 FORBIDDEN on every staff route", async (role) => {
    const target = await createStaffUser();
    const cookie = await loginAs(app, await createStaffUser({ role }));

    const responses = [
      await request(app).get("/api/staff").set("Cookie", cookie),
      await request(app).post("/api/staff").set("Cookie", cookie).send(newStaff()),
      await patch(cookie, target.id, { role: "ADMIN" }),
    ];

    for (const res of responses) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    }
    expect(await prisma.user.count()).toBe(2);
    expect((await prisma.user.findUnique({ where: { id: target.id } }))?.role).toBe("STAFF");
  });
});

describe("R-7 list and add", () => {
  it("lists every staff member oldest first, without passwordHash", async () => {
    const { admin, cookie } = await signedInAdmin();
    await new Promise((resolve) => setTimeout(resolve, 5));
    const cashier = await createStaffUser({ role: "CASHIER", active: false });

    const res = await request(app).get("/api/staff").set("Cookie", cookie);

    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(["items"]);
    expect(res.body.items.map((item: { id: string }) => item.id)).toEqual([admin.id, cashier.id]);
    expect(Object.keys(res.body.items[0]).sort()).toEqual(STAFF_KEYS);
    expect(res.body.items[1]).toMatchObject({ role: "CASHIER", active: false });
    expect(JSON.stringify(res.body)).not.toContain("passwordHash");
    expectApiConventions(res.body);
  });

  it("with only the seed admin, the list has that one row", async () => {
    const { admin, cookie } = await signedInAdmin();

    const res = await request(app).get("/api/staff").set("Cookie", cookie);

    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].id).toBe(admin.id);
  });

  it("adds an active staff member (201) who can then sign in", async () => {
    const { cookie } = await signedInAdmin();

    const res = await request(app)
      .post("/api/staff")
      .set("Cookie", cookie)
      .send(newStaff({ email: "  Sita@Kanung.TEST ", active: false, passwordHash: "x" }));

    expect(res.status).toBe(201);
    expect(Object.keys(res.body).sort()).toEqual(STAFF_KEYS);
    expect(res.body).toMatchObject({
      name: "Sita Sharma",
      email: "sita@kanung.test",
      role: "CASHIER",
      active: true,
      mustChangePassword: true,
    });
    expectApiConventions(res.body);

    const stored = await prisma.user.findUnique({ where: { id: res.body.id } });
    expect(bcrypt.getRounds(stored!.passwordHash)).toBe(12);

    const login = await request(app).post("/api/auth/login").send({ email: "sita@kanung.test", password: "initial-pass" });
    expect(login.status).toBe(200);
    expect(login.body.role).toBe("CASHIER");
  });

  it("gives 409 EMAIL_TAKEN for an existing email in different letter case", async () => {
    const { cookie } = await signedInAdmin();
    await createStaffUser({ email: "taken@kanung.test" });

    const res = await request(app).post("/api/staff").set("Cookie", cookie).send(newStaff({ email: "TAKEN@Kanung.test" }));

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: "EMAIL_TAKEN" });
    expect(await prisma.user.count()).toBe(2);
  });

  it.each([
    ["a short password", { password: "1234567" }, ["password"]],
    ["a password over 128 characters", { password: "x".repeat(129) }, ["password"]],
    ["an invalid email", { email: "nope" }, ["email"]],
    ["an empty name", { name: "   " }, ["name"]],
    ["a name over 100 characters", { name: "n".repeat(101) }, ["name"]],
    ["an unknown role", { role: "OWNER" }, ["role"]],
  ])("gives 400 VALIDATION_ERROR for %s", async (_label, overrides, fields) => {
    const { cookie } = await signedInAdmin();

    const res = await request(app).post("/api/staff").set("Cookie", cookie).send(newStaff(overrides));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((detail: { field: string }) => detail.field)).toEqual(fields);
    expect(await prisma.user.count()).toBe(1);
  });

  it.each(["Kanung@123", "password123", "12345678"])("gives 400 VALIDATION_ERROR on password for the common password %s (L-7)", async (password) => {
    const { cookie } = await signedInAdmin();

    const res = await request(app).post("/api/staff").set("Cookie", cookie).send(newStaff({ password }));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details).toEqual([
      expect.objectContaining({ field: "password", reason: "This password is too common. Choose another." }),
    ]);
    expect(await prisma.user.count()).toBe(1);
  });

  it("gives 400 with every missing field for an empty body", async () => {
    const { cookie } = await signedInAdmin();

    const res = await request(app).post("/api/staff").set("Cookie", cookie).send({});

    expect(res.status).toBe(400);
    expect(res.body.error.details.map((detail: { field: string }) => detail.field).sort()).toEqual([
      "email",
      "name",
      "password",
      "role",
    ]);
  });
});

describe("R-8 change role", () => {
  it("changes the role, and the member's next sign-in uses it", async () => {
    const { cookie } = await signedInAdmin();
    const member = await createStaffUser({ role: "STAFF" });

    const res = await patch(cookie, member.id, { role: "MANAGER" });

    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(STAFF_KEYS);
    expect(res.body).toMatchObject({ id: member.id, role: "MANAGER", active: true });
    expectApiConventions(res.body);
    const memberCookie = await loginAs(app, member);
    expect((await request(app).get("/api/auth/me").set("Cookie", memberCookie)).body.role).toBe("MANAGER");
  });

  it("is idempotent when the role is unchanged", async () => {
    const { cookie } = await signedInAdmin();
    const member = await createStaffUser({ role: "STAFF" });

    const res = await patch(cookie, member.id, { role: "STAFF" });

    expect(res.status).toBe(200);
    expect(res.body.role).toBe("STAFF");
  });

  it.each([
    ["an unknown role", { role: "OWNER" }],
    ["an empty body", {}],
    ["a non-boolean active", { active: "no" }],
  ])("gives 400 VALIDATION_ERROR for %s", async (_label, body) => {
    const { cookie } = await signedInAdmin();
    const member = await createStaffUser();

    const res = await patch(cookie, member.id, body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it.each(["000000000000000000000000", "not-an-id"])("gives 404 NOT_FOUND for unknown id %s", async (id) => {
    const { cookie } = await signedInAdmin();

    const res = await patch(cookie, id, { role: "MANAGER" });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("an admin may demote themself while another active admin remains, and is signed out (Risk 4)", async () => {
    const { admin, cookie } = await signedInAdmin();
    await createStaffUser({ role: "ADMIN" });

    const res = await patch(cookie, admin.id, { role: "MANAGER" });

    expect(res.status).toBe(200);
    const staff = await request(app).get("/api/staff").set("Cookie", cookie);
    expect(staff.status).toBe(401);
    expect(staff.body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("L-3 staff changes end the member's sessions", () => {
  const me = (cookie: string) => request(app).get("/api/auth/me").set("Cookie", cookie);

  it.each([
    ["a role change", { role: "MANAGER" }, {}],
    ["a reactivate", { active: true }, { active: false }],
  ])("%s makes the old cookie get 401 UNAUTHENTICATED", async (_label, body, setup) => {
    const { cookie } = await signedInAdmin();
    const member = await createStaffUser();
    const memberCookie = await loginAs(app, member);
    // An inactive member cannot sign in, so make them inactive after the cookie exists.
    if ("active" in setup) await prisma.user.update({ where: { id: member.id }, data: setup });

    expect((await patch(cookie, member.id, body)).status).toBe(200);

    const res = await me(memberCookie);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect(sessionCookie(res)).toMatch(/^kanung_session=;/);
  });

  it("a deactivate ends the sessions, and the old cookie still says ACCOUNT_DISABLED", async () => {
    const { cookie } = await signedInAdmin();
    const member = await createStaffUser();
    const memberCookie = await loginAs(app, member);

    expect((await patch(cookie, member.id, { active: false })).status).toBe(200);

    expect((await prisma.user.findUnique({ where: { id: member.id } }))?.sessionVersion).toBe(1);
    const res = await me(memberCookie);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("ACCOUNT_DISABLED");
  });

  it("a cookie copied before deactivate and reactivate gets 401 afterwards (m-1)", async () => {
    const { cookie } = await signedInAdmin();
    const member = await createStaffUser();
    const copy = await loginAs(app, member);

    expect((await patch(cookie, member.id, { active: false })).status).toBe(200);
    expect((await patch(cookie, member.id, { active: true })).status).toBe(200);

    const res = await me(copy);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("a no-op PATCH keeps the session", async () => {
    const { cookie } = await signedInAdmin();
    const member = await createStaffUser({ role: "CASHIER" });
    const memberCookie = await loginAs(app, member);

    expect((await patch(cookie, member.id, { role: "CASHIER", active: true })).status).toBe(200);

    expect((await me(memberCookie)).status).toBe(200);
    expect((await prisma.user.findUnique({ where: { id: member.id } }))?.sessionVersion).toBe(0);
  });

  it("a refused change (LAST_ADMIN) keeps the session", async () => {
    const { admin, cookie } = await signedInAdmin();

    expect((await patch(cookie, admin.id, { role: "MANAGER" })).status).toBe(409);

    expect((await me(cookie)).status).toBe(200);
  });
});

describe("R-9 deactivate and reactivate", () => {
  it("deactivates: listed as inactive, login 403, old cookie 401 ACCOUNT_DISABLED", async () => {
    const { cookie } = await signedInAdmin();
    const member = await createStaffUser();
    const memberCookie = await loginAs(app, member);

    const res = await patch(cookie, member.id, { active: false });

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);
    const list = await request(app).get("/api/staff").set("Cookie", cookie);
    expect(list.body.items.find((item: { id: string }) => item.id === member.id).active).toBe(false);

    const me = await request(app).get("/api/auth/me").set("Cookie", memberCookie);
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe("ACCOUNT_DISABLED");
    expect(sessionCookie(me)).toMatch(/^kanung_session=;/);

    const login = await request(app).post("/api/auth/login").send({ email: member.email, password: member.password });
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe("ACCOUNT_DISABLED");
  });

  it("reactivates: the member signs in again with the old password", async () => {
    const { cookie } = await signedInAdmin();
    const member = await createStaffUser({ active: false });

    const res = await patch(cookie, member.id, { active: true });

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(true);
    expect((await request(app).post("/api/auth/login").send({ email: member.email, password: member.password })).status).toBe(200);
  });

  it("is idempotent when the state is unchanged", async () => {
    const { cookie } = await signedInAdmin();
    const active = await createStaffUser();
    const inactive = await createStaffUser({ active: false });

    expect((await patch(cookie, active.id, { active: true })).body.active).toBe(true);
    expect((await patch(cookie, inactive.id, { active: false })).body.active).toBe(false);
  });

  it("an admin may deactivate themself while another active admin remains, and is signed out", async () => {
    const { admin, cookie } = await signedInAdmin();
    await createStaffUser({ role: "ADMIN" });

    expect((await patch(cookie, admin.id, { active: false })).status).toBe(200);

    const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe("ACCOUNT_DISABLED");
  });
});

describe("R-10 last active admin guard", () => {
  it.each([
    ["demoting", { role: "MANAGER" }],
    ["deactivating", { active: false }],
    ["demoting and deactivating", { role: "STAFF", active: false }],
  ])("refuses %s the only active admin with 409 LAST_ADMIN", async (_label, body) => {
    const { admin, cookie } = await signedInAdmin();

    const res = await patch(cookie, admin.id, body);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("LAST_ADMIN");
    expect(await prisma.user.findUnique({ where: { id: admin.id } })).toMatchObject({ role: "ADMIN", active: true });
  });

  it("does not count a deactivated admin", async () => {
    const { admin, cookie } = await signedInAdmin();
    await createStaffUser({ role: "ADMIN", active: false });

    expect((await patch(cookie, admin.id, { role: "MANAGER" })).body.error.code).toBe("LAST_ADMIN");
    expect((await patch(cookie, admin.id, { active: false })).body.error.code).toBe("LAST_ADMIN");
  });

  it("allows reactivating another admin (only removing rights is guarded)", async () => {
    const { cookie } = await signedInAdmin();
    const other = await createStaffUser({ role: "ADMIN", active: false });

    const res = await patch(cookie, other.id, { active: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ role: "ADMIN", active: true });
  });

  it("keeping the role ADMIN on the only admin is not a removal", async () => {
    const { admin, cookie } = await signedInAdmin();

    expect((await patch(cookie, admin.id, { role: "ADMIN", active: true })).status).toBe(200);
  });

  it("two concurrent demotions of the two admins leave exactly one active admin", async () => {
    for (let round = 0; round < 5; round++) {
      await resetDatabase(prisma);
      const a = await createStaffUser({ role: "ADMIN" });
      const b = await createStaffUser({ role: "ADMIN" });

      // Called on the service: over HTTP, the first demotion could make the second caller's
      // requireRole answer 403 before the guard is even reached.
      const results = await Promise.allSettled([
        updateStaff(a.id, { role: "MANAGER" }),
        updateStaff(b.id, { role: "MANAGER" }),
      ]);

      const rejected = results.filter((result) => result.status === "rejected");
      expect(results.filter((result) => result.status === "fulfilled"), `round ${round}`).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      const reason = (rejected[0] as PromiseRejectedResult).reason;
      expect(reason).toBeInstanceOf(AppError);
      expect(reason).toMatchObject({ status: 409, code: "LAST_ADMIN" });
      expect(await prisma.user.count({ where: { role: "ADMIN", active: true } })).toBe(1);
    }
  });
});

describe("R-14 GET routes change nothing", () => {
  it("calling every GET route leaves the users unchanged", async () => {
    const { cookie } = await signedInAdmin();
    await createStaffUser({ role: "CASHIER" });
    await createStaffUser({ role: "ADMIN", active: false });
    const before = await prisma.user.findMany({ orderBy: { id: "asc" } });

    for (const path of ["/api/health", "/api/auth/me", "/api/staff"]) {
      expect((await request(app).get(path).set("Cookie", cookie)).status).toBe(200);
    }

    expect(await prisma.user.findMany({ orderBy: { id: "asc" } })).toEqual(before);
  });
});

describe("L-4 admin sets a new password", () => {
  const putPassword = (cookie: string, id: string, body: object) =>
    request(app).put(`/api/staff/${id}/password`).set("Cookie", cookie).send(body);
  const signIn = (email: string, password: string) => request(app).post("/api/auth/login").send({ email, password });

  it("resets a cashier: old cookie 401, new password signs in pending, old password fails", async () => {
    const { cookie } = await signedInAdmin();
    const cashier = await createStaffUser({ role: "CASHIER" });
    const cashierCookie = await loginAs(app, cashier);

    const res = await putPassword(cookie, cashier.id, { password: "river-stone-42" });

    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(STAFF_KEYS);
    expect(res.body).toMatchObject({ id: cashier.id, role: "CASHIER", active: true, mustChangePassword: true });
    expect(JSON.stringify(res.body)).not.toContain("river-stone-42");
    expectApiConventions(res.body);

    const old = await request(app).get("/api/auth/me").set("Cookie", cashierCookie);
    expect(old.status).toBe(401);
    expect(old.body.error.code).toBe("UNAUTHENTICATED");

    const fresh = await signIn(cashier.email, "river-stone-42");
    expect(fresh.status).toBe(200);
    expect(fresh.body.mustChangePassword).toBe(true);
    expect((await signIn(cashier.email, cashier.password)).status).toBe(401);
  });

  it.each<Role>(["MANAGER", "CASHIER", "STAFF"])("a %s gets 403 FORBIDDEN and nothing changes", async (role) => {
    const target = await createStaffUser();
    const cookie = await loginAs(app, await createStaffUser({ role }));

    const res = await putPassword(cookie, target.id, { password: "river-stone-42" });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
    expect((await signIn(target.email, target.password)).status).toBe(200);
  });

  it("without a cookie gives 401", async () => {
    const target = await createStaffUser();

    expect((await request(app).put(`/api/staff/${target.id}/password`).send({ password: "river-stone-42" })).status).toBe(401);
  });

  it("refuses the admin's own id with 403 FORBIDDEN and keeps their session and password", async () => {
    const { admin, cookie } = await signedInAdmin();

    const res = await putPassword(cookie, admin.id, { password: "river-stone-42" });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject({ code: "FORBIDDEN", message: "Use Change my password for your own account." });
    expect((await request(app).get("/api/auth/me").set("Cookie", cookie)).status).toBe(200);
    expect((await signIn(admin.email, admin.password)).status).toBe(200);
  });

  it.each(["000000000000000000000000", "not-an-id"])("gives 404 NOT_FOUND for unknown id %s", async (id) => {
    const { cookie } = await signedInAdmin();

    const res = await putPassword(cookie, id, { password: "river-stone-42" });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it.each([
    ["a common password", { password: "Kanung@123" }],
    ["a short password", { password: "short7!" }],
    ["a password over 128 characters", { password: "x".repeat(129) }],
    ["a missing password", {}],
  ])("gives 400 VALIDATION_ERROR on password for %s and changes nothing", async (_label, body) => {
    const { cookie } = await signedInAdmin();
    const target = await createStaffUser();

    const res = await putPassword(cookie, target.id, body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((detail: { field: string }) => detail.field)).toEqual(["password"]);
    expect((await signIn(target.email, target.password)).status).toBe(200);
  });
});
