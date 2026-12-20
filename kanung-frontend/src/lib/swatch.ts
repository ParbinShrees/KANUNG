// Colour names staff type in the product form -> a fabric tone for swatches.
// shortcut: fixed list of common names; unknown colours get a neutral tone. A colour field per variant would fix it.
const TONES: Record<string, string> = {
  black: "#1f1f21",
  white: "#f5f2ec",
  cream: "#efe6d2",
  beige: "#d9c8a9",
  grey: "#8d8a84",
  gray: "#8d8a84",
  navy: "#24304d",
  blue: "#3e5f8f",
  "sky blue": "#8fb2d4",
  red: "#a3302b",
  maroon: "#6b2232",
  pink: "#d99aa8",
  green: "#4f6b4b",
  olive: "#6b6a3a",
  yellow: "#d8b24b",
  mustard: "#c49a2c",
  orange: "#c86b2f",
  brown: "#6b4a33",
  purple: "#5d3f6e",
};

export const tone = (color: string) => TONES[color.trim().toLowerCase()] ?? "#b9b2a5";

/** Light fabrics need an outline to show on the paper background. */
export const isLight = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 200;
};

/** Showcase stage colour: a soft tint of the item's colour, so even a black item stands out. */
export const stageColor = (color: string) => `color-mix(in srgb, ${color} 22%, var(--color-shop-panel))`;
