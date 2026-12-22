import type { ImageInput } from "../lib/cutout.js";
import type { ProductStatus } from "@prisma/client";
import { AppError } from "../lib/app-error.js";
import {
  categoryExists,
  createProduct,
  findProductById,
  lastProductCode,
  skusStartingWith,
  slugsStartingWith,
  updateProduct,
  type NewVariant,
} from "../repositories/product.repository.js";
import { hasCode, inTransaction, type Db } from "../repositories/transaction.js";
import { rearmLowStock } from "../repositories/stock.repository.js";

export interface ProductInput {
  /** The owner's own item code, from a bulk import; otherwise the next KAN- code is used. */
  code?: string;
  name: string;
  categoryId: string;
  brand?: string;
  description?: string;
  price: number; // paisa
  costPrice: number; // paisa, same for every variant
  status: ProductStatus;
  images: ImageInput[];
  variants: { size: string; color: string; openingStock: number; price?: number; costPrice?: number; lowStockThreshold?: number }[];
}

const codeTaken = (code: string) => new AppError(409, "CONFLICT", `${code} is already in the shop.`);
const notFound = () => new AppError(404, "NOT_FOUND", "Product not found.");

/** KAN-000006 -> KAN-000007. */
export function nextProductCode(last: string | null): string {
  const number = last ? Number(last.slice(4)) + 1 : 1;
  return `KAN-${String(number).padStart(6, "0")}`;
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "product"
  );
}

/** `black-t-shirt`, then `black-t-shirt-2`, `-3`, ... when taken. */
async function uniqueSlug(db: Db, name: string): Promise<string> {
  const base = slugify(name);
  const taken = new Set(await slugsStartingWith(db, base));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

const codePart = (value: string, length: number) => value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, length) || "X";

/** SKU = product code + size + first letters of the colour, kept unique (a number is added on a clash). */
function buildSkus(productCode: string, variants: { size: string; color: string }[], taken: Set<string>): string[] {
  return variants.map(({ size, color }) => {
    const base = `${productCode}-${codePart(size, 6)}-${codePart(color, 3)}`;
    let sku = base;
    for (let n = 2; taken.has(sku); n++) sku = `${base}${n}`;
    taken.add(sku);
    return sku;
  });
}

async function assertCategory(categoryId: string) {
  if (!(await categoryExists(categoryId))) {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid request.", [{ field: "categoryId", reason: "Choose a category" }]);
  }
}

function assertDistinctVariants(variants: { size: string; color: string }[]) {
  const seen = new Set<string>();
  for (const { size, color } of variants) {
    const key = `${size.toLowerCase()}|${color.toLowerCase()}`;
    if (seen.has(key)) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid request.", [{ field: "variants", reason: `${size} / ${color} is listed twice` }]);
    }
    seen.add(key);
  }
}

export async function createProductFor(userId: string, input: ProductInput) {
  await assertCategory(input.categoryId);
  assertDistinctVariants(input.variants);
  const { id } = await inTransaction(async (db) => {
    // shortcut: two products saved at the same instant can pick the same code; the unique index refuses the second. Fine for one shop.
    const productCode = input.code ?? nextProductCode(await lastProductCode(db));
    if (input.code && (await db.product.count({ where: { productCode } })) > 0) throw codeTaken(productCode);
    const skus = buildSkus(productCode, input.variants, new Set(await skusStartingWith(db, productCode)));
    return createProduct(db, {
      productCode,
      slug: await uniqueSlug(db, input.name),
      name: input.name,
      categoryId: input.categoryId,
      brand: input.brand,
      description: input.description,
      basePrice: input.price,
      status: input.status,
      images: input.images,
      variants: input.variants.map((variant, i): NewVariant => ({ ...variant, sku: skus[i], costPrice: variant.costPrice ?? input.costPrice })),
      userId,
    });
  }).catch((error: unknown) => {
    // Two imports of the same sheet at the same moment: the unique index lets only one in.
    if (input.code && hasCode(error, "P2002")) throw codeTaken(input.code);
    throw error;
  });
  return getProduct(id);
}

/** Edits a product. Existing sizes/colours stay (they have stock history); new ones are added with opening stock. */
export async function updateProductFor(userId: string, id: string, input: ProductInput) {
  const current = await findProductById(id);
  if (!current) throw notFound();
  await assertCategory(input.categoryId);
  assertDistinctVariants(input.variants);
  const existing = new Set(current.variants.map((v) => `${v.size.toLowerCase()}|${v.color.toLowerCase()}`));
  const added = input.variants.filter((v) => !existing.has(`${v.size.toLowerCase()}|${v.color.toLowerCase()}`));

  await inTransaction(async (db) => {
    const skus = buildSkus(current.productCode, added, new Set(await skusStartingWith(db, current.productCode)));
    await updateProduct(db, id, {
      name: input.name,
      categoryId: input.categoryId,
      brand: input.brand,
      description: input.description,
      basePrice: input.price,
      costPrice: input.costPrice === current.variants[0]?.costPrice ? undefined : input.costPrice,
      status: input.status,
      images: input.images,
      newVariants: added.map((variant, i) => ({ ...variant, sku: skus[i], costPrice: input.costPrice })),
      userId,
    });
    // Low-stock levels of saved sizes (managers and admins); an item now above its level may email again.
    const byKey = new Map(input.variants.map((v) => [`${v.size.toLowerCase()}|${v.color.toLowerCase()}`, v.lowStockThreshold]));
    const changed = current.variants.filter((v) => {
      const level = byKey.get(`${v.size.toLowerCase()}|${v.color.toLowerCase()}`);
      return level !== undefined && level !== v.lowStockThreshold;
    });
    for (const v of changed) await db.variant.update({ where: { id: v.id }, data: { lowStockThreshold: byKey.get(`${v.size.toLowerCase()}|${v.color.toLowerCase()}`) } });
    if (changed.length > 0) await rearmLowStock(db, changed.map((v) => v.id));
  });
  return getProduct(id);
}

export async function getProduct(id: string) {
  const product = await findProductById(id);
  if (!product) throw notFound();
  return product;
}

/** Adds a category from the import preview, or answers with the one that is already there. */
export async function addCategory(name: string, parentId?: string) {
  const select = { id: true, name: true, slug: true, parentId: true } as const;
  return inTransaction(async (db) => {
    const parent = parentId ? await db.category.findUnique({ where: { id: parentId } }) : null;
    // The shop shows two levels: a main group and its categories.
    if (parentId && (!parent || parent.parentId)) throw new AppError(400, "VALIDATION_ERROR", "Choose a main group for this category.");
    const same = await db.category.findFirst({ where: { name, parentId: parent?.id ?? null }, select });
    if (same) return same;
    const base = [parent?.slug, slugify(name)].filter(Boolean).join("-");
    const taken = new Set((await db.category.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((c) => c.slug));
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    return db.category.create({ data: { name, slug, parentId: parent?.id }, select });
  });
}
