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
  // The seed always creates one; these tests start from the same state it leaves.
  await prisma.theme.create({
    data: { name: "Default", isDefault: true, colors: {}, fonts: {}, layout: [] },
  });
  admin = await loginAs(app, await createStaffUser({ role: "ADMIN" }));
});
afterAll(() => prisma.$disconnect());

const store = { storeName: "KANUNG", contactPhone: "01-5550000", address: "New Road, Kathmandu", bankName: "Nabil Bank", bankAccountName: "Kanung Pvt Ltd", bankAccountNumber: "0101017500123" };

const theme = {
  name: "Default",
  colors: { primary: "#7A1F3D", accent: "#C08A2E", background: "#FFFDF8", text: "#222222" },
  fonts: { heading: "'Palatino Linotype', Palatino, serif", body: "system-ui, sans-serif" },
  logoUrl: null,
  bannerUrl: "/uploads/2f6c1b9e-banner.jpg",
  announcementText: "Dashain sale: 10% off kurtas",
  activation: { mode: "off" as const },
  layout: [
    { type: "hero" as const, show: true, title: "Everyday clothes, from T-shirts to kurta sets", subtitle: "See every size and colour we have in the shop right now." },
    { type: "categories" as const, show: true },
    { type: "newArrivals" as const, show: true },
  ],
};

describe("Appearance: store and the default theme", () => {
  it("an admin saves store details, and separately the default theme; the shop sees both", async () => {
    expect((await request(app).put("/api/settings/appearance").set("Cookie", admin).send(store)).status).toBe(200);
    const { id } = (await request(app).get("/api/settings/appearance").set("Cookie", admin)).body.themes[0];
    expect((await request(app).put(`/api/settings/themes/${id}`).set("Cookie", admin).send(theme)).status).toBe(200);

    const shop = await request(app).get("/api/shop/theme");
    expect(shop.body).toMatchObject({ colors: theme.colors, fonts: theme.fonts, bannerUrl: theme.bannerUrl, announcementText: theme.announcementText, storeName: "KANUNG", themeName: "Default", layout: theme.layout });
    const settings = await prisma.siteSettings.findUniqueOrThrow({ where: { key: "default" } });
    expect(settings.bankAccountNumber).toBe("0101017500123");
  });

  it("refuses a bad colour or an outside image, and managers cannot change it", async () => {
    const { id } = (await request(app).get("/api/settings/appearance").set("Cookie", admin)).body.themes[0];
    const bad = await request(app)
      .put(`/api/settings/themes/${id}`)
      .set("Cookie", admin)
      .send({ ...theme, colors: { ...theme.colors, primary: "red" }, logoUrl: "https://example.com/x.png" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(["colors.primary", "logoUrl"]);

    const manager = await loginAs(app, await createStaffUser({ role: "MANAGER" }));
    expect((await request(app).put(`/api/settings/themes/${id}`).set("Cookie", manager).send(theme)).status).toBe(403);
  });
});

describe("Appearance: occasion themes", () => {
  it("creates a theme, turns it on by hand, and the shop shows it instead of the default", async () => {
    const created = await request(app).post("/api/settings/themes").set("Cookie", admin).send({ name: "Dashain" });
    expect(created.status).toBe(201);
    const dashain = created.body.themes.find((t: { name: string }) => t.name === "Dashain");
    expect(dashain.live).toBe(false);

    const saved = await request(app)
      .put(`/api/settings/themes/${dashain.id}`)
      .set("Cookie", admin)
      .send({ ...theme, name: "Dashain", activation: { mode: "on" } });
    expect(saved.status).toBe(200);
    const list: { id: string; name: string; live: boolean }[] = saved.body.themes;
    expect(list.find((t) => t.name === "Dashain")?.live).toBe(true);
    expect(list.find((t) => t.name === "Default")?.live).toBe(false);

    const shop = await request(app).get("/api/shop/theme");
    expect(shop.body.themeName).toBe("Dashain");
  });

  it("a schedule in the past does not show, but one covering today does, and only one theme is on at a time", async () => {
    const today = new Date().toISOString().slice(0, 10);
    const past = "2000-01-01";

    const created = await request(app).post("/api/settings/themes").set("Cookie", admin).send({ name: "Winter" });
    const winter = created.body.themes.find((t: { name: string }) => t.name === "Winter");
    await request(app)
      .put(`/api/settings/themes/${winter.id}`)
      .set("Cookie", admin)
      .send({ ...theme, name: "Winter", activation: { mode: "scheduled", startsAt: past, endsAt: past } });

    let shop = await request(app).get("/api/shop/theme");
    expect(shop.body.themeName).toBe("Default");

    const scheduled = await request(app)
      .put(`/api/settings/themes/${winter.id}`)
      .set("Cookie", admin)
      .send({ ...theme, name: "Winter", activation: { mode: "scheduled", startsAt: today, endsAt: today } });
    expect(scheduled.status).toBe(200);

    shop = await request(app).get("/api/shop/theme");
    expect(shop.body.themeName).toBe("Winter");
  });

  it("refuses two themes with the same name, and an end date before the start date", async () => {
    await request(app).post("/api/settings/themes").set("Cookie", admin).send({ name: "Tihar" });
    const clash = await request(app).post("/api/settings/themes").set("Cookie", admin).send({ name: "Tihar" });
    expect(clash.status).toBe(409);

    const { id } = (await request(app).get("/api/settings/appearance").set("Cookie", admin)).body.themes.find((t: { name: string }) => t.name === "Tihar");
    const bad = await request(app)
      .put(`/api/settings/themes/${id}`)
      .set("Cookie", admin)
      .send({ ...theme, name: "Tihar", activation: { mode: "scheduled", startsAt: "2026-12-20", endsAt: "2026-12-10" } });
    expect(bad.status).toBe(400);
  });
});

describe("Appearance: home page layout", () => {
  it("hides a section and reorders the rest, and the shop reflects it", async () => {
    const { id } = (await request(app).get("/api/settings/appearance").set("Cookie", admin)).body.themes[0];
    const layout = [
      { type: "categories" as const, show: true },
      { type: "newArrivals" as const, show: false },
      { type: "hero" as const, show: true, title: "New look", subtitle: "New subtext" },
    ];
    const saved = await request(app)
      .put(`/api/settings/themes/${id}`)
      .set("Cookie", admin)
      .send({ ...theme, layout });
    expect(saved.status).toBe(200);

    const shop = await request(app).get("/api/shop/theme");
    expect(shop.body.layout).toEqual(layout);
  });

  it("refuses a layout missing one of the three sections", async () => {
    const { id } = (await request(app).get("/api/settings/appearance").set("Cookie", admin)).body.themes[0];
    const bad = await request(app)
      .put(`/api/settings/themes/${id}`)
      .set("Cookie", admin)
      .send({ ...theme, layout: [{ type: "categories", show: true }, { type: "newArrivals", show: true }] });
    expect(bad.status).toBe(400);
  });
});
