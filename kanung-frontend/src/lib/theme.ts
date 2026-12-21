import type { CSSProperties } from "react";
import { useOutletContext } from "react-router-dom";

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
export interface ShopTheme {
  colors: ThemeColors;
  fonts: ThemeFonts;
  logoUrl: string | null;
  bannerUrl: string | null;
  announcementText: string | null;
  storeName: string;
  fonepay: boolean; // the shop has a Fonepay QR, so checkout offers it
  layout: LayoutSection[];
}

// Used before the real theme has loaded, so the homepage has something to render.
export const DEFAULT_LAYOUT: LayoutSection[] = [
  { type: "hero", show: true, title: "Everyday clothes, from T-shirts to kurta sets", subtitle: "See every size and colour we have in the shop right now, before you come in." },
  { type: "categories", show: true },
  { type: "newArrivals", show: true },
];

// Fonts every phone and computer already has, so nothing extra is downloaded.
export const FONT_CHOICES = [
  ["Classic serif (Georgia)", "Georgia, 'Times New Roman', serif"],
  ["Book serif (Palatino)", "'Palatino Linotype', Palatino, 'Book Antiqua', serif"],
  ["Clean sans", "system-ui, -apple-system, 'Segoe UI', sans-serif"],
  ["Friendly sans (Trebuchet)", "'Trebuchet MS', 'Segoe UI', sans-serif"],
  ["Narrow sans (Arial Narrow)", "'Arial Narrow', 'Segoe UI', sans-serif"],
] as const;

/**
 * CSS variables for the shop colours. The four chosen colours set the rest: panels, lines
 * and muted text are mixed from background and text, so any pair stays consistent.
 */
export function themeStyle(colors: ThemeColors, fonts: ThemeFonts): CSSProperties {
  const { primary, accent, background: bg, text } = colors;
  return {
    "--color-shop-bg": bg,
    "--color-shop-ink": text,
    "--color-shop-primary": primary,
    "--color-shop-primary-hover": `color-mix(in oklab, ${primary}, white 12%)`,
    "--color-shop-accent": accent,
    "--color-shop-panel": `color-mix(in oklab, ${bg}, ${text} 7%)`,
    "--color-shop-line": `color-mix(in oklab, ${bg}, ${text} 12%)`,
    "--color-shop-muted": `color-mix(in oklab, ${text}, ${bg} 35%)`,
    "--font-display": fonts.heading,
    fontFamily: fonts.body,
  } as CSSProperties;
}

/** The theme the shop layout loaded (null until it arrives). */
export const useShopTheme = () => useOutletContext<ShopTheme | null>();
