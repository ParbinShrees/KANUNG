import type { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";

// Read-only queries for the public storefront. Only ACTIVE products are ever returned,
// and only what a customer may see (no cost price, no stock movements).

const insensitive = "insensitive" as const;

export function listShopCategories() {
  return prisma.category.findMany({ select: { id: true, name: true, slug: true, parentId: true }, orderBy: { name: "asc" } });
}

/** The category and its direct children, so "Women" also lists Dresses and Kurtas. */
async function categoryIdsFor(slug: string): Promise<string[] | null> {
  const category = await prisma.category.findUnique({ where: { slug }, select: { id: true, children: { select: { id: true } } } });
  return category ? [category.id, ...category.children.map((c) => c.id)] : null;
}

export async function listShopProducts({ category, search, limit }: { category?: string; search?: string; limit: number }) {
  const categoryIds = category ? await categoryIdsFor(category) : undefined;
  if (categoryIds === null) return [];
  const where: Prisma.ProductWhereInput = {
    status: "ACTIVE",
    ...(categoryIds && { categoryId: { in: categoryIds } }),
    ...(search && {
      OR: [
        { name: { contains: search, mode: insensitive } },
        { brand: { contains: search, mode: insensitive } },
        { description: { contains: search, mode: insensitive } },
      ],
    }),
  };
  const rows = await prisma.product.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      slug: true,
      name: true,
      brand: true,
      basePrice: true,
      images: { select: { url: true }, orderBy: { sortOrder: "asc" }, take: 1 },
      variants: { select: { color: true, price: true, availableQuantity: true } },
    },
  });
  return rows.map(({ images, variants, basePrice, ...product }) => ({
    ...product,
    price: Math.min(basePrice, ...variants.map((v) => v.price ?? basePrice)),
    image: images[0]?.url ?? null,
    colors: [...new Set(variants.map((v) => v.color))],
    inStock: variants.some((v) => v.availableQuantity > 0),
  }));
}

export async function findShopProduct(slug: string) {
  const product = await prisma.product.findFirst({
    where: { slug, status: "ACTIVE" },
    select: {
      id: true,
      productCode: true,
      slug: true,
      name: true,
      brand: true,
      description: true,
      material: true,
      basePrice: true,
      category: { select: { name: true, slug: true } },
      images: { select: { url: true, alt: true }, orderBy: { sortOrder: "asc" } },
      variants: {
        select: { id: true, size: true, color: true, sku: true, price: true, availableQuantity: true, lowStockThreshold: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!product) return null;
  const { basePrice, variants, ...rest } = product;
  return { ...rest, price: basePrice, variants: variants.map((v) => ({ ...v, price: v.price ?? basePrice })) };
}
