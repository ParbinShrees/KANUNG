import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { ZodError, z } from "zod";
import { ensureIndexes } from "./indexes.js";
import { defaultTheme, seedCategories, seedProducts } from "./seed-data.js";
import { parseSeedEnv } from "./seed-env.js";

// Resets the local database to sample data: removes everything first, then inserts
// categories, products with variants and opening stock, one admin, a default theme
// and the store settings. Run with `npm run seed`.

async function clearDatabase(prisma: PrismaClient): Promise<void> {
  // Children before parents.
  await prisma.paymentProof.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.order.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.variant.deleteMany();
  await prisma.product.deleteMany();
  // A parent cannot go while it has subcategories, so remove leaves first, level by level.
  while ((await prisma.category.deleteMany({ where: { children: { none: {} } } })).count > 0);
  await prisma.user.deleteMany();
  await prisma.theme.deleteMany();
  await prisma.siteSettings.deleteMany();
}

async function main(): Promise<void> {
  const env = parseSeedEnv(process.env);
  const prisma = new PrismaClient();

  try {
    await ensureIndexes(prisma);
    await clearDatabase(prisma);

    const admin = await prisma.user.create({
      data: {
        name: env.SEED_ADMIN_NAME,
        email: env.SEED_ADMIN_EMAIL.toLowerCase(),
        passwordHash: await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12),
        role: "ADMIN",
      },
    });

    const categoryIds = new Map<string, string>();
    const categoryId = (slug: string): string => {
      const id = categoryIds.get(slug);
      if (!id) throw new Error(`Category "${slug}" must be listed before it is used.`);
      return id;
    };
    for (const category of seedCategories) {
      const created = await prisma.category.create({
        data: {
          name: category.name,
          slug: category.slug,
          parentId: category.parentSlug ? categoryId(category.parentSlug) : undefined,
        },
      });
      categoryIds.set(category.slug, created.id);
    }

    for (const { variants, categorySlug, ...product } of seedProducts) {
      // One nested create per product, so a product never ends up half-saved.
      await prisma.product.create({
        data: {
          ...product,
          categoryId: categoryId(categorySlug),
          variants: {
            create: variants.map(({ stock, ...variant }) => ({
              ...variant,
              stockQuantity: stock,
              // Opening stock goes through a movement, like every stock change.
              movements:
                stock > 0
                  ? { create: { type: "IN", reason: "OPENING", quantity: stock, userId: admin.id, note: "Opening stock (seed)" } }
                  : undefined,
            })),
          },
        },
      });
    }

    await prisma.theme.create({ data: defaultTheme });

    await prisma.siteSettings.create({
      data: {
        storeName: "KANUNG",
        bankName: env.BANK_NAME,
        bankAccountName: env.BANK_ACCOUNT_NAME,
        bankAccountNumber: env.BANK_ACCOUNT_NUMBER,
      },
    });

    const [categories, productCount, variantCount, movements, users, themes] = await Promise.all([
      prisma.category.count(),
      prisma.product.count(),
      prisma.variant.count(),
      prisma.stockMovement.count(),
      prisma.user.count(),
      prisma.theme.count(),
    ]);
    console.log(
      `Seed done: ${categories} categories, ${productCount} products, ${variantCount} variants, ` +
        `${movements} opening stock movements, ${users} admin, ${themes} theme, store settings.`,
    );
    console.log(`Admin login (Task 9): ${admin.email} with the password from SEED_ADMIN_PASSWORD.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof ZodError ? `Seed settings in .env are invalid:\n${z.prettifyError(error)}` : error);
  process.exitCode = 1;
});
