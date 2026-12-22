import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { createStaffUser, loginAs, TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET, uploadDir: mkdtempSync(join(tmpdir(), "kanung-photos-")) });
const vector = "A".repeat(1023) + "w";
let admin: string;

beforeEach(async () => {
  await resetDatabase(prisma);
  admin = await loginAs(app, await createStaffUser({ role: "ADMIN" }));
  const category = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  for (const [n, status] of [[1, "ACTIVE"], [2, "ARCHIVED"]] as const)
    await prisma.product.create({
      data: {
        productCode: `KAN-00000${n}`,
        name: `Shirt ${n}`,
        slug: `shirt-${n}`,
        categoryId: category.id,
        basePrice: 99_900,
        status,
        images: { create: [{ url: `/uploads/a${n}.jpg` }, { url: `/uploads/b${n}.jpg`, sortOrder: 1 }] },
        variants: { create: [{ size: "M", color: "Black", sku: `KAN-00000${n}-M-BLK`, costPrice: 0, stockQuantity: 3, availableQuantity: 3 }] },
      },
    });
});
afterAll(() => prisma.$disconnect());

describe("photo fingerprints for Find by photo", () => {
  it("saves fingerprints, lists photos still missing one, and gives the till only products in use", async () => {
    const missing = async () => (await request(app).get("/api/products/photoprints/missing").set("Cookie", admin)).body.urls;
    expect(await missing()).toEqual(expect.arrayContaining(["/uploads/a1.jpg", "/uploads/b1.jpg"]));
    expect(await missing()).toHaveLength(2); // the archived product's photos are left out

    expect((await request(app).post("/api/products/photoprints").set("Cookie", admin).send({ url: "/uploads/a1.jpg", vector: "short" })).status).toBe(400);
    for (const url of ["/uploads/a1.jpg", "/uploads/a1.jpg", "/uploads/a2.jpg"])
      expect((await request(app).post("/api/products/photoprints").set("Cookie", admin).send({ url, vector })).status).toBe(201); // a second save replaces
    expect(await missing()).toEqual(["/uploads/b1.jpg"]);

    const { items } = (await request(app).get("/api/pos/photoprints").set("Cookie", admin)).body;
    expect(items).toEqual([
      expect.objectContaining({
        photos: [{ url: "/uploads/a1.jpg", vector }],
        variants: [expect.objectContaining({ sku: "KAN-000001-M-BLK", price: 99_900, availableQuantity: 3, productName: "Shirt 1" })],
      }),
    ]);
  });

  it("keeps a fingerprint sent with a photo added by Import products", async () => {
    const product = await prisma.product.findFirstOrThrow({ where: { productCode: "KAN-000001" } });
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const res = await request(app)
      .post(`/api/products/${product.id}/photos?position=5&vector=${encodeURIComponent(vector)}`)
      .set("Cookie", admin)
      .set("Content-Type", "image/png")
      .send(png);
    expect(res.status).toBe(201);
    const image = await prisma.productImage.findFirstOrThrow({ where: { productId: product.id, sortOrder: 5 } });
    expect(await prisma.photoPrint.findUnique({ where: { url: image.url } })).toMatchObject({ vector });
  });
});
