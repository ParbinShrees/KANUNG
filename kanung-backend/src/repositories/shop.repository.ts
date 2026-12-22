import type { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";
import { pricedProduct, runningSales, salePrice, type RunningSale } from "../services/discount.service.js";

// Read-only queries for the public storefront. Only ACTIVE products are ever returned,
// and only what a customer may see (no cost price, no stock movements).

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
        { name: { contains: search } },
        { brand: { contains: search } },
        { description: { contains: search } },
      ],
    }),
  };
  const [rows, sales] = await Promise.all([prisma.product.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      ...pricedProduct,
      slug: true,
      name: true,
      brand: true,
      basePrice: true,
      images: { select: { url: true, ...showcaseFields }, orderBy: { sortOrder: "asc" }, take: 1 },
      variants: { select: { color: true, price: true, availableQuantity: true } },
    },
  }), runningSales(prisma)]);
  return rows.map(({ images, variants, basePrice, categoryId, category, ...product }) => ({
    ...product,
    // The lowest price of any size, after a running sale; oldPrice is that size's price before it.
    ...lowest(variants.map((v) => salePrice(v.price ?? basePrice, { id: product.id, categoryId, category }, sales)), basePrice),
    image: images[0]?.url ?? null,
    showcase: images[0] ? showcase(images[0]) : null,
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
      categoryId: true,
      category: { select: { name: true, slug: true, parentId: true } },
      images: { select: { url: true, alt: true, ...showcaseFields }, orderBy: { sortOrder: "asc" } },
      variants: {
        select: { id: true, size: true, color: true, sku: true, price: true, availableQuantity: true, lowStockThreshold: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!product) return null;
  const { basePrice, variants, images, categoryId, category, ...rest } = product;
  const sales: RunningSale[] = await runningSales(prisma);
  const priced = (price: number) => salePrice(price, { id: product.id, categoryId, category }, sales);
  return {
    ...rest,
    category: { name: category.name, slug: category.slug },
    ...priced(basePrice),
    images: images.map((img) => ({ url: img.url, alt: img.alt, showcase: showcase(img) })),
    variants: variants.map((v) => ({ ...v, ...priced(v.price ?? basePrice) })),
  };
}

function lowest(prices: { price: number; oldPrice: number | null }[], basePrice: number) {
  return prices.reduce((best, p) => (p.price < best.price ? p : best), prices[0] ?? { price: basePrice, oldPrice: null });
}

const showcaseFields = { cutoutUrl: true, color: true, useCutout: true } as const;

/** The background-removed photo and its colour, unless there is none or the admin turned it off. */
function showcase(img: { cutoutUrl: string | null; color: string | null; useCutout: boolean }) {
  return img.useCutout && img.cutoutUrl && img.color ? { url: img.cutoutUrl, color: img.color } : null;
}
