import type { ImageInput } from "../lib/cutout.js";
import type { Prisma, ProductStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import type { Db } from "./transaction.js";

// All database access for products, their photos and variants. Rules live in product.service.ts.

export function listCategories() {
  return prisma.category.findMany({ select: { id: true, name: true, slug: true, parentId: true }, orderBy: { name: "asc" } });
}

export function categoryExists(id: string) {
  return prisma.category.count({ where: { id } }).then((count) => count === 1);
}

/** Admin list: search by name, product code or SKU. Archived products only when asked for. */
export async function searchProducts({ search, includeArchived, draftsOnly }: { search?: string; includeArchived: boolean; draftsOnly: boolean }) {
  const where: Prisma.ProductWhereInput = {
    ...(draftsOnly ? { status: "DRAFT" } : !includeArchived && { status: { not: "ARCHIVED" } }),
    ...(search && {
      OR: [
        { name: { contains: search } },
        { productCode: { contains: search } },
        { variants: { some: { sku: { contains: search } } } },
      ],
    }),
  };
  const rows = await prisma.product.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      productCode: true,
      name: true,
      brand: true,
      status: true,
      basePrice: true,
      category: { select: { name: true } },
      images: { select: { url: true }, orderBy: { sortOrder: "asc" }, take: 1 },
      variants: { select: { stockQuantity: true } },
    },
  });
  return rows.map(({ images, variants, category, ...product }) => ({
    ...product,
    category: category.name,
    image: images[0]?.url ?? null,
    variantCount: variants.length,
    stock: variants.reduce((sum, variant) => sum + variant.stockQuantity, 0),
  }));
}

export function findProductById(id: string) {
  return prisma.product.findUnique({
    where: { id },
    select: {
      id: true,
      productCode: true,
      name: true,
      slug: true,
      brand: true,
      description: true,
      status: true,
      basePrice: true,
      categoryId: true,
      images: { select: { id: true, url: true, cutoutUrl: true, color: true, useCutout: true }, orderBy: { sortOrder: "asc" } },
      variants: {
        select: { id: true, size: true, color: true, sku: true, price: true, costPrice: true, stockQuantity: true, availableQuantity: true, lowStockThreshold: true },
        // Variants of one save share createdAt; the id keeps them in the order they were entered.
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
}

/** Products with exactly this name (any letter case), for the "name already exists" warning. */
export function findProductsNamed(name: string, excludeId?: string) {
  return prisma.product.findMany({
    where: { name: { equals: name }, ...(excludeId && { id: { not: excludeId } }) },
    select: {
      id: true,
      productCode: true,
      name: true,
      brand: true,
      basePrice: true,
      status: true,
      images: { select: { url: true }, orderBy: { sortOrder: "asc" }, take: 1 },
    },
    take: 10,
  });
}

/** The highest KAN-###### code in use, or null when there is none yet. */
export async function lastProductCode(db: Db): Promise<string | null> {
  const last = await db.product.findFirst({
    where: { productCode: { startsWith: "KAN-" } },
    orderBy: { productCode: "desc" },
    select: { productCode: true },
  });
  return last?.productCode ?? null;
}

export async function slugsStartingWith(db: Db, base: string): Promise<string[]> {
  const rows = await db.product.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } });
  return rows.map((row) => row.slug);
}

export interface NewVariant {
  size: string;
  color: string;
  sku: string;
  price?: number; // only when it differs from the product's price
  costPrice: number;
  lowStockThreshold?: number;
  openingStock: number;
}

/** Creates the product, its photos and its variants (with opening-stock movements) in one write. */
export function createProduct(
  db: Db,
  data: {
    productCode: string;
    slug: string;
    name: string;
    categoryId: string;
    brand?: string;
    description?: string;
    basePrice: number;
    status: ProductStatus;
    images: ImageInput[];
    variants: NewVariant[];
    userId: string;
  },
) {
  const { images, variants, userId, ...product } = data;
  return db.product.create({
    data: {
      ...product,
      images: { create: images.map((image, sortOrder) => ({ ...image, sortOrder })) },
      variants: { create: variants.map((variant) => variantCreate(variant, userId)) },
    },
    select: { id: true },
  });
}

/** Updates the product fields, replaces its photo list and adds any new variants. */
export async function updateProduct(
  db: Db,
  id: string,
  data: {
    name: string;
    categoryId: string;
    brand?: string;
    description?: string;
    basePrice: number;
    costPrice?: number; // set only when it was changed, so sizes imported with their own cost keep it
    status: ProductStatus;
    images: ImageInput[];
    newVariants: NewVariant[];
    userId: string;
  },
) {
  const { images, newVariants, userId, costPrice, ...product } = data;
  await db.productImage.deleteMany({ where: { productId: id } });
  if (costPrice !== undefined) await db.variant.updateMany({ where: { productId: id }, data: { costPrice } });
  await db.product.update({
    where: { id },
    data: {
      ...product,
      brand: product.brand ?? null,
      description: product.description ?? null,
      images: { create: images.map((image, sortOrder) => ({ ...image, sortOrder })) },
      variants: { create: newVariants.map((variant) => variantCreate(variant, userId)) },
    },
  });
}

function variantCreate({ openingStock, ...variant }: NewVariant, userId: string) {
  return {
    ...variant,
    stockQuantity: openingStock,
    availableQuantity: openingStock,
    // Opening stock goes through a movement like every stock change, so the counts add up.
    movements:
      openingStock > 0 ? { create: { type: "IN" as const, reason: "OPENING" as const, quantity: openingStock, userId } } : undefined,
  };
}

export function skusStartingWith(db: Db, prefix: string) {
  return db.variant.findMany({ where: { sku: { startsWith: prefix } }, select: { sku: true } }).then((rows) => rows.map((r) => r.sku));
}

// ---- Bulk import (step 21) ----

/** Which of these item codes the shop already has, with the photo places already filled (0 is the main photo). */
export async function findByCodes(codes: string[]) {
  const rows = await prisma.product.findMany({ where: { productCode: { in: codes } }, select: { id: true, productCode: true, images: { select: { sortOrder: true } } } });
  return rows.map((p) => ({ id: p.id, code: p.productCode.toUpperCase(), photos: p.images.map((i) => i.sortOrder) }));
}

/** Puts chosen drafts on the website; products that are not drafts are left alone. */
export const publishDrafts = (ids: string[]) => prisma.product.updateMany({ where: { id: { in: ids }, status: "DRAFT" }, data: { status: "ACTIVE" } }).then((r) => r.count);
