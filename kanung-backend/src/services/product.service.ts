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
import { inTransaction, type Db } from "../repositories/transaction.js";

export interface ProductInput {
  name: string;
  categoryId: string;
  brand?: string;
  description?: string;
  price: number; // paisa
  costPrice: number; // paisa, same for every variant
  status: ProductStatus;
  images: ImageInput[];
  variants: { size: string; color: string; openingStock: number }[];
}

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
    const productCode = nextProductCode(await lastProductCode(db));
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
      variants: input.variants.map((variant, i): NewVariant => ({ ...variant, sku: skus[i], costPrice: input.costPrice })),
      userId,
    });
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
      costPrice: input.costPrice,
      status: input.status,
      images: input.images,
      newVariants: added.map((variant, i) => ({ ...variant, sku: skus[i], costPrice: input.costPrice })),
      userId,
    });
  });
  return getProduct(id);
}

export async function getProduct(id: string) {
  const product = await findProductById(id);
  if (!product) throw notFound();
  return product;
}
