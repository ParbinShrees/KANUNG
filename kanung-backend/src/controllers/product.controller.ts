import type { Request, Response } from "express";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { saveImage } from "../lib/upload.js";
import { findByCodes, findProductsNamed, listCategories, publishDrafts, searchProducts } from "../repositories/product.repository.js";
import { addCategory, createProductFor, getProduct, updateProductFor, type ProductInput } from "../services/product.service.js";

export async function listCategoriesHandler(_req: Request, res: Response) {
  res.json({ items: await listCategories() });
}

export async function listProductsHandler(_req: Request, res: Response) {
  const { search, archived, drafts } = res.locals.query as { search?: string; archived?: boolean; drafts?: boolean };
  res.json({ items: await searchProducts({ search, includeArchived: archived ?? false, draftsOnly: drafts ?? false }) });
}

export async function similarProductsHandler(_req: Request, res: Response) {
  const { name, exclude } = res.locals.query as { name: string; exclude?: string };
  const rows = await findProductsNamed(name, exclude);
  res.json({ items: rows.map(({ images, ...product }) => ({ ...product, image: images[0]?.url ?? null })) });
}

export async function getProductHandler(_req: Request, res: Response) {
  res.json(await getProduct((res.locals.params as { id: string }).id));
}

export async function createProductHandler(req: Request, res: Response) {
  res.status(201).json(await createProductFor(res.locals.user.id, req.body as ProductInput));
}

export async function updateProductHandler(req: Request, res: Response) {
  res.json(await updateProductFor(res.locals.user.id, (res.locals.params as { id: string }).id, req.body as ProductInput));
}

/** Saves one photo (raw request body) to the upload folder and answers with its URL path. */
export function uploadImageHandler(uploadDir: string) {
  return async (req: Request, res: Response) => {
    res.status(201).json({ url: await saveImage(uploadDir, req) });
  };
}

// ---- Bulk import (step 21) ----

export async function addCategoryHandler(req: Request, res: Response) {
  const { name, parentId } = req.body as { name: string; parentId?: string };
  res.status(201).json(await addCategory(name, parentId));
}

export async function checkCodesHandler(req: Request, res: Response) {
  res.json({ items: await findByCodes((req.body as { codes: string[] }).codes) });
}

/** Adds one item from the sheet, always as a draft; 409 when its code is already in the shop. */
export async function importProductHandler(req: Request, res: Response) {
  const { id } = await createProductFor(res.locals.user.id, { ...(req.body as ProductInput), status: "DRAFT", images: [] });
  res.status(201).json({ id });
}

/** Adds one photo to a product at a fixed place, with the cut-out the browser made, if any. A place that is already filled is left alone, so a retry is always safe. */
export function addProductPhotoHandler(uploadDir: string) {
  return async (req: Request, res: Response) => {
    const { id: productId } = res.locals.params as { id: string };
    const { position: sortOrder, cutoutUrl = null, color = null, vector } = res.locals.query as { position: number; cutoutUrl?: string; color?: string; vector?: string };
    if (!(await prisma.product.count({ where: { id: productId } }))) throw new AppError(404, "NOT_FOUND", "Product not found.");
    if (await prisma.productImage.count({ where: { productId, sortOrder } })) return void res.json({ added: false });
    const url = await saveImage(uploadDir, req);
    await prisma.productImage.create({ data: { productId, sortOrder, url, cutoutUrl, color } });
    if (vector) await savePhotoPrint(url, vector);
    res.status(201).json({ added: true });
  };
}

/** Keeps a photo's fingerprint for "Find by photo" (step 25); a second one for the same photo replaces the first. */
export async function savePhotoPrint(url: string, vector: string) {
  await prisma.photoPrint.upsert({ where: { url }, create: { url, vector }, update: { vector } });
}

export async function savePhotoPrintHandler(req: Request, res: Response) {
  const { url, vector } = req.body as { url: string; vector: string };
  await savePhotoPrint(url, vector);
  res.status(201).json({ saved: true });
}

/** Photos of products still in use that have no fingerprint yet, for "Prepare photos for search". */
export async function missingPhotoPrintsHandler(_req: Request, res: Response) {
  // shortcut: compares two lists in code (no relation between the tables); fine for one shop's few thousand photos.
  const done = new Set((await prisma.photoPrint.findMany({ select: { url: true } })).map((p) => p.url));
  const images = await prisma.productImage.findMany({ where: { product: { status: { not: "ARCHIVED" } } }, select: { url: true }, distinct: ["url"] });
  res.json({ urls: images.map((i) => i.url).filter((url) => !done.has(url)) });
}

export async function publishHandler(req: Request, res: Response) {
  res.json({ published: await publishDrafts((req.body as { ids: string[] }).ids) });
}
