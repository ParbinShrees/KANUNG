import type { Role } from "@prisma/client";
import express from "express";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { requireAuth, requireRole } from "../src/middleware/auth.js";
import { errorHandler } from "../src/middleware/error-handler.js";
import { ACCESS, areasFor, type Area } from "../src/services/access.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

// The PRD role table (R-5), written out by hand so the test does not just repeat ACCESS.
const ALL_AREAS: Area[] = ["settings", "staff", "products", "orders", "reports", "stockAdjust", "stockMove", "pos", "payments"];
const ALLOWED: Record<Role, Area[]> = {
  ADMIN: ALL_AREAS,
  // L-8 (Q-5): MANAGER may open the POS, but payments stay ADMIN and CASHIER.
  MANAGER: ["products", "orders", "reports", "stockAdjust", "stockMove", "pos"],
  CASHIER: ["pos", "payments"],
  STAFF: ["stockMove"],
};
const ROLES = Object.keys(ALLOWED) as Role[];

const realApp = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });

// A test-only app: one route per area, guarded the way real routes will be.
const areaApp = express();
const auth = requireAuth({ jwtSecret: TEST_JWT_SECRET, secureCookie: false });
for (const area of ALL_AREAS) {
  areaApp.get(`/area/${area}`, auth, requireRole(...ACCESS[area]), (_req, res) => {
    res.json({ area });
  });
}
areaApp.use(errorHandler);

beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

describe("R-5 role checks", () => {
  it("ACCESS covers exactly the PRD areas", () => {
    expect(Object.keys(ACCESS).sort()).toEqual([...ALL_AREAS].sort());
  });

  it.each(ROLES)("%s is allowed exactly in its areas and refused elsewhere", async (role) => {
    const cookie = await loginAs(realApp, await createStaffUser({ role }));

    for (const area of ALL_AREAS) {
      const res = await request(areaApp).get(`/area/${area}`).set("Cookie", cookie);
      if (ALLOWED[role].includes(area)) {
        expect(res.status, `${role} -> ${area}`).toBe(200);
      } else {
        expect(res.status, `${role} -> ${area}`).toBe(403);
        expect(res.body.error).toMatchObject({ code: "FORBIDDEN", details: null });
        for (const roleName of ROLES) expect(res.body.error.message.toUpperCase()).not.toContain(roleName);
      }
    }
  });

  it.each(ROLES)("login and me return the areas of a %s", async (role) => {
    const user = await createStaffUser({ role });
    const loginRes = await request(realApp).post("/api/auth/login").send({ email: user.email, password: user.password });

    expect([...loginRes.body.areas].sort()).toEqual([...ALLOWED[role]].sort());
  });

  it("areasFor gives MANAGER pos and not payments (L-8)", () => {
    expect(areasFor("MANAGER")).toContain("pos");
    expect(areasFor("MANAGER")).not.toContain("payments");
    expect(ROLES.filter((role) => areasFor(role).includes("payments")).sort()).toEqual(["ADMIN", "CASHIER"]);
    expect(ROLES.filter((role) => areasFor(role).includes("pos")).sort()).toEqual(["ADMIN", "CASHIER", "MANAGER"]);
  });

  it("requires a session before the role check", async () => {
    const res = await request(areaApp).get("/area/pos");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("a role change applies on the next request with the old cookie (R-13)", async () => {
    const user = await createStaffUser({ role: "STAFF" });
    const cookie = await loginAs(realApp, user);
    expect((await request(areaApp).get("/area/products").set("Cookie", cookie)).status).toBe(403);

    await prisma.user.update({ where: { id: user.id }, data: { role: "MANAGER" } });

    expect((await request(areaApp).get("/area/products").set("Cookie", cookie)).status).toBe(200);
    const me = await request(realApp).get("/api/auth/me").set("Cookie", cookie);
    expect(me.body.role).toBe("MANAGER");
    expect([...me.body.areas].sort()).toEqual([...ALLOWED.MANAGER].sort());
  });
});
