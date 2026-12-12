import bcrypt from "bcryptjs";
import { decodeJwt, decodeProtectedHeader, SignJWT } from "jose";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedDatabase } from "../prisma/seed.js";
import { parseSeedEnv } from "../prisma/seed-env.js";
import { createApp, type AppOptions } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { setPassword } from "../src/repositories/user.repository.js";
import { createStaffUser, loginAs, sessionCookie, TEST_JWT_SECRET, TEST_PASSWORD } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const EIGHT_HOURS_S = 8 * 60 * 60;

const makeApp = (options: Partial<AppOptions> = {}) =>
  createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET, ...options });

const login = (app: ReturnType<typeof makeApp>, body: object) => request(app).post("/api/auth/login").send(body);

/** A token signed like ours but with any claims, to fake expired or foreign sessions. `sv: undefined` leaves it out. */
const signToken = (sub: string, exp: number, secret = TEST_JWT_SECRET, claims: { sv?: unknown } = { sv: 0 }) =>
  new SignJWT(claims as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setExpirationTime(exp)
    .sign(new TextEncoder().encode(secret));

const cookieOf = (res: request.Response) => sessionCookie(res)!.split(";")[0];
const sessionVersionOf = async (id: string) => (await prisma.user.findUnique({ where: { id } }))?.sessionVersion;

const nowS = () => Math.floor(Date.now() / 1000);

beforeEach(() => resetDatabase(prisma));
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});
afterAll(() => prisma.$disconnect());

