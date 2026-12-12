import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { ACCESS } from "../services/access.js";
import { getAppearance, getShopTheme, saveAppearance, type AppearanceInput } from "../services/appearance.service.js";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #1F2A44");
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);
// Only photos uploaded through /api/uploads, so the shop never loads images from elsewhere.
const uploadUrl = z
  .string()
  .regex(/^\/uploads\/[\w-]+\.(jpg|png|webp)$/, "Upload the image again")
  .nullish()
  .transform((value) => value ?? null);
const font = z.string().trim().min(1).max(200).regex(/^[\w\s,'"-]+$/, "Pick a font from the list");

const appearanceBody = z.object({
  theme: z.object({
    colors: z.object({ primary: hex, accent: hex, background: hex, text: hex }),
    fonts: z.object({ heading: font, body: font }),
    logoUrl: uploadUrl,
    bannerUrl: uploadUrl,
    announcementText: optional(200),
  }),
  store: z.object({
    storeName: z.string().trim().min(1, "Enter the store name").max(80),
    contactPhone: optional(30),
    address: optional(200),
    bankName: optional(100),
    bankAccountName: optional(100),
    bankAccountNumber: optional(40),
  }),
});

export function appearanceRouter(config: AuthConfig): Router {
  const router = Router();
  router.get("/shop/theme", async (_req: Request, res: Response) => {
    res.set("Cache-Control", "no-cache");
    res.json(await getShopTheme());
  });
  router.use("/settings", requireAuth(config), requireRole(...ACCESS.settings));
  router.get("/settings/appearance", async (_req: Request, res: Response) => {
    res.json(await getAppearance());
  });
  router.put("/settings/appearance", validate({ body: appearanceBody }), async (req: Request, res: Response) => {
    res.json(await saveAppearance(req.body as AppearanceInput));
  });
  return router;
}
