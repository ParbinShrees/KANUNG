import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/config/database.js";
import { TEST_JWT_SECRET } from "./helpers/auth.js";
import { resetDatabase } from "./helpers/db.js";

const app = createApp({ clientUrl: "http://localhost:5173", pingDatabase: async () => {}, jwtSecret: TEST_JWT_SECRET });

async function addProduct(name: string, slug: string, categoryId: string, status: "ACTIVE" | "DRAFT", stock: number) {
  return prisma.product.create({
    data: {
      productCode: `KAN-${slug}`,
      name,
      slug,
      categoryId,
      basePrice: 99_900,
      status,
      variants: { create: [{ size: "M", color: "Black", sku: `${slug}-M`, costPrice: 40_000, stockQuantity: stock, availableQuantity: stock }] },
    },
  });
}

beforeEach(async () => {
  await resetDatabase(prisma);
  const women = await prisma.category.create({ data: { name: "Women", slug: "women" } });
  const kurtas = await prisma.category.create({ data: { name: "Kurtas", slug: "women-kurtas", parentId: women.id } });
  const men = await prisma.category.create({ data: { name: "Men", slug: "men" } });
  await addProduct("Cotton Kurta", "cotton-kurta", kurtas.id, "ACTIVE", 2);
  await addProduct("Linen Shirt", "linen-shirt", men.id, "ACTIVE", 0);
  await addProduct("Secret Draft", "secret-draft", men.id, "DRAFT", 5);
});
afterAll(() => prisma.$disconnect());

describe("public shop API", () => {
  it("lists only active products, without signing in, and filters by a parent category", async () => {
    const all = await request(app).get("/api/shop/products");
    expect(all.status).toBe(200);
    expect(all.body.items.map((p: { name: string }) => p.name).sort()).toEqual(["Cotton Kurta", "Linen Shirt"]);
    expect(all.body.items.find((p: { name: string }) => p.name === "Linen Shirt").inStock).toBe(false);

    const women = await request(app).get("/api/shop/products").query({ category: "women" });
    expect(women.body.items.map((p: { name: string }) => p.name)).toEqual(["Cotton Kurta"]);
    expect((await request(app).get("/api/shop/products").query({ search: "linen" })).body.items).toHaveLength(1);
  });

  it("shows a product by slug with stock per variant, never the cost price, and hides drafts", async () => {
    const res = await request(app).get("/api/shop/products/cotton-kurta");
    expect(res.status).toBe(200);
    expect(res.body.variants[0]).toMatchObject({ size: "M", color: "Black", price: 99_900, availableQuantity: 2 });
    expect(JSON.stringify(res.body)).not.toContain("costPrice");

    expect((await request(app).get("/api/shop/products/secret-draft")).status).toBe(404);
  });
});
