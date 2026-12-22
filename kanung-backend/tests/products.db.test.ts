import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { nextProductCode, slugify } from "../src/services/product.service.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

// The background-removal model may be installed on this PC; loading it takes longer than these tests should.

let uploadDir: string;
let app: ReturnType<typeof createApp>;
let cookie: string;
let categoryId: string;

const product = (overrides: object = {}) => ({
  name: "Black T-Shirt",
  categoryId,
  brand: "Kanung",
  price: 99_900,
  costPrice: 50_000,
  images: [],
  variants: [
    { size: "M", color: "Black", openingStock: 4 },
    { size: "L", color: "Black", openingStock: 0 },
  ],
  ...overrides,
});

beforeAll(async () => {
  uploadDir = await mkdtemp(path.join(tmpdir(), "kanung-uploads-"));
  app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET, uploadDir });
});

beforeEach(async () => {
  await resetDatabase(prisma);
  cookie = await loginAs(app, await createStaffUser({ role: "MANAGER" }));
  categoryId = (await prisma.category.create({ data: { name: "T-Shirts", slug: "t-shirts" } })).id;
});

afterAll(async () => {
  await rm(uploadDir, { recursive: true, force: true });
  await prisma.$disconnect();
});

const post = (body: object) => request(app).post("/api/products").set("Cookie", cookie).send(body);

describe("products", () => {
  it("creates a product with generated codes, a variant grid and opening stock", async () => {
    const res = await post(product());

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ productCode: "KAN-000001", slug: "black-t-shirt", basePrice: 99_900, status: "ACTIVE" });
    expect(res.body.variants.map((v: { sku: string }) => v.sku)).toEqual(["KAN-000001-M-BLA", "KAN-000001-L-BLA"]);
    expect(res.body.variants[0]).toMatchObject({ stockQuantity: 4, availableQuantity: 4, costPrice: 50_000 });
    const movements = await prisma.stockMovement.findMany();
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({ type: "IN", reason: "OPENING", quantity: 4 });
  });

  it("gives the next code and a unique slug to a second product with the same name, and warns about the name", async () => {
    await post(product());
    const second = await post(product({ brand: "Other" }));

    expect(second.body).toMatchObject({ productCode: "KAN-000002", slug: "black-t-shirt-2" });
    const similar = await request(app).get("/api/products/similar").query({ name: "black t-shirt" }).set("Cookie", cookie);
    expect(similar.body.items).toHaveLength(2);
  });

  it("finds products by name, code or SKU and hides archived ones", async () => {
    const created = (await post(product())).body;
    await post(product({ name: "Blue Jeans", variants: [{ size: "32", color: "Blue" }] }));
    const search = (q: string) => request(app).get("/api/products").query({ search: q }).set("Cookie", cookie);

    expect((await search("jeans")).body.items.map((p: { name: string }) => p.name)).toEqual(["Blue Jeans"]);
    expect((await search("KAN-000001-M")).body.items[0]).toMatchObject({ name: "Black T-Shirt", stock: 4, variantCount: 2 });

    await request(app).put(`/api/products/${created.id}`).set("Cookie", cookie).send(product({ status: "ARCHIVED" }));
    expect((await search("shirt")).body.items).toHaveLength(0);
    const withArchived = await request(app).get("/api/products").query({ search: "shirt", archived: "true" }).set("Cookie", cookie);
    expect(withArchived.body.items[0].status).toBe("ARCHIVED");
  });

  it("edits a product and adds a new colour without touching existing stock", async () => {
    const created = (await post(product())).body;
    const res = await request(app)
      .put(`/api/products/${created.id}`)
      .set("Cookie", cookie)
      .send(product({ price: 120_000, variants: [...product().variants, { size: "M", color: "White", openingStock: 2 }] }));

    expect(res.status).toBe(200);
    expect(res.body.basePrice).toBe(120_000);
    expect(res.body.variants).toHaveLength(3);
    expect(res.body.variants[0].stockQuantity).toBe(4);
    expect(res.body.variants[2]).toMatchObject({ sku: "KAN-000001-M-WHI", stockQuantity: 2 });
  });

  it("refuses an unknown category, a missing price and a cashier", async () => {
    const badCategory = await post(product({ categoryId: "000000000000000000000000" }));
    expect(badCategory.status).toBe(400);
    expect(badCategory.body.error.details[0].field).toBe("categoryId");

    expect((await post(product({ price: undefined }))).status).toBe(400);

    const cashier = await loginAs(app, await createStaffUser({ role: "CASHIER" }));
    expect((await request(app).get("/api/products").set("Cookie", cashier)).status).toBe(403);
  });

  it("saves an uploaded photo and serves it", async () => {
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const res = await request(app).post("/api/uploads").set("Cookie", cookie).set("Content-Type", "image/jpeg").send(bytes);

    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(/^\/uploads\/.+\.jpg$/);
    expect(await readFile(path.join(uploadDir, path.basename(res.body.url)))).toEqual(bytes);
    expect((await request(app).get(res.body.url)).status).toBe(200);

    const text = await request(app).post("/api/uploads").set("Cookie", cookie).set("Content-Type", "text/plain").send("hi");
    expect(text.status).toBe(400);
  });
});

