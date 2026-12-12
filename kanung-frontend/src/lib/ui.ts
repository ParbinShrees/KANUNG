// Shared class strings for the back office until the design step adds real UI components.
// One neutral ramp (stone), no extra accent: the focus ring uses the same dark ink as the primary button.

export const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2";

export const inputClass =
  "mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-stone-900 transition-colors focus:border-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-900/20 aria-[invalid=true]:border-red-700";

export const primaryButton = `rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

export const secondaryButton = `rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-800 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;

export const noticeClass = (tone: "error" | "success" | "info") =>
  `rounded-lg p-3 text-sm ${
    tone === "error" ? "bg-red-50 text-red-800" : tone === "success" ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-800"
  }`;
