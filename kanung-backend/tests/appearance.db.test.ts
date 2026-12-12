import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });
let admin: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  admin = await loginAs(app, await createStaffUser({ role: "ADMIN" }));
});
afterAll(() => prisma.$disconnect());

const body = {
  theme: {
    colors: { primary: "#7A1F3D", accent: "#C08A2E", background: "#FFFDF8", text: "#222222" },
    fonts: { heading: "'Palatino Linotype', Palatino, serif", body: "system-ui, sans-serif" },
    logoUrl: null,
    bannerUrl: "/uploads/2f6c1b9e-banner.jpg",
    announcementText: "Dashain sale: 10% off kurtas",
  },
  store: { storeName: "KANUNG", contactPhone: "01-5550000", address: "New Road, Kathmandu", bankName: "Nabil Bank", bankAccountName: "Kanung Pvt Ltd", bankAccountNumber: "0101017500123" },
};

describe("Appearance", () => {
  it("an admin saves colours, fonts, banner, announcement and bank details; the shop sees them", async () => {
    const saved = await request(app).put("/api/settings/appearance").set("Cookie", admin).send(body);
    expect(saved.status).toBe(200);

    const theme = await request(app).get("/api/shop/theme");
    expect(theme.body).toMatchObject({ colors: body.theme.colors, fonts: body.theme.fonts, bannerUrl: body.theme.bannerUrl, announcementText: body.theme.announcementText, storeName: "KANUNG" });
    const settings = await prisma.siteSettings.findUniqueOrThrow({ where: { key: "default" } });
    expect(settings.bankAccountNumber).toBe("0101017500123");
  });

  it("refuses a bad colour or an outside image, and managers cannot change it", async () => {
    const bad = await request(app)
      .put("/api/settings/appearance")
      .set("Cookie", admin)
      .send({ ...body, theme: { ...body.theme, colors: { ...body.theme.colors, primary: "red" }, logoUrl: "https://example.com/x.png" } });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(["theme.colors.primary", "theme.logoUrl"]);

    const manager = await loginAs(app, await createStaffUser({ role: "MANAGER" }));
    expect((await request(app).put("/api/settings/appearance").set("Cookie", manager).send(body)).status).toBe(403);
  });
});
