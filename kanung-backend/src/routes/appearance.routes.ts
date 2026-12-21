import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { requireAuth, requireRole, type AuthConfig } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { STORED_IMAGE_URL } from "../lib/storage.js";
import { ACCESS } from "../services/access.js";
import { createTheme, getAppearance, getShopTheme, saveStore, saveTheme, type StoreInput, type ThemeInput } from "../services/appearance.service.js";

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #1F2A44");
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);
// Only photos uploaded through /api/uploads (kept locally or on Cloudinary), so the shop never loads images from elsewhere.
const uploadUrl = z
  .string()
  .regex(STORED_IMAGE_URL, "Upload the image again")
  .nullish()
  .transform((value) => value ?? null);
const font = z.string().trim().min(1).max(200).regex(/^[\w\s,'"-]+$/, "Pick a font from the list");
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

const storeBody = z.object({
  storeName: z.string().trim().min(1, "Enter the store name").max(80),
  contactPhone: optional(30),
  address: optional(200),
  bankName: optional(100),
  bankAccountName: optional(100),
  bankAccountNumber: optional(40),
  fonepayQrUrl: uploadUrl,
});

const activation = z
  .discriminatedUnion("mode", [
    z.object({ mode: z.literal("off") }),
    z.object({ mode: z.literal("on") }),
    z.object({ mode: z.literal("scheduled"), startsAt: dateOnly, endsAt: dateOnly }),
  ])
  .refine((a) => a.mode !== "scheduled" || a.endsAt >= a.startsAt, { message: "The end date must be on or after the start date.", path: ["endsAt"] });

const layoutBody = z
  .array(
    z.discriminatedUnion("type", [
      z.object({ type: z.literal("hero"), show: z.boolean(), title: z.string().trim().min(1).max(200), subtitle: z.string().trim().max(400) }),
      z.object({ type: z.literal("categories"), show: z.boolean() }),
      z.object({ type: z.literal("newArrivals"), show: z.boolean() }),
    ]),
  )
  .length(3)
  .refine((sections) => new Set(sections.map((s) => s.type)).size === 3, "Each home page section must appear exactly once.");

const themeBody = z.object({
  name: z.string().trim().min(1, "Give the theme a name").max(60),
  colors: z.object({ primary: hex, accent: hex, background: hex, text: hex }),
  fonts: z.object({ heading: font, body: font }),
  logoUrl: uploadUrl,
  bannerUrl: uploadUrl,
  announcementText: optional(200),
  activation,
  layout: layoutBody,
});

const createBody = z.object({ name: z.string().trim().min(1, "Give the theme a name").max(60), copyFromId: z.string().optional() });
const idParams = z.object({ id: z.string().min(1) });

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
  router.put("/settings/appearance", validate({ body: storeBody }), async (req: Request, res: Response) => {
    res.json(await saveStore(req.body as StoreInput));
  });
  router.post("/settings/themes", validate({ body: createBody }), async (req: Request, res: Response) => {
    const { name, copyFromId } = req.body as z.infer<typeof createBody>;
    res.status(201).json({ themes: await createTheme(name, copyFromId) });
  });
  router.put("/settings/themes/:id", validate({ params: idParams, body: themeBody }), async (req: Request, res: Response) => {
    res.json({ themes: await saveTheme((res.locals.params as { id: string }).id, req.body as ThemeInput) });
  });
  return router;
}