describe("bulk import (step 21)", () => {
  const send = (path: string, body: object, as = cookie) => request(app).post(`/api${path}`).set("Cookie", as).send(body);
  const item = (overrides: object = {}) => ({
    code: "tsh-001",
    name: "Plain Tee",
    categoryId,
    price: 99_900,
    costPrice: 50_000,
    variants: [
      { size: "M", color: "Black", openingStock: 4, costPrice: 50_000, lowStockThreshold: 2 },
      { size: "XXL", color: "Black", openingStock: 0, price: 119_900, costPrice: 60_000 },
    ],
    ...overrides,
  });

  it("adds an item as a draft under the owner's code, and the same item twice adds nothing", async () => {
    const first = await send("/products/import", item());
    expect(first.status).toBe(201);
    expect(await prisma.product.findFirstOrThrow({ include: { variants: { orderBy: { size: "asc" } } } })).toMatchObject({
      productCode: "TSH-001",
      status: "DRAFT",
      variants: [
        { size: "M", price: null, costPrice: 50_000, stockQuantity: 4, availableQuantity: 4, lowStockThreshold: 2 },
        { size: "XXL", price: 119_900, costPrice: 60_000, stockQuantity: 0, lowStockThreshold: 5 },
      ],
    });
    expect((await send("/products/import", item())).status).toBe(409);
    expect(await prisma.product.count()).toBe(1);
    expect(await prisma.stockMovement.findMany()).toMatchObject([{ reason: "OPENING", quantity: 4 }]);
    expect((await request(app).get("/api/products").query({ search: "tsh-001" }).set("Cookie", cookie)).body.items).toHaveLength(1);
    // The system's own codes go on as before.
    expect((await post(product())).body.productCode).toBe("KAN-000001");

    // Editing without touching the cost keeps each size's own cost.
    const edit = { ...product({ costPrice: 50_000 }), variants: item().variants.map(({ size, color }) => ({ size, color })) };
    await request(app).put(`/api/products/${first.body.id}`).set("Cookie", cookie).send(edit).expect(200);
    expect((await prisma.variant.findFirstOrThrow({ where: { size: "XXL" } })).costPrice).toBe(60_000);
  });

  it("saves nothing of an item with a mistake, and is closed to cashiers", async () => {
    const twice = { size: "M", color: "black", openingStock: 1 };
    for (const bad of [{ price: 0 }, { categoryId: "nope" }, { code: "KAN-000009" }, { variants: [twice, { ...twice, color: "Black" }] }]) {
      expect((await send("/products/import", item(bad))).status).toBe(400);
    }
    expect([await prisma.product.count(), await prisma.variant.count(), await prisma.stockMovement.count()]).toEqual([0, 0, 0]);
    const cashier = await loginAs(app, await createStaffUser({ role: "CASHIER" }));
    expect((await send("/products/import", item(), cashier)).status).toBe(403);
  });

  it("puts each photo in its own place once, then publishes chosen drafts", async () => {
    const { id } = (await send("/products/import", item())).body;
    const photo = (position: number, cutout = {}) =>
      request(app).post(`/api/products/${id}/photos`).query({ position, ...cutout }).set("Cookie", cookie).set("Content-Type", "image/jpeg").send(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1]));
    expect((await photo(1)).status).toBe(201);
    expect((await photo(0)).status).toBe(201);
    expect((await photo(1)).body).toEqual({ added: false });
    // The browser's cut-out comes along with its colour; a link to somewhere else is refused.
    expect((await photo(2, { cutoutUrl: "/uploads/b.png", color: "#112233" })).status).toBe(201);
    expect((await photo(3, { cutoutUrl: "https://example.com/b.webp", color: "#112233" })).status).toBe(400);
    expect((await photo(3, { cutoutUrl: "/uploads/b.webp" })).status).toBe(400);
    expect(await prisma.productImage.findFirst({ where: { productId: id, sortOrder: 2 } })).toMatchObject({ cutoutUrl: "/uploads/b.png", color: "#112233" });
    const known = (await send("/products/import/check", { codes: ["TSH-001", "TSH-999"] })).body.items;
    expect(known).toMatchObject([{ id, code: "TSH-001" }]);
    expect(known[0].photos.sort()).toEqual([0, 1, 2]);

    const live = (await post(product({ status: "ARCHIVED" }))).body.id;
    expect((await send("/products/publish", { ids: [id, live] })).body).toEqual({ published: 1 });
    expect((await prisma.product.findUniqueOrThrow({ where: { id } })).status).toBe("ACTIVE");
  });

  it("makes a missing category once, under a main group", async () => {
    const add = () => send("/categories", { name: "Sarees", parentId: categoryId });
    const first = await add();
    expect(first.body).toMatchObject({ name: "Sarees", slug: "t-shirts-sarees", parentId: categoryId });
    expect((await add()).body.id).toBe(first.body.id);
    expect((await send("/categories", { name: "Silk", parentId: first.body.id })).status).toBe(400);
  });
});

