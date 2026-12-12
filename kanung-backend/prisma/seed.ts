import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { config as loadEnv } from "dotenv";
import { pathToFileURL } from "node:url";
import { ZodError, z } from "zod";
import { clearDatabase } from "./clear.js";
import { ensureIndexes } from "./indexes.js";
import { defaultTheme, seedCategories, seedProducts } from "./seed-data.js";
import { parseSeedEnv, type SeedEnv } from "./seed-env.js";

// Resets a database to sample data: removes everything first, then inserts categories,
// products with variants and opening stock, one admin, a default theme and the store
// settings. Run with `npm run seed`; the database tests call seedDatabase directly.

export async function seedDatabase(prisma: PrismaClient, env: SeedEnv): Promise<{ adminEmail: string }> {
  await ensureIndexes(prisma);
  await clearDatabase(prisma);

  const admin = await prisma.user.create({
    data: {
      name: env.SEED_ADMIN_NAME,
      email: env.SEED_ADMIN_EMAIL.toLowerCase(),
      passwordHash: await bcrypt.hash(env.SEED_ADMIN_PASSWORD, 12),
      role: "ADMIN",
      // The seed password sits in .env, so it must be replaced at first sign-in (L-6).
      mustChangePassword: true,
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
            availableQuantity: stock, // nothing reserved yet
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

  return { adminEmail: admin.email };
}

async function main(): Promise<void> {
  // .env is read only when run as a command, so importing this file never picks up the real database.
  loadEnv({ quiet: true });
  const env = parseSeedEnv(process.env);
  const prisma = new PrismaClient();
  try {
    const { adminEmail } = await seedDatabase(prisma, env);
    const [categories, products, variants, movements, users, themes] = await Promise.all([
      prisma.category.count(),
      prisma.product.count(),
      prisma.variant.count(),
      prisma.stockMovement.count(),
      prisma.user.count(),
      prisma.theme.count(),
    ]);
    console.log(
      `Seed done: ${categories} categories, ${products} products, ${variants} variants, ` +
        `${movements} opening stock movements, ${users} admin, ${themes} theme, store settings.`,
    );
    console.log(`Admin login (Task 9): ${adminEmail} with the password from SEED_ADMIN_PASSWORD.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error: unknown) => {
    console.error(error instanceof ZodError ? `Seed settings in .env are invalid:\n${z.prettifyError(error)}` : error);
    process.exitCode = 1;
  });
}
