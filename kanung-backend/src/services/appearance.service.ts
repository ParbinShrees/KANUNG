import type { Prisma, Theme } from "@prisma/client";
import { AppError } from "../lib/app-error.js";
import { prisma } from "../config/database.js";
import { hasCode } from "../repositories/transaction.js";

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

export type LayoutSection =
  | { type: "hero"; show: boolean; title: string; subtitle: string }
  | { type: "categories"; show: boolean }
  | { type: "newArrivals"; show: boolean };

const DEFAULT_LAYOUT: LayoutSection[] = [
  { type: "hero", show: true, title: "Everyday clothes, from T-shirts to kurta sets", subtitle: "See every size and colour we have in the shop right now, before you come in." },
  { type: "categories", show: true },
  { type: "newArrivals", show: true },
];
const LAYOUT_TYPES = ["hero", "categories", "newArrivals"] as const;

// Falls back to the default order whenever the stored JSON isn't exactly these three
// sections once each (covers a blank theme and the old, differently-shaped fixture).
function normalizeLayout(raw: unknown): LayoutSection[] {
  if (!Array.isArray(raw) || raw.length !== 3) return DEFAULT_LAYOUT;
  const byType = new Map((raw as { type?: string }[]).map((s) => [s?.type, s]));
  if (!LAYOUT_TYPES.every((t) => byType.has(t))) return DEFAULT_LAYOUT;
  return (raw as { type: string; show?: unknown; title?: unknown; subtitle?: unknown }[]).map((section) => {
    const fallback = DEFAULT_LAYOUT.find((d) => d.type === section.type)!;
    const show = typeof section.show === "boolean" ? section.show : fallback.show;
    if (section.type !== "hero" || fallback.type !== "hero") return { type: section.type, show } as LayoutSection;
    const title = typeof section.title === "string" && section.title.trim() ? section.title : fallback.title;
    const subtitle = typeof section.subtitle === "string" ? section.subtitle : fallback.subtitle;
    return { type: "hero", show, title, subtitle };
  });
}

const FALLBACK = {
  colors: { primary: "#1F2A44", accent: "#A4472A", background: "#FAF8F4", text: "#1C1C1C" },
  fonts: { heading: "Georgia, 'Times New Roman', serif", body: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
};

/**
 * The theme the shop shows right now: a theme scheduled for today, otherwise one turned on
 * by hand, otherwise the default theme that the site always falls back to.
 */
async function currentTheme(): Promise<Theme | null> {
  const now = new Date();
  const scheduled = await prisma.theme.findFirst({ where: { startsAt: { lte: now }, endsAt: { gte: now } }, orderBy: { startsAt: "desc" } });
  if (scheduled) return scheduled;
  const manual = await prisma.theme.findFirst({ where: { isActive: true } });
  if (manual) return manual;
  return prisma.theme.findFirst({ where: { isDefault: true }, orderBy: { createdAt: "asc" } });
}

function shape(theme: Theme | null) {
  const colors = { ...FALLBACK.colors, ...((theme?.colors as Partial<ThemeColors> | null) ?? {}) };
  const fonts = { ...FALLBACK.fonts, ...((theme?.fonts as Partial<ThemeFonts> | null) ?? {}) };
  const banner = (theme?.bannerImages as { url: string }[] | null)?.[0]?.url ?? null;
  return {
    colors: { primary: colors.primary, accent: colors.accent, background: colors.background, text: colors.text },
    fonts: { heading: fonts.heading, body: fonts.body },
    logoUrl: theme?.logoUrl ?? null,
    bannerUrl: banner,
    announcementText: theme?.announcementText ?? null,
    layout: normalizeLayout(theme?.layout ?? null),
  };
}

// Dates are edited as plain "YYYY-MM-DD" (one date picker, no time of day); a schedule runs
// from the start of its first day to the end of its last, in the server's own time zone.
const dateOnly = (d: Date | null): string | null => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null);
const startOfDay = (s: string): Date => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const endOfDay = (s: string): Date => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999);
};

export interface FullTheme {
  id: string;
  name: string;
  isDefault: boolean;
  /** Whether the shop is showing this theme right now (a schedule can override isActive). */
  live: boolean;
  /** Turned on by hand, as opposed to by a schedule; drives the editor's "On now" choice. */
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  colors: ThemeColors;
  fonts: ThemeFonts;
  logoUrl: string | null;
  bannerUrl: string | null;
  announcementText: string | null;
  layout: LayoutSection[];
}

function toFullTheme(theme: Theme, liveId: string): FullTheme {
  return {
    id: theme.id,
    name: theme.name,
    isDefault: theme.isDefault,
    live: theme.id === liveId,
    isActive: theme.isActive,
    startsAt: dateOnly(theme.startsAt),
    endsAt: dateOnly(theme.endsAt),
    ...shape(theme),
  };
}

/** Every saved theme, each marked whether it is the one the shop shows right now. */
export async function listThemes(): Promise<FullTheme[]> {
  const [themes, live] = await Promise.all([prisma.theme.findMany({ orderBy: [{ isDefault: "desc" }, { name: "asc" }] }), currentTheme()]);
  return themes.map((theme) => toFullTheme(theme, live?.id ?? ""));
}

