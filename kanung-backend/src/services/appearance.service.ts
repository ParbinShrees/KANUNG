import type { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";

export interface ThemeColors {
  primary: string;
  accent: string;
  background: string;
  text: string;
}
export interface ThemeFonts {
  heading: string;
  body: string;
}

const FALLBACK = {
  colors: { primary: "#1F2A44", accent: "#A4472A", background: "#FAF8F4", text: "#1C1C1C" },
  fonts: { heading: "Georgia, 'Times New Roman', serif", body: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
};

/** The theme the shop shows. shortcut: always the default theme; scheduled occasion themes come later. */
async function currentTheme() {
  return prisma.theme.findFirst({ where: { isDefault: true }, orderBy: { createdAt: "asc" } });
}

function shape(theme: Awaited<ReturnType<typeof currentTheme>>) {
  const colors = { ...FALLBACK.colors, ...((theme?.colors as Partial<ThemeColors> | null) ?? {}) };
  const fonts = { ...FALLBACK.fonts, ...((theme?.fonts as Partial<ThemeFonts> | null) ?? {}) };
  const banner = (theme?.bannerImages as { url: string }[] | null)?.[0]?.url ?? null;
  return {
    colors: { primary: colors.primary, accent: colors.accent, background: colors.background, text: colors.text },
    fonts: { heading: fonts.heading, body: fonts.body },
    logoUrl: theme?.logoUrl ?? null,
    bannerUrl: banner,
    announcementText: theme?.announcementText ?? null,
  };
}

const storeSelect = { storeName: true, contactPhone: true, address: true, bankName: true, bankAccountName: true, bankAccountNumber: true } satisfies Prisma.SiteSettingsSelect;

/** What the storefront needs to draw itself. */
export async function getShopTheme() {
  const [theme, settings] = await Promise.all([currentTheme(), prisma.siteSettings.findUnique({ where: { key: "default" }, select: { storeName: true } })]);
  return { ...shape(theme), storeName: settings?.storeName ?? "KANUNG" };
}

export async function getAppearance() {
  const [theme, settings] = await Promise.all([currentTheme(), prisma.siteSettings.findUnique({ where: { key: "default" }, select: storeSelect })]);
  return {
    theme: shape(theme),
    store: settings ?? { storeName: "KANUNG", contactPhone: null, address: null, bankName: null, bankAccountName: null, bankAccountNumber: null },
  };
}

export interface AppearanceInput {
  theme: { colors: ThemeColors; fonts: ThemeFonts; logoUrl: string | null; bannerUrl: string | null; announcementText: string | null };
  store: { storeName: string; contactPhone: string | null; address: string | null; bankName: string | null; bankAccountName: string | null; bankAccountNumber: string | null };
}

/** Saves the theme and store details; the shop picks them up on its next page load. */
export async function saveAppearance({ theme, store }: AppearanceInput) {
  const existing = await currentTheme();
  const oldColors = (existing?.colors as Record<string, string> | null) ?? {};
  // Keep the theme's other colour keys (heading, button colours) in step with the four edited here.
  const colors = { ...oldColors, ...theme.colors, heading: theme.colors.text, buttonBg: theme.colors.primary, secondary: oldColors.secondary ?? "#E9E4DA" };
  const data = {
    colors,
    fonts: theme.fonts as unknown as Prisma.InputJsonValue,
    logoUrl: theme.logoUrl,
    bannerImages: theme.bannerUrl ? [{ url: theme.bannerUrl, alt: "", link: "/products" }] : [],
    announcementText: theme.announcementText,
  };
  await Promise.all([
    existing
      ? prisma.theme.update({ where: { id: existing.id }, data })
      : prisma.theme.create({ data: { ...data, name: "Default", isDefault: true, layout: [] } }),
    prisma.siteSettings.upsert({ where: { key: "default" }, update: store, create: { key: "default", ...store } }),
  ]);
  return getAppearance();
}
