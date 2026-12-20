// Shared class strings. They use the shop-* tokens: the shop sets them from the live theme, and the back
// office sets them to a neutral ramp through `.admin-theme` (index.css). Components in components/ui.tsx use these.

export const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-shop-primary focus-visible:ring-offset-2 focus-visible:ring-offset-shop-bg";

export const inputClass =
  "mt-1 block w-full rounded-lg border border-shop-line bg-white px-3 py-2 text-shop-ink transition-colors placeholder:text-shop-muted/70 focus:border-shop-primary focus:outline-none focus:ring-1 focus:ring-shop-primary disabled:bg-shop-panel aria-[invalid=true]:border-red-700";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-shop-primary text-white hover:bg-shop-primary-hover",
  secondary: "border border-shop-line bg-white text-shop-ink hover:bg-shop-panel",
  ghost: "text-shop-ink hover:bg-shop-panel",
  danger: "border border-red-200 bg-white text-red-800 hover:bg-red-50",
};

export const buttonClass = (variant: ButtonVariant = "primary", size: "sm" | "md" | "lg" = "md") =>
  `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
    size === "sm" ? "px-3 py-1.5 text-sm" : size === "lg" ? "px-5 py-3 text-sm" : "px-4 py-2 text-sm"
  } ${VARIANT[variant]} ${focusRing}`;

export const primaryButton = buttonClass("primary");
export const secondaryButton = buttonClass("secondary", "sm");

export type Tone = "error" | "success" | "info";

export const noticeClass = (tone: Tone) =>
  `rounded-lg border p-3 text-sm ${
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : tone === "success"
        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
        : "border-shop-line bg-shop-panel text-shop-ink"
  }`;