const storeSelect = { storeName: true, contactPhone: true, address: true, bankName: true, bankAccountName: true, bankAccountNumber: true, fonepayQrUrl: true } satisfies Prisma.SiteSettingsSelect;
const storeFallback = { storeName: "KANUNG", contactPhone: null, address: null, bankName: null, bankAccountName: null, bankAccountNumber: null, fonepayQrUrl: null };

/** What the storefront needs to draw itself. */
export async function getShopTheme() {
  const [theme, settings] = await Promise.all([currentTheme(), prisma.siteSettings.findUnique({ where: { key: "default" }, select: { storeName: true, fonepayQrUrl: true } })]);
  return { ...shape(theme), themeName: theme?.name ?? "Default", storeName: settings?.storeName ?? "KANUNG", fonepay: Boolean(settings?.fonepayQrUrl) };
}

export async function getAppearance() {
  const [themes, settings] = await Promise.all([listThemes(), prisma.siteSettings.findUnique({ where: { key: "default" }, select: storeSelect })]);
  return { themes, store: settings ?? storeFallback };
}

export type StoreInput = typeof storeFallback;

/** Saves the store and bank details; themes are saved separately with saveTheme. */
export async function saveStore(store: StoreInput) {
  await prisma.siteSettings.upsert({ where: { key: "default" }, update: store, create: { key: "default", ...store } });
  return getAppearance();
}

/** Makes a new named theme by copying another one's look (the live theme, if none is given). */
export async function createTheme(name: string, copyFromId?: string): Promise<FullTheme[]> {
  const source = copyFromId ? await prisma.theme.findUnique({ where: { id: copyFromId } }) : await currentTheme();
  try {
    await prisma.theme.create({
      data: {
        name,
        isDefault: false,
        isActive: false,
        colors: (source?.colors ?? FALLBACK.colors) as Prisma.InputJsonValue,
        fonts: (source?.fonts ?? FALLBACK.fonts) as Prisma.InputJsonValue,
        logoUrl: source?.logoUrl ?? null,
        bannerImages: (source?.bannerImages as Prisma.InputJsonValue | null) ?? [],
        announcementText: source?.announcementText ?? null,
        layout: (source?.layout as Prisma.InputJsonValue | null) ?? [],
      },
    });
  } catch (error) {
    if (hasCode(error, "P2002")) throw new AppError(409, "CONFLICT", "A theme with this name already exists.");
    throw error;
  }
  return listThemes();
}

export type Activation = { mode: "off" } | { mode: "on" } | { mode: "scheduled"; startsAt: string; endsAt: string };

export interface ThemeInput {
  name: string;
  colors: ThemeColors;
  fonts: ThemeFonts;
  logoUrl: string | null;
  bannerUrl: string | null;
  announcementText: string | null;
  activation: Activation;
  layout: LayoutSection[];
}

/**
 * Saves one theme's look, name, and whether (and when) it should be the one the shop shows.
 * The default theme is always the fallback, so its own activation is left alone.
 */
export async function saveTheme(id: string, input: ThemeInput): Promise<FullTheme[]> {
  const existing = await prisma.theme.findUnique({ where: { id } });
  if (!existing) throw new AppError(404, "NOT_FOUND", "Theme not found.");

  const oldColors = (existing.colors as Record<string, string> | null) ?? {};
  // Keep the theme's other colour keys (heading, button colours) in step with the four edited here.
  const colors = { ...oldColors, ...input.colors, heading: input.colors.text, buttonBg: input.colors.primary, secondary: oldColors.secondary ?? "#E9E4DA" };
  const activation =
    existing.isDefault || input.activation.mode === "off"
      ? { isActive: false, startsAt: null, endsAt: null }
      : input.activation.mode === "on"
        ? { isActive: true, startsAt: null, endsAt: null }
        : { isActive: false, startsAt: startOfDay(input.activation.startsAt), endsAt: endOfDay(input.activation.endsAt) };

  try {
    await inTransactionSave(id, activation.isActive, {
      name: input.name,
      colors: colors as unknown as Prisma.InputJsonValue,
      fonts: input.fonts as unknown as Prisma.InputJsonValue,
      logoUrl: input.logoUrl,
      bannerImages: input.bannerUrl ? [{ url: input.bannerUrl, alt: "", link: "/products" }] : [],
      announcementText: input.announcementText,
      layout: input.layout as unknown as Prisma.InputJsonValue,
      ...activation,
    });
  } catch (error) {
    if (hasCode(error, "P2002")) throw new AppError(409, "CONFLICT", "A theme with this name already exists.");
    throw error;
  }
  return listThemes();
}

async function inTransactionSave(id: string, turningOn: boolean, data: Prisma.ThemeUpdateInput) {
  await prisma.$transaction(async (tx) => {
    // Only one theme is switched on by hand at a time.
    if (turningOn) await tx.theme.updateMany({ where: { id: { not: id } }, data: { isActive: false } });
    await tx.theme.update({ where: { id }, data });
  });
}
