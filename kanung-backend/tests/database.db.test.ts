import { Prisma } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../src/config/database.js";
import { refusesToOverwrite, seedDatabase } from "../prisma/seed.js";
import { parseSeedEnv } from "../prisma/seed-env.js";
import { resetDatabase } from "./helpers/db.js";

const seedEnv = parseSeedEnv({ SEED_ADMIN_EMAIL: "Admin@Test.local", SEED_ADMIN_PASSWORD: "test-password" });

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

beforeEach(() => resetDatabase(prisma));
afterAll(() => prisma.$disconnect());

describe("seed", () => {
  it("fills the database, and running it again replaces the data instead of adding to it", async () => {
    await seedDatabase(prisma, seedEnv);
    const { adminEmail } = await seedDatabase(prisma, seedEnv);

    expect(adminEmail).toBe("admin@test.local");
    expect(await prisma.category.count()).toBe(8);
    expect(await prisma.product.count()).toBe(6);
    expect(await prisma.variant.count()).toBe(26);
    expect(await prisma.stockMovement.count()).toBe(24);
    expect(await prisma.user.count()).toBe(1);
  });

  it("keeps every variant's stock equal to the sum of its movements", async () => {
    await seedDatabase(prisma, seedEnv);
    const variants = await prisma.variant.findMany({ include: { movements: true } });

    for (const variant of variants) {
      const total = variant.movements.reduce((sum, movement) => sum + movement.quantity, 0);
      expect(total, variant.sku).toBe(variant.stockQuantity);
    }
  });

  it("does not refuse a freshly seeded database, but does once it has a real order or stock change", async () => {
    await seedDatabase(prisma, seedEnv);
    expect(await refusesToOverwrite(prisma)).toBeNull();

    const category = await prisma.category.create({ data: { name: "Test", slug: "test" } });
    const product = await prisma.product.create({
      data: { productCode: "KAN-900001", name: "Test Item", slug: "test-item", categoryId: category.id, basePrice: 1000 },
    });
    const variant = await prisma.variant.create({ data: { productId: product.id, sku: "KAN-900001-M", size: "M", color: "Black", costPrice: 500 } });
    await prisma.stockMovement.create({ data: { variantId: variant.id, type: "IN", reason: "PURCHASE", quantity: 5 } });

    expect(await refusesToOverwrite(prisma)).toMatch(/Refusing to seed/);
  });
});

describe("unique rules", () => {
  async function createProduct(productCode: string, slug: string) {
    const category = await prisma.category.upsert({
      where: { slug: "test" },
      update: {},
      create: { name: "Test", slug: "test" },
    });
    return prisma.product.create({
      data: { productCode, name: "Black T-Shirt", slug, categoryId: category.id, basePrice: 99900 },
    });
  }

  const variant = (productId: string, sku: string, size: string, barcode?: string) => ({
    productId,
    sku,
    size,
    color: "Black",
    barcode,
    costPrice: 50000,
  });

  it("allows many variants without a barcode but rejects a repeated barcode", async () => {
    const product = await createProduct("KAN-100001", "black-t-shirt");
    await prisma.variant.create({ data: variant(product.id, "SKU-1", "S") });
    await prisma.variant.create({ data: variant(product.id, "SKU-2", "M") });
    await prisma.variant.create({ data: variant(product.id, "SKU-3", "L", "9800000000001") });

    await expect(prisma.variant.create({ data: variant(product.id, "SKU-4", "XL", "9800000000001") })).rejects.toSatisfy(
      isUniqueViolation,
    );
  });

  it("rejects the same size and color twice on one product", async () => {
    const product = await createProduct("KAN-100001", "black-t-shirt");
    await prisma.variant.create({ data: variant(product.id, "SKU-1", "M") });

    await expect(prisma.variant.create({ data: variant(product.id, "SKU-2", "M") })).rejects.toSatisfy(isUniqueViolation);
  });

  it("allows two products with the same name, but never the same code, slug or SKU", async () => {
    const first = await createProduct("KAN-100001", "black-t-shirt");
    await createProduct("KAN-100002", "black-t-shirt-2");
    await prisma.variant.create({ data: variant(first.id, "SKU-1", "M") });

    await expect(createProduct("KAN-100001", "black-t-shirt-3")).rejects.toSatisfy(isUniqueViolation);
    await expect(createProduct("KAN-100003", "black-t-shirt")).rejects.toSatisfy(isUniqueViolation);
    await expect(prisma.variant.create({ data: variant(first.id, "SKU-1", "L") })).rejects.toSatisfy(isUniqueViolation);
  });
});
