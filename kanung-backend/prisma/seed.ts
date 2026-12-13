import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { config as loadEnv } from "dotenv";
import { pathToFileURL } from "node:url";
import { ZodError, z } from "zod";
import { clearDatabase } from "./clear.js";
import { defaultTheme, seedCategories, seedProducts } from "./seed-data.js";
import { parseSeedEnv, type SeedEnv } from "./seed-env.js";

// Resets a database to sample data: removes everything first, then inserts categories,
// products with variants and opening stock, one admin, a default theme and the store
// settings. Run with `npm run seed`; the database tests call seedDatabase directly.

// Every opening-stock movement the seed makes carries this note, so refusesToOverwrite can
// tell them apart from stock a real admin recorded.
const SEED_OPENING_NOTE = "Opening stock (seed)";

export async function seedDatabase(prisma: PrismaClient, env: SeedEnv): Promise<{ adminEmail: string }> {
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
                ? { create: { type: "IN", reason: "OPENING", quantity: stock, userId: admin.id, note: SEED_OPENING_NOTE } }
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

// Exported so a test can check it directly, without going through the CLI.
export async function refusesToOverwrite(prisma: PrismaClient): Promise<string | null> {
  const [orders, otherMovements] = await Promise.all([
    prisma.order.count(),
    // `note` is optional, and SQL's NULL rules mean `NOT: { note: X }` alone silently skips
    // a null note instead of counting it, so a real movement without a note is named directly.
    prisma.stockMovement.count({ where: { OR: [{ note: null }, { NOT: { note: SEED_OPENING_NOTE } }] } }),
  ]);
  if (orders === 0 && otherMovements === 0) return null;
  return (
    `Refusing to seed: this database already has ${orders} order(s) and ${otherMovements} stock change(s) ` +
    `beyond the seed's own. Seeding deletes everything first, so this would be lost. ` +
    `Run with --force, or SEED_FORCE=1, if you are sure.`
  );
}

async function main(): Promise<void> {
  // .env is read only when run as a command, so importing this file never picks up the real database.
  loadEnv({ quiet: true });
  const env = parseSeedEnv(process.env);
  const prisma = new PrismaClient();
  try {
    const force = process.argv.includes("--force") || process.env.SEED_FORCE === "1";
    const refusal = force ? null : await refusesToOverwrite(prisma);
    if (refusal) {
      console.error(refusal);
      process.exitCode = 1;
      return;
    }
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
