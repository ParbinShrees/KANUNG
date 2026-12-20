import type { Request, Response } from "express";
import { storeFile } from "../lib/storage.js";
import path from "node:path";
import { makeCutout } from "../lib/cutout.js";
import { saveImage } from "../lib/upload.js";
import { findProductsNamed, listCategories, searchProducts } from "../repositories/product.repository.js";
import { createProductFor, getProduct, updateProductFor, type ProductInput } from "../services/product.service.js";

export async function listCategoriesHandler(_req: Request, res: Response) {
  res.json({ items: await listCategories() });
}

export async function listProductsHandler(_req: Request, res: Response) {
  const { search, archived } = res.locals.query as { search?: string; archived?: boolean };
  res.json({ items: await searchProducts({ search, includeArchived: archived ?? false }) });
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
    const url = await saveImage(uploadDir, req);
    if (req.query.cutout !== "1") return void res.status(201).json({ url });
    // Product photos: also save a background-removed copy. The original stays; a failed cut-out only means no cut-out.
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
    res.status(201).json({ url, cutoutUrl, color });
  };
}