describe("R-1 sign in", () => {
  it("returns the session user and sets the cookie", async () => {
    const user = await createStaffUser({ role: "MANAGER" });

    const res = await login(makeApp(), { email: user.email, password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: user.id,
      name: user.name,
      email: user.email,
      role: "MANAGER",
      areas: expect.any(Array),
      mustChangePassword: false,
    });
    expect(sessionCookie(res)).toBeDefined();
  });

  it("matches the email ignoring case and surrounding spaces", async () => {
    const user = await createStaffUser({ email: "mixed@kanung.test" });

    const res = await login(makeApp(), { email: "  MiXeD@Kanung.TEST ", password: TEST_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(user.id);
  });

  it("does not trim the password", async () => {
    const user = await createStaffUser();

    const res = await login(makeApp(), { email: user.email, password: ` ${TEST_PASSWORD} ` });

    expect(res.status).toBe(401);
  });

  it("gives 401 INVALID_CREDENTIALS and no cookie for a wrong password", async () => {
    const user = await createStaffUser();

    const res = await login(makeApp(), { email: user.email, password: "wrong-password" });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({ code: "INVALID_CREDENTIALS", details: null });
    expect(sessionCookie(res)).toBeUndefined();
  });

  it("gives the same body for an unknown email as for a wrong password (R-12)", async () => {
    const user = await createStaffUser();
    const app = makeApp();

    const wrongPassword = await login(app, { email: user.email, password: "wrong-password" });
    const unknownEmail = await login(app, { email: "nobody@kanung.test", password: "wrong-password" });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it("still compares a hash for an unknown email (R-12)", async () => {
    const compare = vi.spyOn(bcrypt, "compare");

    await login(makeApp(), { email: "nobody@kanung.test", password: "some-password" });

    expect(compare).toHaveBeenCalledTimes(1);
  });

  it("gives 403 ACCOUNT_DISABLED and no cookie for a deactivated user with the right password", async () => {
    const user = await createStaffUser({ active: false });

    const res = await login(makeApp(), { email: user.email, password: TEST_PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("ACCOUNT_DISABLED");
    expect(sessionCookie(res)).toBeUndefined();
  });

  it("does not reveal a deactivated account without the right password", async () => {
    const user = await createStaffUser({ active: false });

    const res = await login(makeApp(), { email: user.email, password: "wrong-password" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it.each([
    ["an empty body", {}, ["email", "password"]],
    ["a missing password", { email: "a@kanung.test" }, ["password"]],
    ["a missing email", { password: "x" }, ["email"]],
    ["an invalid email", { email: "not-an-email", password: "x" }, ["email"]],
    ["an email over 254 characters", { email: `${"a".repeat(250)}@kanung.test`, password: "x" }, ["email"]],
    ["a password over 128 characters", { email: "a@kanung.test", password: "x".repeat(129) }, ["password"]],
    ["an empty password", { email: "a@kanung.test", password: "" }, ["password"]],
  ])("gives 400 VALIDATION_ERROR for %s", async (_name, body, fields) => {
    const res = await login(makeApp(), body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((detail: { field: string }) => detail.field).sort()).toEqual(fields);
  });

  it("ignores a role sent to login", async () => {
    const user = await createStaffUser({ role: "STAFF" });

    const res = await login(makeApp(), { email: user.email, password: TEST_PASSWORD, role: "ADMIN" });

    expect(res.status).toBe(200);
    expect(res.body.role).toBe("STAFF");
    expect((await prisma.user.findUnique({ where: { id: user.id } }))?.role).toBe("STAFF");
  });

  it("lets the seed admin sign in", async () => {
    const seedEnv = parseSeedEnv({ SEED_ADMIN_EMAIL: "Owner@Kanung.local", SEED_ADMIN_PASSWORD: "seed-password" });
    await seedDatabase(prisma, seedEnv);

    const res = await login(makeApp(), { email: "Owner@Kanung.local", password: "seed-password" });

    expect(res.status).toBe(200);
    expect(res.body.role).toBe("ADMIN");
    expect(res.body.mustChangePassword).toBe(true);
  });
});

describe("R-2 session, me, logout", () => {
  it("me returns the same fields as login", async () => {
    const user = await createStaffUser({ role: "CASHIER" });
    const app = makeApp();
    const loginRes = await login(app, { email: user.email, password: TEST_PASSWORD });

    const res = await request(app).get("/api/auth/me").set("Cookie", sessionCookie(loginRes)!.split(";")[0]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(loginRes.body);
  });

  it("me without a cookie gives 401 UNAUTHENTICATED", async () => {
    const res = await request(makeApp()).get("/api/auth/me");

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({ code: "UNAUTHENTICATED", details: null });
  });

  it("logout clears the cookie and the next me is 401", async () => {
    const user = await createStaffUser();
    const agent = request.agent(makeApp());
    await agent.post("/api/auth/login").send({ email: user.email, password: TEST_PASSWORD });
    expect((await agent.get("/api/auth/me")).status).toBe(200);

    const res = await agent.post("/api/auth/logout");

    expect(res.status).toBe(204);
    expect(sessionCookie(res)).toMatch(/^kanung_session=;.*Expires=Thu, 01 Jan 1970/);
    expect((await agent.get("/api/auth/me")).status).toBe(401);
  });

  it("logout without a session still succeeds, twice", async () => {
    const app = makeApp();

    expect((await request(app).post("/api/auth/logout")).status).toBe(204);
    expect((await request(app).post("/api/auth/logout")).status).toBe(204);
  });
});

describe("R-3 login rate limit", () => {
  async function failFiveTimes(app: ReturnType<typeof makeApp>, email: string, ip = "203.0.113.1") {
    for (let i = 0; i < 5; i++) {
      const res = await login(app, { email, password: "wrong-password" }).set("X-Forwarded-For", ip);
      expect(res.status).toBe(401);
    }
  }

  it("blocks the 6th attempt, even with the right password, with Retry-After", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    await failFiveTimes(app, user.email);

    const res = await login(app, { email: user.email, password: TEST_PASSWORD });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("RATE_LIMITED");
    const retryAfter = res.body.error.details.retryAfterSeconds;
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect(res.headers["retry-after"]).toBe(String(retryAfter));
    expect(sessionCookie(res)).toBeUndefined();
  });

  it("counts concurrent wrong-password attempts, so a parallel burst cannot pass the limit (M-1)", async () => {
    const user = await createStaffUser();
    const app = makeApp();

    const results = await Promise.all(
      Array.from({ length: 10 }, () => login(app, { email: user.email, password: "wrong-password" })),
    );
    const statuses = results.map((res) => res.status);

    expect(statuses.filter((status) => status === 401).length).toBeLessThanOrEqual(5);
    expect(statuses.filter((status) => status === 429).length).toBeGreaterThanOrEqual(5);
    expect(statuses.every((status) => status === 401 || status === 429)).toBe(true);
  });

  it("does not count a disabled account with the right password as a failure", async () => {
    const user = await createStaffUser({ active: false });
    const app = makeApp();

    for (let i = 0; i < 6; i++) {
      expect((await login(app, { email: user.email, password: TEST_PASSWORD })).status).toBe(403);
    }
  });

  it("does not block another email from the same IP", async () => {
    const blocked = await createStaffUser();
    const other = await createStaffUser();
    const app = makeApp();
    await failFiveTimes(app, blocked.email);

    expect((await login(app, { email: other.email, password: TEST_PASSWORD })).status).toBe(200);
  });

  it("does not block the same email from another IP (behind a trusted proxy)", async () => {
    const user = await createStaffUser();
    const app = makeApp({ trustProxy: 1 });
    await failFiveTimes(app, user.email, "203.0.113.1");

    const blocked = await login(app, { email: user.email, password: TEST_PASSWORD }).set("X-Forwarded-For", "203.0.113.1");
    const otherIp = await login(app, { email: user.email, password: TEST_PASSWORD }).set("X-Forwarded-For", "198.51.100.7");

    expect(blocked.status).toBe(429);
    expect(otherIp.status).toBe(200);
  });

  it("counts the email after normalising it", async () => {
    const user = await createStaffUser({ email: "case@kanung.test" });
    const app = makeApp();
    await failFiveTimes(app, " CASE@kanung.test");

    expect((await login(app, { email: user.email, password: TEST_PASSWORD })).status).toBe(429);
  });

  it("works again after one minute", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const user = await createStaffUser();
    const app = makeApp();
    await failFiveTimes(app, user.email);

    vi.setSystemTime(Date.now() + 60_000);

    expect((await login(app, { email: user.email, password: TEST_PASSWORD })).status).toBe(200);
  });
});

describe("R-4 / R-13 authentication on protected routes", () => {
  it("public routes work without a cookie", async () => {
    const app = makeApp();

    expect((await request(app).get("/api/health")).status).toBe(200);
    expect((await request(app).post("/api/auth/login").send({})).status).toBe(400);
  });

  it("an expired token gives 401 SESSION_EXPIRED and clears the cookie", async () => {
    const user = await createStaffUser();
    const token = await signToken(user.id, nowS() - 10);

    const res = await request(makeApp()).get("/api/auth/me").set("Cookie", `kanung_session=${token}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("SESSION_EXPIRED");
    expect(sessionCookie(res)).toMatch(/^kanung_session=;/);
  });

  it("a session older than 8 hours expires", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const cookie = await loginAs(app, user);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + EIGHT_HOURS_S * 1000 + 1000);
    const res = await request(app).get("/api/auth/me").set("Cookie", cookie);

    expect(res.body.error.code).toBe("SESSION_EXPIRED");
  });

  it("a tampered payload, a bad signature and a foreign secret all give the same 401 UNAUTHENTICATED", async () => {
    const user = await createStaffUser();
    const other = await createStaffUser({ role: "ADMIN" });
    const app = makeApp();
    const token = (await loginAs(app, user)).split("=")[1];
    const [header, , signature] = token.split(".");
    const otherPayload = Buffer.from(JSON.stringify({ sub: other.id, exp: nowS() + 3600 })).toString("base64url");
    const tampered = `${header}.${otherPayload}.${signature}`;
    const badSignature = `${token.slice(0, -4)}AAAA`;
    const foreign = await signToken(user.id, nowS() + 3600, "another-secret-that-is-at-least-32-chars");

    const bodies = [];
    for (const bad of [tampered, badSignature, foreign]) {
      const res = await request(app).get("/api/auth/me").set("Cookie", `kanung_session=${bad}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("UNAUTHENTICATED");
      expect(sessionCookie(res)).toMatch(/^kanung_session=;/);
      bodies.push(res.body);
    }
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
  });

  it("a deleted user gives 401 UNAUTHENTICATED", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const cookie = await loginAs(app, user);
    await prisma.user.delete({ where: { id: user.id } });

    const res = await request(app).get("/api/auth/me").set("Cookie", cookie);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("a deactivated user's open session gives 401 ACCOUNT_DISABLED and clears the cookie", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const cookie = await loginAs(app, user);
    await prisma.user.update({ where: { id: user.id }, data: { active: false } });

    const res = await request(app).get("/api/auth/me").set("Cookie", cookie);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("ACCOUNT_DISABLED");
    expect(sessionCookie(res)).toMatch(/^kanung_session=;/);
  });
});

describe("R-14 cookie and token", () => {
  it("sets HttpOnly, SameSite=Lax, Path=/ and an 8 hour lifetime, without Secure in development", async () => {
    const user = await createStaffUser();

    const cookie = sessionCookie(await login(makeApp(), { email: user.email, password: TEST_PASSWORD }))!;

    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain(`Max-Age=${EIGHT_HOURS_S}`);
    expect(cookie).not.toContain("Secure");
  });

  it("adds Secure in production", async () => {
    const user = await createStaffUser();

    const cookie = sessionCookie(await login(makeApp({ secureCookie: true }), { email: user.email, password: TEST_PASSWORD }))!;

    expect(cookie).toContain("Secure");
    expect(cookie).toContain("HttpOnly");
  });

  it("never puts the token in the body of login or me", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const loginRes = await login(app, { email: user.email, password: TEST_PASSWORD });
    const token = sessionCookie(loginRes)!.split(";")[0].split("=")[1];
    const meRes = await request(app).get("/api/auth/me").set("Cookie", `kanung_session=${token}`);

    expect(JSON.stringify(loginRes.body)).not.toContain(token);
    expect(JSON.stringify(meRes.body)).not.toContain(token);
    expect(loginRes.body).not.toHaveProperty("passwordHash");
  });

  it("signs an HS256 token holding only sub, sv and an 8 hour exp", async () => {
    const user = await createStaffUser({ role: "ADMIN" });
    const token = (await loginAs(makeApp(), user)).split("=")[1];

    expect(decodeProtectedHeader(token).alg).toBe("HS256");
    const payload = decodeJwt(token);
    expect(Object.keys(payload).sort()).toEqual(["exp", "sub", "sv"]);
    expect(payload.sub).toBe(user.id);
    expect(payload.sv).toBe(0);
    expect(payload.exp! - nowS()).toBeGreaterThan(EIGHT_HOURS_S - 60);
    expect(payload.exp! - nowS()).toBeLessThanOrEqual(EIGHT_HOURS_S);
  });
});

describe("L-1 / L-2 session version", () => {
  const me = (app: ReturnType<typeof makeApp>, cookie: string) => request(app).get("/api/auth/me").set("Cookie", cookie);

  it("a token with an old sv gives 401 UNAUTHENTICATED and clears the cookie", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const cookie = await loginAs(app, user);
    await prisma.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });

    const res = await me(app, cookie);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect(sessionCookie(res)).toMatch(/^kanung_session=;/);
  });

  it.each([
    ["without sv", {}],
    ["with a non-integer sv", { sv: "0" }],
    ["with a fractional sv", { sv: 0.5 }],
  ])("a token %s gives 401 UNAUTHENTICATED and clears the cookie", async (_name, claims) => {
    const user = await createStaffUser();
    const token = await signToken(user.id, nowS() + 3600, TEST_JWT_SECRET, claims);

    const res = await me(makeApp(), `kanung_session=${token}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect(sessionCookie(res)).toMatch(/^kanung_session=;/);
  });

  it("a deactivated user with an old sv still gets ACCOUNT_DISABLED (active is checked first)", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const cookie = await loginAs(app, user);
    await prisma.user.update({ where: { id: user.id }, data: { active: false, sessionVersion: { increment: 1 } } });

    const res = await me(app, cookie);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("ACCOUNT_DISABLED");
  });

  it("logout makes a copy of the cookie taken before it get 401", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const cookie = await loginAs(app, user);
    const copy = cookie;

    expect((await request(app).post("/api/auth/logout").set("Cookie", cookie)).status).toBe(204);

    const res = await me(app, copy);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect(await sessionVersionOf(user.id)).toBe(1);
  });

  it("logout also ends the user's other sessions", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const first = await loginAs(app, user);
    const second = await loginAs(app, user);

    await request(app).post("/api/auth/logout").set("Cookie", first);

    expect((await me(app, second)).status).toBe(401);
  });

  it("logout without a cookie, with a garbage cookie or with an expired cookie gives 204 and writes nothing", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const expired = await signToken(user.id, nowS() - 10);
    const foreign = await signToken(user.id, nowS() + 3600, "another-secret-that-is-at-least-32-chars");

    for (const cookie of [undefined, "kanung_session=garbage", `kanung_session=${expired}`, `kanung_session=${foreign}`]) {
      const req = request(app).post("/api/auth/logout");
      const res = await (cookie ? req.set("Cookie", cookie) : req);
      expect(res.status).toBe(204);
      expect(sessionCookie(res)).toMatch(/^kanung_session=;/);
    }
    expect(await sessionVersionOf(user.id)).toBe(0);
  });

  it("logout with a stale cookie does not end the current session", async () => {
    const user = await createStaffUser();
    const app = makeApp();
    const stale = await loginAs(app, user);
    await prisma.user.update({ where: { id: user.id }, data: { sessionVersion: { increment: 1 } } });
    const current = await loginAs(app, user);

    expect((await request(app).post("/api/auth/logout").set("Cookie", stale)).status).toBe(204);

    expect((await me(app, current)).status).toBe(200);
    expect(await sessionVersionOf(user.id)).toBe(1);
  });

  it("login and me return mustChangePassword, and never sessionVersion", async () => {
    const user = await createStaffUser();
    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: true, sessionVersion: 3 } });
    const app = makeApp();

    const loginRes = await login(app, { email: user.email, password: TEST_PASSWORD });
    const meRes = await me(app, cookieOf(loginRes));

    expect(loginRes.body.mustChangePassword).toBe(true);
    expect(decodeJwt(cookieOf(loginRes).split("=")[1]).sv).toBe(3);
    expect(meRes.status).toBe(200);
    expect(meRes.body).toEqual(loginRes.body);
    expect(meRes.body).not.toHaveProperty("sessionVersion");
    expect(loginRes.body).not.toHaveProperty("sessionVersion");
  });
});

describe("L-6 mustChangePassword", () => {
  it("a pending user gets 403 PASSWORD_CHANGE_REQUIRED on a protected route, keeps the cookie, and still gets /me", async () => {
    // An ADMIN, so requireRole would allow /api/staff: the 403 comes from requireAuth.
    const user = await createStaffUser({ role: "ADMIN" });
    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: true } });
    const app = makeApp();
    const cookie = await loginAs(app, user);

    const staff = await request(app).get("/api/staff").set("Cookie", cookie);
    expect(staff.status).toBe(403);
    expect(staff.body.error).toMatchObject({ code: "PASSWORD_CHANGE_REQUIRED", details: null });
    expect(sessionCookie(staff)).toBeUndefined();

    const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(200);
    expect(me.body.mustChangePassword).toBe(true);
  });

  it("checks the session first: a pending user with a stale cookie gets 401, not 403", async () => {
    const user = await createStaffUser({ role: "ADMIN" });
    const app = makeApp();
    const cookie = await loginAs(app, user);
    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: true, sessionVersion: { increment: 1 } } });

    const res = await request(app).get("/api/staff").set("Cookie", cookie);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("L-5 change my password", () => {
  const NEW_PASSWORD = "river-stone-42";
  const changePassword = (app: ReturnType<typeof makeApp>, cookie: string | undefined, body: object) => {
    const req = request(app).post("/api/auth/password");
    return (cookie ? req.set("Cookie", cookie) : req).send(body);
  };

  async function pendingAdmin(app: ReturnType<typeof makeApp>) {
    const user = await createStaffUser({ role: "ADMIN" });
    await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: true } });
    return { user, cookie: await loginAs(app, user) };
  }

  it("a pending user changes it: new cookie works, flag cleared, previous and other cookies get 401", async () => {
    const app = makeApp();
    const { user, cookie } = await pendingAdmin(app);
    const otherDevice = await loginAs(app, user);

    const res = await changePassword(app, cookie, { currentPassword: user.password, newPassword: NEW_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: user.id,
      name: user.name,
      email: user.email,
      role: "ADMIN",
      areas: expect.any(Array),
      mustChangePassword: false,
    });
    expect(JSON.stringify(res.body)).not.toContain(NEW_PASSWORD);
    const newCookie = cookieOf(res);
    expect((await request(app).get("/api/staff").set("Cookie", newCookie)).status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({ mustChangePassword: false, sessionVersion: 1 });

    for (const old of [cookie, otherDevice]) {
      const me = await request(app).get("/api/auth/me").set("Cookie", old);
      expect(me.status).toBe(401);
      expect(me.body.error.code).toBe("UNAUTHENTICATED");
    }
  });

  it("afterwards the old password fails at login and the new one works", async () => {
    const app = makeApp();
    const user = await createStaffUser();
    const cookie = await loginAs(app, user);

    expect((await changePassword(app, cookie, { currentPassword: user.password, newPassword: NEW_PASSWORD })).status).toBe(200);

    expect((await login(app, { email: user.email, password: user.password })).status).toBe(401);
    expect((await login(app, { email: user.email, password: NEW_PASSWORD })).status).toBe(200);
  });

  it("a wrong current password gives 400 on currentPassword, no cookie, and changes nothing", async () => {
    const app = makeApp();
    const { user, cookie } = await pendingAdmin(app);

    const res = await changePassword(app, cookie, { currentPassword: "wrong-password", newPassword: NEW_PASSWORD });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details).toEqual([{ field: "currentPassword", reason: "Current password is incorrect" }]);
    expect(sessionCookie(res)).toBeUndefined();
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({ mustChangePassword: true, sessionVersion: 0 });
    expect((await request(app).get("/api/auth/me").set("Cookie", cookie)).status).toBe(200);
    expect((await login(app, { email: user.email, password: user.password })).status).toBe(200);
  });

  it("a new password equal to the current one gives 400 on newPassword", async () => {
    const app = makeApp();
    const user = await createStaffUser({ password: "same-old-secret" });
    const cookie = await loginAs(app, user);

    const res = await changePassword(app, cookie, { currentPassword: "same-old-secret", newPassword: "same-old-secret" });

    expect(res.status).toBe(400);
    expect(res.body.error.details.map((detail: { field: string }) => detail.field)).toEqual(["newPassword"]);
    expect((await prisma.user.findUnique({ where: { id: user.id } }))?.sessionVersion).toBe(0);
  });

  it("the 6th attempt within a minute gives 429 RATE_LIMITED, even with the right password", async () => {
    const app = makeApp();
    const user = await createStaffUser();
    const cookie = await loginAs(app, user);

    for (let i = 0; i < 5; i++) {
      expect((await changePassword(app, cookie, { currentPassword: "wrong-password", newPassword: NEW_PASSWORD })).status).toBe(400);
    }
    const res = await changePassword(app, cookie, { currentPassword: user.password, newPassword: NEW_PASSWORD });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe("RATE_LIMITED");
    expect(res.headers["retry-after"]).toBeDefined();
    expect((await login(app, { email: user.email, password: user.password })).status).toBe(200);
  });

  it.each([
    ["a common", { newPassword: "Kanung@123" }, ["newPassword"]],
    ["a short", { newPassword: "short7!" }, ["newPassword"]],
    ["a missing", {}, ["newPassword"]],
  ])("%s new password gives 400 VALIDATION_ERROR", async (_label, body, fields) => {
    const app = makeApp();
    const user = await createStaffUser();
    const cookie = await loginAs(app, user);

    const res = await changePassword(app, cookie, { currentPassword: user.password, ...body });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((detail: { field: string }) => detail.field)).toEqual(fields);
    expect((await prisma.user.findUnique({ where: { id: user.id } }))?.sessionVersion).toBe(0);
  });

  it("without a cookie gives 401 UNAUTHENTICATED", async () => {
    const res = await changePassword(makeApp(), undefined, { currentPassword: "anything", newPassword: NEW_PASSWORD });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });
});

describe("m-2 change my password racing an admin reset", () => {
  it("an admin reset between the current-password check and the write wins: 401, no cookie, reset kept", async () => {
    const app = makeApp();
    const user = await createStaffUser();
    const cookie = await loginAs(app, user);
    const adminHash = await bcrypt.hash("admin-reset-77", 4);
    // The admin reset lands while the member's new password is being hashed (after the compare, before the write).
    const realHash = bcrypt.hash.bind(bcrypt) as (password: string, rounds: number) => Promise<string>;
    vi.spyOn(bcrypt, "hash").mockImplementationOnce((async (password: string, rounds: number) => {
      await setPassword(user.id, adminHash, { mustChangePassword: true });
      return realHash(password, rounds);
    }) as typeof bcrypt.hash);

    const res = await request(app)
      .post("/api/auth/password")
      .set("Cookie", cookie)
      .send({ currentPassword: user.password, newPassword: "river-stone-42" });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
    expect(sessionCookie(res)).toBeUndefined();
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toMatchObject({ mustChangePassword: true, sessionVersion: 1 });
    expect((await login(app, { email: user.email, password: "river-stone-42" })).status).toBe(401);
    const adminLogin = await login(app, { email: user.email, password: "admin-reset-77" });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.mustChangePassword).toBe(true);
  });
});
