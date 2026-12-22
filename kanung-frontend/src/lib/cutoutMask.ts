// Pure parts of the background remover (step 15): reading the model's answer and picking the item's main colour.

export const MODEL_SIZE = 1024; // IS-Net's input is 1024 × 1024

/**
 * Main colour of the item: the most common colour among the item's own pixels (alpha above half),
 * in coarse buckets so shades of one colour count together. `rgba` has 4 bytes a pixel, `alpha` 1.
 */
export function mainColor(rgba: Uint8ClampedArray | Uint8Array, alpha: Uint8Array): string | null {
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i] < 128) continue;
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n++;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    counts.set(key, bucket);
  }
  let best: { n: number; r: number; g: number; b: number } | undefined;
  for (const bucket of counts.values()) if (!best || bucket.n > best.n) best = bucket;
  if (!best) return null;
  const hex = (sum: number) => Math.round(sum / best.n).toString(16).padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`.toUpperCase();
}

/** The model's answer stretched to 0–255 as transparency, and the box round the solid part; null when it found no item. */
export function findItem(pred: Float32Array, size = MODEL_SIZE) {
  let min = Infinity, max = -Infinity;
  for (const v of pred) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  if (max - min < 1e-6) return null;
  const mask = new Uint8Array(size * size);
  let left = size, top = size, right = -1, bottom = -1;
  for (let i = 0; i < mask.length; i++) {
    mask[i] = Math.round(((pred[i] - min) / (max - min)) * 255);
    if (mask[i] < 128) continue;
    const x = i % size, y = (i - x) / size;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return right < 0 ? null : { mask, left, top, right, bottom };
}