describe("product photos with a cut-out (step 10a)", () => {
  const photo = { url: "/uploads/a.jpg", cutoutUrl: "/uploads/a-cutout.webp", color: "#6F0710", useCutout: true };

  it("keeps the cut-out and colour, and the shop shows them only while the switch is on", async () => {
    const created = await post(product({ status: "ACTIVE", images: [photo, "/uploads/b.jpg"] }));
    expect(created.status).toBe(201);
    const shop = () => request(app).get(`/api/shop/products/${created.body.slug}`).then((r) => r.body.images);

    expect(await shop()).toEqual([
      { url: "/uploads/a.jpg", alt: null, showcase: { url: "/uploads/a-cutout.webp", color: "#6F0710" } },
      { url: "/uploads/b.jpg", alt: null, showcase: null },
    ]);

    const put = await request(app).put(`/api/products/${created.body.id}`).set("Cookie", cookie).send(product({ images: [{ ...photo, useCutout: false }] }));
    expect(put.status).toBe(200);
    expect(await shop()).toEqual([{ url: "/uploads/a.jpg", alt: null, showcase: null }]);
  });

  it("refuses a cut-out from anywhere but our own storage", async () => {
    const res = await post(product({ images: [{ ...photo, cutoutUrl: "https://example.com/x.webp" }] }));
    expect(res.status).toBe(400);
    const cloudinary = "https://res.cloudinary.com/kanung/image/upload/v1/kanung/photos/a-cutout.webp";
    expect((await post(product({ name: "Other", images: [{ ...photo, cutoutUrl: cloudinary }] }))).status).toBe(201);
  });
});

describe("codes", () => {
  it("counts up product codes and makes slugs", () => {
    expect(nextProductCode(null)).toBe("KAN-000001");
    expect(nextProductCode("KAN-000099")).toBe("KAN-000100");
    expect(slugify("  Kurta (Cotton) – Red ")).toBe("kurta-cotton-red");
  });
});
