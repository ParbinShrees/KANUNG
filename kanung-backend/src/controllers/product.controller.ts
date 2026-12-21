import type { Request, Response } from "express";
import { prisma } from "../config/database.js";
import { AppError } from "../lib/app-error.js";
import { storeFile } from "../lib/storage.js";
import path from "node:path";
import { makeCutout } from "../lib/cutout.js";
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

/** Saves a product photo and a background-removed copy. The original stays; a failed cut-out only means no cut-out. */
async function saveProductPhoto(uploadDir: string, req: Request) {
  const url = await saveImage(uploadDir, req);
  let cutoutUrl: string | null = null;
  let color: string | null = null;
  try {
    const cutout = await makeCutout(req.body as Buffer);
    if (cutout) {
      const fileName = `${path.basename(url).replace(/\.\w+$/, "")}-cutout.webp`;
      // Same storage as the photo: the upload folder, or Cloudinary on free hosting (lib/storage.ts).
      cutoutUrl = await storeFile({ kind: "photo", fileName, data: cutout.image, dir: uploadDir }, "/uploads");
      color = cutout.color;
    }
  } catch (err) {
    console.error("[cutout] background removal failed:", err);
  }
  return { url, cutoutUrl, color };
}

/** Saves one photo (raw request body) to the upload folder and answers with its URL path. */
export function uploadImageHandler(uploadDir: string) {
  return async (req: Request, res: Response) => {
    res.status(201).json(req.query.cutout === "1" ? await saveProductPhoto(uploadDir, req) : { url: await saveImage(uploadDir, req) });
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

/** Adds one photo to a product at a fixed place. A place that is already filled is left alone, so a retry is always safe. */
export function addProductPhotoHandler(uploadDir: string) {
  return async (req: Request, res: Response) => {
    const { id: productId } = res.locals.params as { id: string };
    const { position: sortOrder } = res.locals.query as { position: number };
    if (!(await prisma.product.count({ where: { id: productId } }))) throw new AppError(404, "NOT_FOUND", "Product not found.");
    if (await prisma.productImage.count({ where: { productId, sortOrder } })) return void res.json({ added: false });
    await prisma.productImage.create({ data: { productId, sortOrder, ...(await saveProductPhoto(uploadDir, req)) } });
    res.status(201).json({ added: true });
  };
}

export async function publishHandler(req: Request, res: Response) {
  res.json({ published: await publishDrafts((req.body as { ids: string[] }).ids) });
}
